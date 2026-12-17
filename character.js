import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { initCelestarImporter } from "./celestar.js";

const viewport = document.getElementById("viewport");
const loadingOverlay = document.getElementById("loadingOverlay");
const statusText = document.getElementById("statusText");
const toastElement = document.getElementById("toast");
const modelInput = document.getElementById("modelFileInput");

let scene, camera, renderer, orbit, transform, clock;
let characterRoot = null;
let skeletonHelper = null;
let mixer = null;
let currentAction = null;
let animationClips = [];
let currentClip = null;
let isPlaying = false;
let toastTimer = null;
let isDemo = true;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const $ = (id) => document.getElementById(id);

function toast(message) {
  toastElement.textContent = message;
  toastElement.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove("show"), 2600);
}

function setStatus(message) {
  statusText.textContent = message;
  $("footerStatus").textContent = message;
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x171a25);
  scene.fog = new THREE.Fog(0x171a25, 16, 42);

  camera = new THREE.PerspectiveCamera(42, viewport.clientWidth / viewport.clientHeight, 0.1, 200);
  camera.position.set(5.5, 4.2, 7.5);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  viewport.prepend(renderer.domElement);

  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.06;
  orbit.target.set(0, 1.35, 0);
  orbit.minDistance = 2;
  orbit.maxDistance = 30;

  transform = new TransformControls(camera, renderer.domElement);
  transform.setMode("translate");
  transform.addEventListener("dragging-changed", (event) => { orbit.enabled = !event.value; });
  transform.addEventListener("objectChange", syncInspector);
  scene.add(transform.getHelper());

  const hemi = new THREE.HemisphereLight(0xcbd4ff, 0x34313d, 2.0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 3.0);
  keyLight.position.set(4, 8, 5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x8c86ff, 1.25);
  fillLight.position.set(-5, 3, -4);
  scene.add(fillLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x20232d, roughness: 0.92, metalness: 0.02 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.025;
  floor.receiveShadow = true;
  floor.name = "Ground";
  scene.add(floor);

  const grid = new THREE.GridHelper(40, 40, 0x62617d, 0x3b3d4d);
  grid.position.y = 0.002;
  scene.add(grid);

  clock = new THREE.Clock();
  renderer.domElement.addEventListener("pointerdown", onViewportPointerDown);
  window.addEventListener("resize", onResize);
  createDemoCharacter();
  bindUI();
  initCelestarImporter({
    scene,
    GLTFLoader,
    onCharacterLoaded: (root, name) => {
      clearCharacter();
      isDemo = false;
      characterRoot = root;
      characterRoot.name = name;
      scene.add(characterRoot);
      transform.attach(characterRoot);
      refreshJointEditor();
      skeletonHelper = null;
      mixer = null;
      setAnimationList([]);
      $("showBonesToggle").checked = false;
      $("showBonesToggle").disabled = true;
      $("skeletonInfo").textContent = "Celestar pose data";
      $("boneCount").textContent = "—";
      $("treeCharacterName").textContent = name;
      $("inspectorName").textContent = name;
      $("viewportObjectName").textContent = name.toUpperCase();
      $("demoCharacterBtn").classList.remove("active");
      $("characterTreeItem").classList.add("selected");
      frameCharacter();
      syncInspector();
      loadingOverlay.classList.add("hidden");
      setStatus("Celestar character imported");
      toast("Minefun character imported.");
    }
  });
  loadingOverlay.classList.add("hidden");
  setStatus("Scene ready");
  animate();
}

