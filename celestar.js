import * as THREE from "three";

const JOINTS = {
  head: "HeadGroup",
  upperBody: "UpperBodyGroup",
  leftArm: "LeftArmGroup",
  leftElbow: "LeftArmDownGroup",
  rightArm: "RightArmGroup",
  rightElbow: "RightArmDownGroup",
  leftLeg: "LeftLegGroup",
  leftKnee: "LeftLegDownGroup",
  rightLeg: "RightLegGroup",
  rightKnee: "RightLegDownGroup"
};

function readVector(value) {
  if (Array.isArray(value)) {
    return { x: Number(value[0]) || 0, y: Number(value[1]) || 0, z: Number(value[2]) || 0 };
  }
  if (value && typeof value === "object") {
    const v = value.rotation && typeof value.rotation === "object" ? value.rotation : value;
    return { x: Number(v.x) || 0, y: Number(v.y) || 0, z: Number(v.z) || 0 };
  }
  return null;
}

function asRadians(value) {
  return Math.abs(value) > Math.PI * 2 ? THREE.MathUtils.degToRad(value) : value;
}

function applySavedJoints(model, joints) {
  if (!joints || typeof joints !== "object") return;
  for (const [key, nodeName] of Object.entries(JOINTS)) {
    const group = model.getObjectByName(nodeName);
    const vector = readVector(joints[key]);
    if (!group || !vector) continue;
    group.rotation.set(asRadians(vector.x), asRadians(vector.y), asRadians(vector.z));
  }
}

export function initCelestarImporter({ scene, GLTFLoader, onCharacterLoaded }) {
  const jsonInput = document.getElementById("celestarJsonInput");
  const jsonButton = document.getElementById("importCelestarBtn");
  const cosmeticsList = document.getElementById("cosmeticsList");
  const status = document.getElementById("celestarStatus");
  const loader = new GLTFLoader();
  const textureLoader = new THREE.TextureLoader();

  jsonButton.addEventListener("click", () => jsonInput.click());

  jsonInput.addEventListener("change", async () => {
    const file = jsonInput.files?.[0];
    jsonInput.value = "";
    if (!file) return;

    try {
      status.textContent = "Reading " + file.name + "…";
      const data = JSON.parse(await file.text());

      if (data.celestar !== 1 || typeof data.skinUrl !== "string" || !data.skinUrl.trim()) {
        throw new Error("This JSON is missing a valid Celestar skinUrl.");
      }
      if (data.cosmetics != null && !Array.isArray(data.cosmetics)) {
        throw new Error("The cosmetics field must be an array.");
      }

      status.textContent = "Loading Minefun body and skin…";
      await loadCelestar(data);
      status.textContent = "Minefun character imported";
    } catch (error) {
      console.error(error);
      status.textContent = error.message || "Could not import character";
    }
  });

  async function loadCelestar(data) {
    const root = new THREE.Group();
    root.name = "Minefun Character";

    const gltf = await loader.loadAsync("./assets/mainBody-DMQ2XBE5.glb");
    const model = gltf.scene || gltf.scenes[0];
    if (!model) throw new Error("The main body GLB has no scene.");

    model.name = "Minefun Rig";
    const requiredGroups = ["MainGroup", "HeadGroup", "UpperBodyGroup"];
    const missing = requiredGroups.filter((name) => !model.getObjectByName(name));
    if (missing.length) {
      throw new Error("The body GLB is missing groups: " + missing.join(", "));
    }

    let skinTexture;
    try {
      skinTexture = await textureLoader.loadAsync(data.skinUrl);
      skinTexture.colorSpace = THREE.SRGBColorSpace;
      skinTexture.flipY = false;
      skinTexture.needsUpdate = true;
    } catch (error) {
      throw new Error("The skin image could not be loaded. Check that skinUrl is public and allows browser access (CORS).");
    }

    model.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        material.map = skinTexture;
        material.needsUpdate = true;
      });
    });

    applySavedJoints(model, data.joints);
    root.add(model);
    root.userData.celestarSkinTexture = skinTexture;
    root.userData.jointNames = JOINTS;
    root.userData.jointGroups = Object.fromEntries(
      Object.entries(JOINTS).map(([key, name]) => [key, model.getObjectByName(name)])
    );
    root.userData.celestarData = data;

    cosmeticsList.replaceChildren();
    const cosmeticRows = [];
    const cosmetics = Array.isArray(data.cosmetics) ? data.cosmetics : [];

    for (const cosmetic of cosmetics) {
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

    const jobs = cosmeticRows.map((item) => new Promise((resolve) => {
      const cosmetic = item.cosmetic;
      if (!cosmetic.modelUrl) {
        item.row.classList.add("cosmetic-error");
        return resolve();
      }

      loader.load(
        cosmetic.modelUrl,
        (cosmeticGltf) => {
          const object = cosmeticGltf.scene || cosmeticGltf.scenes[0];
          if (!object) {
            item.row.classList.add("cosmetic-error");
            return resolve();
          }

          const attachedTo = String(cosmetic.attachedTo || "upperBody");
          const targetName = JOINTS[attachedTo] || JOINTS[attachedTo.toLowerCase()] ||
            (attachedTo.toLowerCase() === "split" || attachedTo.toLowerCase() === "root"
              ? "MainGroup"
              : attachedTo.toLowerCase() === "head" ? "HeadGroup" : attachedTo);
          const target = model.getObjectByName(targetName) ||
            model.getObjectByName(attachedTo) ||
            model.getObjectByName("MainGroup");
          const transform = cosmetic.transform || {};
          const position = readVector(transform.position) || { x: 0, y: 0, z: 0 };
          const rotation = readVector(transform.rotation) || { x: 0, y: 0, z: 0 };
          const scaleValue = transform.scale;
          const scaleVector = Array.isArray(scaleValue)
            ? { x: Number(scaleValue[0]) || 1, y: Number(scaleValue[1]) || 1, z: Number(scaleValue[2]) || 1 }
            : scaleValue && typeof scaleValue === "object"
              ? { x: Number(scaleValue.x) || 1, y: Number(scaleValue.y) || 1, z: Number(scaleValue.z) || 1 }
              : null;

          object.position.set(position.x, position.y, position.z);
          object.rotation.set(asRadians(rotation.x), asRadians(rotation.y), asRadians(rotation.z));
          if (scaleVector) object.scale.set(scaleVector.x, scaleVector.y, scaleVector.z);
          else {
            const scalar = Number(scaleValue);
            object.scale.setScalar(Number.isFinite(scalar) && scalar > 0 ? scalar : 1);
          }
          object.visible = cosmetic.visible !== false;
          object.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });

          target.add(object);
          item.object = object;
          resolve();
        },
        undefined,
        (error) => {
          console.warn("Cosmetic failed to load:", cosmetic.name, error);
          item.row.classList.add("cosmetic-error");
          resolve();
        }
      );
    }));

    cosmeticRows.forEach((item) => {
      item.checkbox.addEventListener("change", () => {
        item.cosmetic.visible = item.checkbox.checked;
        if (item.object) item.object.visible = item.checkbox.checked;
      });
    });

    await Promise.all(jobs);
    onCharacterLoaded(root, "Minefun Character");
  }
}
