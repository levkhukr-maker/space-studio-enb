import * as THREE from "three";

export function initCelestarImporter({ scene, GLTFLoader, onCharacterLoaded }) {
  const jsonInput = document.getElementById("celestarJsonInput");
  const jsonButton = document.getElementById("importCelestarBtn");
  const cosmeticsList = document.getElementById("cosmeticsList");
  const status = document.getElementById("celestarStatus");
  const loader = new GLTFLoader();

  jsonButton.addEventListener("click", () => jsonInput.click());
  jsonInput.addEventListener("change", async () => {
    const file = jsonInput.files?.[0];
    jsonInput.value = "";
    if (!file) return;
    try {
      status.textContent = "Reading " + file.name + "…";
      const data = JSON.parse(await file.text());
      if (data.celestar !== 1 || !data.skinUrl || !Array.isArray(data.cosmetics)) {
        throw new Error("This JSON does not look like a Celestar character export.");
      }
      await loadCelestar(data);
      status.textContent = "Celestar character imported";
    } catch (error) {
      console.error(error);
      status.textContent = error.message || "Could not import JSON";
    }
  });

  async function loadCelestar(data) {
    const root = new THREE.Group();
    root.name = "Minefun Character";
    const anchors = {
      head: new THREE.Group(),
      upperBody: new THREE.Group(),
      split: new THREE.Group()
    };
    anchors.head.position.set(0, 2.25, 0);
    anchors.upperBody.position.set(0, 1.45, 0);
    anchors.split.position.set(0, 1.45, 0);
    Object.values(anchors).forEach(anchor => root.add(anchor));

    const texture = await new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(data.skinUrl, resolve, undefined, reject);
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;

    const skinMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.88 });
    const rect = (x, y, w, h) => [x / 64, 1 - (y + h) / 64, (x + w) / 64, 1 - y / 64];
    function skinBox(width, height, depth, uvRects, x, y, z) {
      const geometry = new THREE.BoxGeometry(width, height, depth);
      const uv = geometry.attributes.uv;
      const faces = uvRects;
      for (let face = 0; face < 6; face++) {
        const r = faces[face];
        const coords = [
          [r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]
        ];
        for (let i = 0; i < 4; i++) {
          uv.setXY(face * 4 + i, coords[i][0], coords[i][1]);
        }
      }
      uv.needsUpdate = true;
      const mesh = new THREE.Mesh(geometry, skinMaterial);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    }

    const headUV = [
      rect(0, 8, 8, 8), rect(16, 8, 8, 8), rect(8, 0, 8, 8),
      rect(16, 0, 8, 8), rect(8, 8, 8, 8), rect(24, 8, 8, 8)
    ];
    const bodyUV = [
      rect(16, 20, 4, 12), rect(28, 20, 4, 12), rect(20, 16, 8, 4),
      rect(28, 16, 8, 4), rect(20, 20, 8, 12), rect(32, 20, 8, 12)
    ];
    const armUV = [
      rect(40, 20, 4, 12), rect(48, 20, 4, 12), rect(44, 16, 4, 4),
      rect(48, 16, 4, 4), rect(44, 20, 4, 12), rect(52, 20, 4, 12)
    ];
    const legUV = [
      rect(0, 20, 4, 12), rect(8, 20, 4, 12), rect(4, 16, 4, 4),
      rect(8, 16, 4, 4), rect(4, 20, 4, 12), rect(12, 20, 4, 12)
    ];

    skinBox(0.5, 0.5, 0.5, headUV, 0, 2.5, 0);
    skinBox(0.5, 0.75, 0.25, bodyUV, 0, 1.875, 0);
    skinBox(0.25, 0.75, 0.25, armUV, -0.375, 1.875, 0);
    skinBox(0.25, 0.75, 0.25, armUV, 0.375, 1.875, 0);
    skinBox(0.25, 0.75, 0.25, legUV, -0.125, 0.75, 0);
    skinBox(0.25, 0.75, 0.25, legUV, 0.125, 0.75, 0);

    const jointNames = Object.keys(data.joints || {});
    const jointAnchors = {};
    for (const jointName of jointNames) {
      const joint = new THREE.Group();
      const p = data.joints[jointName] || {};
      joint.position.set((p.x || 0) * 0.01, (p.y || 0) * 0.01, (p.z || 0) * 0.01);
      joint.name = jointName;
      root.add(joint);
      jointAnchors[jointName] = joint;
    }

    const cosmeticRows = [];
    for (const cosmetic of data.cosmetics) {
      const row = document.createElement("label");
      row.className = "cosmetic-row";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = cosmetic.visible !== false;
      const name = document.createElement("span");
      name.textContent = cosmetic.name || cosmetic.type || "Cosmetic";
      const type = document.createElement("small");
      type.textContent = cosmetic.type || "item";
      const textWrap = document.createElement("span");
      textWrap.className = "cosmetic-name";
      textWrap.append(name, type);
      row.append(checkbox, textWrap);
      cosmeticsList.appendChild(row);
      cosmeticRows.push({ row, checkbox, cosmetic, object: null });
    }

    cosmeticsList.replaceChildren();
    for (const item of cosmeticRows) cosmeticsList.appendChild(item.row);

    const jobs = cosmeticRows.map(item => new Promise(resolve => {
      const cosmetic = item.cosmetic;
      if (!cosmetic.modelUrl) return resolve();
      loader.load(cosmetic.modelUrl, gltf => {
        const object = gltf.scene || gltf.scenes[0];
        const target = cosmetic.attachedTo === "head" ? anchors.head :
          cosmetic.attachedTo === "upperBody" ? anchors.upperBody :
          cosmetic.attachedTo === "split" ? anchors.split : anchors.upperBody;
        const t = cosmetic.transform || {};
        const pos = t.position || {};
        const rot = t.rotation || {};
        object.position.set(pos.x || 0, pos.y || 0, pos.z || 0);
        object.rotation.set(rot.x || 0, rot.y || 0, rot.z || 0);
        const scale = Number(t.scale);
        object.scale.setScalar(Number.isFinite(scale) && scale > 0 ? scale : 1);
        object.visible = cosmetic.visible !== false;
        object.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        target.add(object);
        item.object = object;
        resolve();
      }, undefined, error => {
        console.warn("Cosmetic failed to load:", cosmetic.name, error);
        item.row.classList.add("cosmetic-error");
        resolve();
      });
    }));

    cosmeticRows.forEach(item => {
      item.checkbox.addEventListener("change", () => {
        item.cosmetic.visible = item.checkbox.checked;
        if (item.object) item.object.visible = item.checkbox.checked;
      });
    });

    await Promise.all(jobs);
    onCharacterLoaded(root, "Minefun Character");
  }
}