function createDemoCharacter() {
  clearCharacter();
  isDemo = true;
  const root = new THREE.Group();
  root.name = "Demo Character";
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8a985, roughness: 0.72 });
  const outfit = new THREE.MeshStandardMaterial({ color: 0x7770c8, roughness: 0.65 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x303447, roughness: 0.8 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x171b27, roughness: 0.8 });

  function part(geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  part(new THREE.SphereGeometry(0.34, 32, 24), skin, 0, 2.55, 0, 0.9, 1.05, 0.9);
  part(new THREE.BoxGeometry(0.78, 0.9, 0.42), outfit, 0, 1.75, 0, 1, 1, 1);
  part(new THREE.CylinderGeometry(0.12, 0.15, 0.55, 16), skin, 0, 1.15, 0);
  part(new THREE.CapsuleGeometry(0.13, 0.68, 5, 12), outfit, -0.53, 1.82, 0, 1, 0.72, 1);
  part(new THREE.CapsuleGeometry(0.13, 0.68, 5, 12), outfit, 0.53, 1.82, 0, 1, 0.72, 1);
  part(new THREE.SphereGeometry(0.15, 20, 16), skin, -0.53, 1.38, 0);
  part(new THREE.SphereGeometry(0.15, 20, 16), skin, 0.53, 1.38, 0);
  part(new THREE.CapsuleGeometry(0.17, 0.68, 5, 12), dark, -0.2, 0.72, 0, 1, 1, 1);
  part(new THREE.CapsuleGeometry(0.17, 0.68, 5, 12), dark, 0.2, 0.72, 0, 1, 1, 1);
  part(new THREE.BoxGeometry(0.34, 0.16, 0.52), shoe, -0.2, 0.13, 0.08);
  part(new THREE.BoxGeometry(0.34, 0.16, 0.52), shoe, 0.2, 0.13, 0.08);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x252333 });
  part(new THREE.SphereGeometry(0.035, 12, 12), eyeMat, -0.105, 2.59, 0.29);
  part(new THREE.SphereGeometry(0.035, 12, 12), eyeMat, 0.105, 2.59, 0.29);

  scene.add(root);
  characterRoot = root;
  transform.attach(root);
  $("treeCharacterName").textContent = root.name;
  $("inspectorName").textContent = root.name;
  $("viewportObjectName").textContent = root.name.toUpperCase();
  $("skeletonInfo").textContent = "Demo only";
  $("boneCount").textContent = "—";
  $("showBonesToggle").checked = false;
  $("showBonesToggle").disabled = true;
  setAnimationList([]);
  syncInspector();
  frameCharacter();
  refreshJointEditor();
}

function clearCharacter() {
  stopAnimation();
  if (transform) transform.detach();
  if (skeletonHelper) {
    scene.remove(skeletonHelper);
    skeletonHelper.geometry.dispose();
    skeletonHelper.material.dispose();
    skeletonHelper = null;
  }
  if (characterRoot) {
    scene.remove(characterRoot);
    const skinTexture = characterRoot.userData.celestarSkinTexture;
    if (skinTexture) skinTexture.dispose();
    characterRoot.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (material.map && material.map !== skinTexture) material.map.dispose();
          material.dispose();
        });
      }
    });
    characterRoot = null;
  }
  mixer = null;
  animationClips = [];
  currentClip = null;
}

function setAnimationList(clips) {
  animationClips = clips || [];
  const select = $("animationSelect");
  select.innerHTML = "";
  if (!animationClips.length) {
    select.add(new Option("No clips found", ""));
    select.disabled = true;
    $("animationStatus").textContent = "No animation selected";
    $("clipDuration").textContent = "—";
    $("timelineScrubber").disabled = true;
    $("timelineScrubber").value = 0;
    $("timeReadout").textContent = "00:00 / 00:00";
    return;
  }
  animationClips.forEach((clip, index) => select.add(new Option(clip.name || "Animation " + (index + 1), String(index))));
  select.disabled = false;
  select.value = "0";
  selectAnimation(0);
}

function selectAnimation(index) {
  if (!mixer || !animationClips[index]) return;
  stopAnimation();
  currentClip = animationClips[index];
  currentAction = mixer.clipAction(currentClip);
  currentAction.reset();
  currentAction.enabled = true;
  currentAction.setLoop(THREE.LoopRepeat, Infinity);
  $("animationStatus").textContent = currentClip.name || "Animation " + (index + 1);
  $("clipDuration").textContent = currentClip.duration.toFixed(2) + " s";
  $("timelineScrubber").disabled = false;
  $("timelineScrubber").value = 0;
  updateTimeReadout(0);
  $("playbackState").textContent = "Ready";
}

function stopAnimation() {
  if (currentAction) {
    currentAction.stop();
    currentAction = null;
  }
  if (mixer) mixer.setTime(0);
  isPlaying = false;
  if ($("playbackState")) $("playbackState").textContent = "Stopped";
  if ($("playAnimationBtn")) $("playAnimationBtn").textContent = "▶";
  if ($("timelineScrubber")) $("timelineScrubber").value = 0;
  if (currentClip) updateTimeReadout(0);
}

