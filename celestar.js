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

      status.textContent = "Loading Minefun body model…";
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
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    root.add(model);

    const anchors = {
      head: model.getObjectByName("HeadGroup"),
      upperBody: model.getObjectByName("UpperBodyGroup"),
      split: model.getObjectByName("MainGroup")
    };

    const missing = ["HeadGroup", "UpperBodyGroup", "MainGroup"]
      .filter((name) => !model.getObjectByName(name));
    if (missing.length) {
      throw new Error("The body model is missing required groups: " + missing.join(", "));
    }

    cosmeticsList.replaceChildren();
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

    const jobs = cosmeticRows.map((item) => new Promise((resolve) => {
      const cosmetic = item.cosmetic;
      if (!cosmetic.modelUrl) return resolve();

      loader.load(
        cosmetic.modelUrl,
        (cosmeticGltf) => {
          const object = cosmeticGltf.scene || cosmeticGltf.scenes[0];
          const target = cosmetic.attachedTo === "head"
            ? anchors.head
            : cosmetic.attachedTo === "split"
              ? anchors.split
              : anchors.upperBody;

          const transform = cosmetic.transform || {};
          const position = transform.position || {};
          const rotation = transform.rotation || {};

          object.position.set(position.x || 0, position.y || 0, position.z || 0);
          object.rotation.set(rotation.x || 0, rotation.y || 0, rotation.z || 0);

          const scale = Number(transform.scale);
          object.scale.setScalar(Number.isFinite(scale) && scale > 0 ? scale : 1);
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