function togglePlayback() {
  if (!currentAction || !currentClip) {
    toast("This character has no animation clips. Import a rigged GLB.");
    return;
  }
  if (isPlaying) {
    currentAction.paused = true;
    isPlaying = false;
    $("playAnimationBtn").textContent = "▶";
    $("playbackState").textContent = "Paused";
  } else {
    currentAction.paused = false;
    currentAction.play();
    isPlaying = true;
    $("playAnimationBtn").textContent = "Ⅱ";
    $("playbackState").textContent = "Playing";
  }
}

function updateTimeReadout(time) {
  const duration = currentClip ? currentClip.duration : 0;
  const fmt = (value) => {
    const mins = Math.floor(value / 60).toString().padStart(2, "0");
    const secs = Math.floor(value % 60).toString().padStart(2, "0");
    return mins + ":" + secs;
  };
  $("timeReadout").textContent = fmt(time) + " / " + fmt(duration);
}

function importModel(file) {
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["glb", "gltf"].includes(ext)) {
    toast("Please choose a .glb or .gltf file.");
    return;
  }
  loadingOverlay.classList.remove("hidden");
  setStatus("Importing " + file.name);
  const reader = new FileReader();
  reader.onload = () => {
    const loader = new GLTFLoader();
    const resourcePath = ext === "gltf" ? "" : undefined;
    loader.parse(reader.result, resourcePath || "", (gltf) => {
      clearCharacter();
      isDemo = false;
      characterRoot = gltf.scene || gltf.scenes[0];
      characterRoot.name = file.name.replace(/\.(glb|gltf)$/i, "");
      characterRoot.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) {
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material) => { material.needsUpdate = true; });
          }
        }
      });
      scene.add(characterRoot);
      transform.attach(characterRoot);
      refreshJointEditor();
      mixer = gltf.animations.length ? new THREE.AnimationMixer(characterRoot) : null;
      const bones = [];
      characterRoot.traverse((object) => { if (object.isBone) bones.push(object); });
      skeletonHelper = bones.length ? new THREE.SkeletonHelper(characterRoot) : null;
      if (skeletonHelper) {
        skeletonHelper.visible = $("showBonesToggle").checked;
        scene.add(skeletonHelper);
      }
      $("showBonesToggle").disabled = !skeletonHelper;
      $("showBonesToggle").checked = false;
      $("skeletonInfo").textContent = skeletonHelper ? "Detected" : "Not detected";
      $("boneCount").textContent = skeletonHelper ? String(bones.length) : "—";
      $("treeCharacterName").textContent = characterRoot.name;
      $("inspectorName").textContent = characterRoot.name;
      $("viewportObjectName").textContent = characterRoot.name.toUpperCase();
      setAnimationList(gltf.animations);
      $("demoCharacterBtn").classList.remove("active");
      $("characterTreeItem").classList.add("selected");
      frameCharacter();
      syncInspector();
      loadingOverlay.classList.add("hidden");
      setStatus("Imported " + file.name);
      toast("Character imported successfully.");
    }, (error) => {
      console.error(error);
      loadingOverlay.classList.add("hidden");
      setStatus("Import failed");
      toast("Could not read this model. Check the GLB / GLTF file.");
    });
  };
  reader.onerror = () => {
    loadingOverlay.classList.add("hidden");
    setStatus("Import failed");
    toast("Could not read the selected file.");
  };
  reader.readAsArrayBuffer(file);
}

function frameCharacter() {
  if (!characterRoot) return;
  const box = new THREE.Box3().setFromObject(characterRoot);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const distance = maxDim * 2.35;
  orbit.target.copy(center);
  camera.position.set(center.x + distance * 0.72, center.y + distance * 0.48, center.z + distance);
  camera.near = Math.max(0.01, maxDim / 100);
  camera.far = Math.max(200, maxDim * 30);
  camera.updateProjectionMatrix();
  orbit.update();
}

function setView(view) {
  const target = orbit.target.clone();
  const distance = camera.position.distanceTo(target);
  if (view === "front") camera.position.set(target.x, target.y, target.z + distance);
  else if (view === "side") camera.position.set(target.x + distance, target.y, target.z);
  else if (view === "top") camera.position.set(target.x, target.y + distance, target.z + 0.001);
  else {
    camera.position.set(target.x + distance * 0.65, target.y + distance * 0.45, target.z + distance * 0.85);
  }
  camera.lookAt(target);
  orbit.update();
  document.querySelectorAll(".view-tab").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
}

function syncInspector() {
  if (!characterRoot) return;
  const p = characterRoot.position;
  const r = characterRoot.rotation;
  const s = characterRoot.scale;
  $("posX").value = p.x.toFixed(2);
  $("posY").value = p.y.toFixed(2);
  $("posZ").value = p.z.toFixed(2);
  $("rotX").value = THREE.MathUtils.radToDeg(r.x).toFixed(0);
  $("rotY").value = THREE.MathUtils.radToDeg(r.y).toFixed(0);
  $("rotZ").value = THREE.MathUtils.radToDeg(r.z).toFixed(0);
  $("scaleX").value = s.x.toFixed(2);
  $("scaleY").value = s.y.toFixed(2);
  $("scaleZ").value = s.z.toFixed(2);
}

function applyInspectorInputs() {
  if (!characterRoot) return;
  characterRoot.position.set(numberValue("posX"), numberValue("posY"), numberValue("posZ"));
  characterRoot.rotation.set(
    THREE.MathUtils.degToRad(numberValue("rotX")),
    THREE.MathUtils.degToRad(numberValue("rotY")),
    THREE.MathUtils.degToRad(numberValue("rotZ"))
  );
  characterRoot.scale.set(
    Math.max(0.01, numberValue("scaleX")),
    Math.max(0.01, numberValue("scaleY")),
    Math.max(0.01, numberValue("scaleZ"))
  );
  syncInspector();
}

function numberValue(id) {
  const value = Number($(id).value);
  return Number.isFinite(value) ? value : 0;
}

function onViewportPointerDown(event) {
  if (transform.dragging || event.target !== renderer.domElement) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (!characterRoot) return;
  const hits = raycaster.intersectObject(characterRoot, true);
  if (hits.length) {
    transform.attach(characterRoot);
    $("characterTreeItem").classList.add("selected");
  }
}

function onResize() {
  if (!renderer || !camera) return;
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  if (mixer && isPlaying && currentAction && currentClip) {
    mixer.update(delta);
    const time = currentAction.time % currentClip.duration;
    $("timelineScrubber").value = String(Math.round((time / currentClip.duration) * 1000));
    updateTimeReadout(time);
  }
  if (skeletonHelper) skeletonHelper.update();
  orbit.update();
  renderer.render(scene, camera);
}

function bindUI() {
  $("uploadModelBtn").addEventListener("click", () => modelInput.click());
  modelInput.addEventListener("change", (event) => {
    importModel(event.target.files[0]);
    event.target.value = "";
  });
  $("demoCharacterBtn").addEventListener("click", () => {
    $("demoCharacterBtn").classList.add("active");
    createDemoCharacter();
    toast("Demo character restored.");
  });
  $("jointSelect").addEventListener("change", syncJointControls);
  ["jointX", "jointY", "jointZ"].forEach((id) => $(id).addEventListener("input", applyJointControls));
  $("resetJointBtn").addEventListener("click", resetSelectedJoint);
  $("playAnimationBtn").addEventListener("click", togglePlayback);
  $("stopAnimationBtn").addEventListener("click", stopAnimation);
  $("animationSelect").addEventListener("change", (event) => selectAnimation(Number(event.target.value)));
  $("timelineScrubber").addEventListener("input", (event) => {
    if (!mixer || !currentClip || !currentAction) return;
    const time = (Number(event.target.value) / 1000) * currentClip.duration;
    currentAction.paused = true;
    currentAction.play();
    mixer.setTime(time);
    isPlaying = false;
    $("playAnimationBtn").textContent = "▶";
    $("playbackState").textContent = "Paused";
    updateTimeReadout(time);
  });
  $("showBonesToggle").addEventListener("change", (event) => {
    if (skeletonHelper) skeletonHelper.visible = event.target.checked;
  });
  ["posX","posY","posZ","rotX","rotY","rotZ","scaleX","scaleY","scaleZ"].forEach((id) => {
    $(id).addEventListener("change", applyInspectorInputs);
  });
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      transform.setMode(button.dataset.mode);
      document.querySelectorAll("[data-mode]").forEach((item) => item.classList.toggle("active", item === button));
    });
  });
  document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
  $("frameModelBtn").addEventListener("click", frameCharacter);
  $("resetViewBtn").addEventListener("click", () => { frameCharacter(); toast("Camera view reset."); });
  $("removeCharacterBtn").addEventListener("click", () => {
    if (!characterRoot) return;
    clearCharacter();
    $("treeCharacterName").textContent = "No character";
    $("inspectorName").textContent = "Nothing selected";
    $("viewportObjectName").textContent = "EMPTY SCENE";
    $("skeletonInfo").textContent = "Not detected";
    $("boneCount").textContent = "—";
    $("showBonesToggle").checked = false;
    $("showBonesToggle").disabled = true;
    setAnimationList([]);
    syncInspectorEmpty();
    refreshJointEditor();
    setStatus("Character removed");
    toast("Character removed from the scene.");
  });
  $("exportImageBtn").addEventListener("click", () => {
    renderer.render(scene, camera);
    const link = document.createElement("a");
    link.download = "space-studio-character.png";
    link.href = renderer.domElement.toDataURL("image/png");
    link.click();
    toast("Viewport image exported.");
  });
  window.addEventListener("keydown", (event) => {
    if (["INPUT","SELECT","TEXTAREA"].includes(document.activeElement.tagName)) return;
    const key = event.key.toLowerCase();
    if (key === "w") setTransformMode("translate");
    if (key === "e") setTransformMode("rotate");
    if (key === "r") setTransformMode("scale");
    if (key === "f") frameCharacter();
    if (key === " ") {
      event.preventDefault();
      togglePlayback();
    }
  });
}

function setTransformMode(mode) {
  transform.setMode(mode);
  document.querySelectorAll("[data-mode]").forEach((button) => button.classList.toggle("active", button.dataset.mode === mode));
}

const JOINT_NODE_NAMES = {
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

function getJointGroup(key) {
  if (!characterRoot) return null;
  return characterRoot.userData.jointGroups?.[key] ||
    characterRoot.getObjectByName(JOINT_NODE_NAMES[key]) ||
    null;
}

function refreshJointEditor() {
  const select = $("jointSelect");
  if (!select) return;
  const available = Object.keys(JOINT_NODE_NAMES).filter((key) => getJointGroup(key));
  const enabled = available.length > 0;
  select.disabled = !enabled;
  ["jointX", "jointY", "jointZ", "resetJointBtn"].forEach((id) => $(id).disabled = !enabled);
  $("jointHelp").textContent = enabled
    ? available.length + " joints available. Adjust the sliders to pose the model."
    : "This model has no compatible Minefun joint groups.";
  if (enabled && !available.includes(select.value)) select.value = available[0];
  syncJointControls();
}

function syncJointControls() {
  const group = getJointGroup($("jointSelect").value);
  const values = group
    ? [group.rotation.x, group.rotation.y, group.rotation.z].map((v) => Math.round(THREE.MathUtils.radToDeg(v)))
    : [0, 0, 0];
  ["jointX", "jointY", "jointZ"].forEach((id, index) => {
    $(id).value = String(THREE.MathUtils.clamp(values[index], -90, 90));
    $("joint" + ["X", "Y", "Z"][index] + "Value").textContent = $(id).value + "°";
  });
}

function applyJointControls() {
  const group = getJointGroup($("jointSelect").value);
  if (!group) return;
  group.rotation.set(
    THREE.MathUtils.degToRad(Number($("jointX").value)),
    THREE.MathUtils.degToRad(Number($("jointY").value)),
    THREE.MathUtils.degToRad(Number($("jointZ").value))
  );
  ["jointX", "jointY", "jointZ"].forEach((id) => {
    $("joint" + id.slice(-1) + "Value").textContent = $(id).value + "°";
  });
}

function resetSelectedJoint() {
  const group = getJointGroup($("jointSelect").value);
  if (!group) return;
  group.rotation.set(0, 0, 0);
  syncJointControls();
}

function syncInspectorEmpty() {
  ["posX","posY","posZ","rotX","rotY","rotZ"].forEach((id) => $(id).value = "0");
  ["scaleX","scaleY","scaleZ"].forEach((id) => $(id).value = "1");
}

try {
  init();
} catch (error) {
  console.error(error);
  loadingOverlay.classList.remove("hidden");
  loadingOverlay.innerHTML = "<span>3D engine could not start. Check WebGL support and reload the page.</span>";
  setStatus("Engine startup failed");
}
