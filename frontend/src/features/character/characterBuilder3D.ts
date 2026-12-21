import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { BODY_TONE_PALETTES, OUTFIT_PALETTES, type CharacterAppearance, type CharacterPose } from "./characterModel";

// KayKit Adventurers (CC0). Keep the shared source skeletons and textures immutable.
const models = new Map<string, Promise<GLTF>>();
const outfits: Record<string, string> = {
  o0: "Rogue", o1: "Rogue_Hooded", o2: "Mage", o3: "Knight", o4: "Mage",
  o5: "Rogue", o6: "Barbarian", o7: "Knight", o8: "Mage", o9: "Barbarian",
};

export function loadCharacter(appearance: CharacterAppearance) {
  const name = outfits[appearance.outfitCode] ?? "Rogue";
  let source = models.get(name);
  if (!source) {
    source = new GLTFLoader().loadAsync(`/characters/${name}.glb`).catch((error) => {
      models.delete(name);
      throw error;
    });
    models.set(name, source);
  }
  return source;
}

function wardrobeTexture(texture: THREE.Texture, appearance: CharacterAppearance) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(texture.image as CanvasImageSource, 0, 0, 512, 512);
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;
  const skin = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  // All five atlases use the same 8 x 4 swatch grid.
  function swatch(x: number, y: number, color: string) {
    const gradient = ctx.createLinearGradient(0, y * 128, 0, y * 128 + 128);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, new THREE.Color(color).multiplyScalar(0.55).getStyle());
    ctx.fillStyle = gradient;
    ctx.fillRect(x * 64, y * 128, 64, 128);
  }
  swatch(0, 0, skin.skin);
  if (appearance.outfitCode === "o4") swatch(1, 0, "#733855");
  if (appearance.outfitCode === "o5") swatch(1, 0, "#28314b");
  if (appearance.outfitCode === "o3") swatch(1, 0, "#663f2a");
  if (appearance.outfitCode === "o9") {
    swatch(1, 0, outfit.secondary);
    swatch(6, 0, outfit.main);
    swatch(7, 0, outfit.shoe);
    swatch(7, 1, outfit.pants);
  }
  swatch(0, 1, outfit.main);
  swatch(1, 1, outfit.secondary);
  if (outfits[appearance.outfitCode] === "Knight") swatch(2, 1, outfit.main);
  if (outfits[appearance.outfitCode] === "Mage") swatch(7, 1, outfit.pants);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  return map;
}

function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function headwear(head: THREE.Group, code: string, mage: boolean) {
  const ball = (r: number) => new THREE.SphereGeometry(r, 24, 16);
  if (code === "h8") {
    const { main, secondary } = OUTFIT_PALETTES.o9;
    part(head, new THREE.CylinderGeometry(0.32, 0.62, 0.52, 24), main, 0.03, 0.44, 0).rotation.z = -0.12;
    part(head, ball(0.32), main, 0.09, 0.68, 0).scale.set(1.13, 0.7, 1);
    part(head, new THREE.ConeGeometry(0.27, 0.66, 24), main, 0.44, 0.65, 0).rotation.z = -1.94;
    part(head, ball(0.17), secondary, 0.73, 0.49, 0);
    part(head, new THREE.TorusGeometry(0.55, 0.115, 12, 36), secondary, 0, 0.19, 0).rotation.x = Math.PI / 2;
  } else if (code === "h1" || code === "h5") {
    const color = code === "h1" ? "#293964" : "#975733";
    part(head, new THREE.SphereGeometry(0.64, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), color, 0, 0.18, 0).scale.y = 0.76;
    part(head, new THREE.TorusGeometry(0.56, 0.1, 12, 36), color, 0, 0.2, 0).rotation.x = Math.PI / 2;
    if (code === "h1") part(head, ball(0.125), "#91bbff", 0, 0.7, 0);
    else for (const side of [-1, 1]) {
      part(head, ball(0.19), color, side * 0.43, 0.55, 0);
      part(head, ball(0.12), "#f8c898", side * 0.43, 0.55, 0.12).scale.z = 0.35;
    }
  } else if (code === "h2") {
    part(head, new THREE.TorusGeometry(0.59, 0.048, 10, 32, Math.PI), "#232b49", 0, 0, 0);
    for (const side of [-1, 1]) {
      part(head, ball(0.23), "#27304d", side * 0.56, 0, 0).scale.x = 0.65;
      part(head, ball(0.155), "#84e8ff", side * 0.68, 0, 0).scale.x = 0.3;
    }
  } else if (code === "h3") {
    part(head, ball(0.64), "#904931", -0.06, 0.37, 0).scale.y = 0.4;
    part(head, ball(0.065), "#512e23", -0.06, 0.63, 0);
  } else if (code === "h4") {
    for (const side of [-1, 1]) {
      part(head, new THREE.ConeGeometry(0.22, 0.48, 4), "#28314b", side * 0.39, 0.5, 0).rotation.z = -side * 0.32;
      part(head, new THREE.ConeGeometry(0.12, 0.28, 4), "#ff9cb9", side * 0.4, 0.51, 0.09).rotation.z = -side * 0.32;
    }
  } else if (code === "h6") {
    const visor = part(head, ball(0.72), "#90caff", 0, 0, 0);
    visor.material.transparent = true;
    visor.material.opacity = 0.19;
    visor.material.depthWrite = false;
    for (const side of [-1, 1]) part(head, ball(0.22), "#fff8ed", side * 0.66, 0, 0).scale.x = 0.5;
    part(head, new THREE.CylinderGeometry(0.018, 0.018, 0.44), "#cbeaff", 0.66, 0.34, 0);
    part(head, ball(0.075), "#ff8438", 0.66, 0.56, 0);
  } else if (code === "h7" && !mage) {
    part(head, new THREE.CylinderGeometry(0.81, 0.81, 0.07, 24), "#382356", 0, 0.26, 0);
    part(head, new THREE.ConeGeometry(0.59, 0.82, 16), "#493577", 0, 0.69, 0);
    part(head, new THREE.CylinderGeometry(0.49, 0.59, 0.13, 16), "#ffc65d", 0, 0.36, 0);
  }
}

function accessories(root: THREE.Group, head: THREE.Group, code: string) {
  if (code === "a7") {
    const ivory = OUTFIT_PALETTES.o9.secondary;
    const tuft = new THREE.SphereGeometry(0.21, 18, 12);
    part(head, tuft, ivory, 0, -0.47, 0.46).scale.set(1.35, 1.43, 0.88);
    for (const side of [-1, 1]) {
      part(head, tuft, ivory, side * 0.24, -0.38, 0.4).scale.y = 1.15;
      part(head, tuft, ivory, side * 0.4, -0.25, 0.29).scale.set(0.8, 1, 0.9);
      part(head, tuft, "#ffffff", side * 0.14, -0.27, 0.57).scale.set(0.86, 0.43, 0.52);
    }
    part(head, tuft, "#f49b7a", 0, -0.17, 0.6).scale.setScalar(0.47);
  } else if (code === "a1") {
    for (const side of [-1, 1]) part(head, new THREE.TorusGeometry(0.15, 0.018, 8, 24), "#ffcb64", side * 0.2, -0.09, 0.54);
    part(head, new THREE.BoxGeometry(0.11, 0.025, 0.025), "#ffcb64", 0, -0.08, 0.54);
  } else if (code === "a2") {
    part(head, new THREE.TorusGeometry(0.41, 0.125, 12, 24), "#dc4456", 0, -0.45, 0).rotation.x = Math.PI / 2;
    part(head, new THREE.BoxGeometry(0.17, 0.4, 0.07), "#dc4456", 0.2, -0.68, 0.41).rotation.z = 0.2;
  } else if (code === "a3") {
    part(root, new THREE.BoxGeometry(0.73, 0.73, 0.35), "#bd6931", 0, 0, -0.48);
    part(root, new THREE.BoxGeometry(0.51, 0.26, 0.13), "#edab53", 0, -0.12, -0.66);
  } else if (code === "a5") {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const feather = part(root, new THREE.OctahedronGeometry(0.65), "#caeeff", side * (0.72 - i * 0.08), 0.38 - i * 0.21, -0.36);
      feather.scale.set(1, 0.23, 0.15);
      feather.rotation.z = side * (0.65 - i * 0.24);
    }
  }
}

export function buildCharacterRig(appearance: CharacterAppearance, source: GLTF) {
  const root = new THREE.Group();
  const model = clone(source.scene);
  model.position.y = -1.03;
  model.scale.setScalar(1.12);
  root.add(model);
  let material: THREE.MeshStandardMaterial | undefined;
  model.traverse((node) => {
    if (!("isMesh" in node && node.isMesh)) return;
    const mesh = node as THREE.Mesh;
    if (!material) {
      const original = mesh.material as THREE.MeshStandardMaterial;
      material = original.clone();
      material.map = wardrobeTexture(original.map!, appearance);
    }
    mesh.material = material;
    node.frustumCulled = false;
    if (node.name.endsWith("_Hat")) node.visible = appearance.headgearCode === "h7";
    if (node.name.endsWith("_Cape")) node.visible = ["o4", "o8"].includes(appearance.outfitCode);
  });
  const mixer = new THREE.AnimationMixer(model);
  const actions = source.animations.map((clip) => mixer.clipAction(clip));
  // Bind in the rest pose, preserving the offsets in wardrobe coordinates.
  const head = new THREE.Group();
  const chest = new THREE.Group();
  head.position.y = 0.87;
  root.add(head, chest);
  headwear(head, appearance.headgearCode, !!model.getObjectByName("Mage_Hat"));
  accessories(chest, head, appearance.accessoryCode);
  if (appearance.outfitCode === "o9") {
    const { main, secondary, shoe } = OUTFIT_PALETTES.o9;
    part(chest, new THREE.CylinderGeometry(0.42, 0.5, 0.78, 24), main, 0, -0.06, 0);
    part(chest, new THREE.TorusGeometry(0.46, 0.065, 10, 32), secondary, 0, -0.44, 0).rotation.x = Math.PI / 2;
    part(chest, new THREE.CylinderGeometry(0.495, 0.51, 0.15, 24), shoe, 0, -0.23, 0);
    part(chest, new THREE.BoxGeometry(0.24, 0.19, 0.06), "#ffc543", 0, -0.23, 0.51);
    part(chest, new THREE.BoxGeometry(0.14, 0.09, 0.04), shoe, 0, -0.23, 0.54);
  } else if (appearance.outfitCode === "o3") {
    part(chest, new THREE.BoxGeometry(0.56, 0.75, 0.08), "#77412c", 0, -0.12, 0.41);
    part(chest, new THREE.BoxGeometry(0.38, 0.2, 0.04), "#b47749", 0, -0.25, 0.46);
  } else if (appearance.outfitCode === "o7") {
    part(chest, new THREE.BoxGeometry(0.43, 0.26, 0.1), "#f0782c", 0, 0, 0.41);
    part(chest, new THREE.BoxGeometry(0.26, 0.1, 0.04), "#233961", 0, 0, 0.47);
  }
  model.getObjectByName("head")!.attach(head);
  model.getObjectByName("chest")!.attach(chest);
  const book = new THREE.Group();
  part(book, new THREE.BoxGeometry(0.48, 0.38, 0.08), "#354990", 0, 0, 0);
  part(book, new THREE.BoxGeometry(0.42, 0.32, 0.07), "#fff2cb", 0, 0, 0.02);
  root.add(book);
  const cup = new THREE.Group();
  part(cup, new THREE.CylinderGeometry(0.13, 0.09, 0.29), "#fff4de", 0, 0, 0);
  part(cup, new THREE.CylinderGeometry(0.12, 0.105, 0.12), "#a55934", 0, 0, 0);
  part(cup, new THREE.CylinderGeometry(0.14, 0.14, 0.04), "#3d3034", 0, 0.15, 0);
  root.add(cup);
  const aura = appearance.auraCode;
  const particles: THREE.Mesh[] = [];
  if (aura === "u1" || aura === "u4") {
    part(root, new THREE.TorusGeometry(1, 0.025, 8, 48), aura === "u1" ? "#64ffd5" : "#ffc042", 0, -1.02, 0).rotation.x = Math.PI / 2;
  }
  if (aura === "u4" || aura === "u2" || aura === "u3") {
    for (let i = 0; i < 10; i++) {
      const petal = aura === "u2";
      const dot = part(root, new THREE.OctahedronGeometry(petal ? 0.09 : 0.045), petal ? "#ffa5d4" : "#ffda68", 0, 0, 0);
      dot.scale.y = petal ? 0.4 : 1.7;
      dot.material.emissive.copy(dot.material.color).multiplyScalar(0.65);
      particles.push(dot);
    }
  }
  return { root, model, mixer, actions, book, cup, particles, appearance };
}

export type CharacterRig = ReturnType<typeof buildCharacterRig>;

export function applyCharacterPose(rig: CharacterRig, pose: CharacterPose, elapsed: number, reduced = false) {
  const { root, mixer, actions, model, book, cup, particles, appearance } = rig;
  const t = reduced ? 0.35 : elapsed;
  const study = pose === "STUDYING";
  const clip = study ? "Sit_Floor_Idle" : pose === "BREAK" ? "Cheer" : "Idle";
  const action = actions.find((a) => a.getClip().name === clip)!;
  if (!action.isRunning()) {
    mixer.stopAllAction();
    action.play();
  }
  mixer.setTime(t * 0.65);
  model.updateWorldMatrix(true, true);
  function follow(group: THREE.Group, bone: string) {
    model.getObjectByName(bone)!.getWorldPosition(group.position);
    root.worldToLocal(group.position);
  }
  book.visible = study || appearance.accessoryCode === "a6";
  if (study) book.position.set(0, -0.36, 0.62);
  else follow(book, "handl");
  book.rotation.set(study ? -0.8 : 0, study ? 0 : -0.4, 0);
  cup.visible = pose === "BREAK" || appearance.accessoryCode === "a4";
  follow(cup, "handr");
  cup.position.z += 0.18;
  particles.forEach((dot, i) => {
    const angle = i * Math.PI / 5 + t * 0.4;
    dot.position.set(Math.cos(angle) * 1.05, -0.55 + (i % 4) * 0.56 + Math.sin(i + t) * 0.1, Math.sin(angle) * 0.92);
    dot.rotation.z = angle;
  });
}

export function applyBoardCharacterPose(
  rig: CharacterRig,
  clipName: "Idle" | "Cheer" | "Sit_Floor_Idle",
  elapsed: number,
  reduced = false,
) {
  const { root, mixer, actions, model, book, cup, particles, appearance } = rig;
  const t = reduced ? 0.35 : elapsed;
  const action = actions.find((a) => a.getClip().name === clipName) ?? actions[0];
  if (action && !action.isRunning()) {
    mixer.stopAllAction();
    action.play();
  }
  mixer.setTime(t * 0.72);
  model.updateWorldMatrix(true, true);
  function follow(group: THREE.Group, bone: string) {
    const target = model.getObjectByName(bone);
    if (!target) return;
    target.getWorldPosition(group.position);
    root.worldToLocal(group.position);
  }
  book.visible = appearance.accessoryCode === "a6";
  if (book.visible) {
    follow(book, "handl");
    book.rotation.set(0, -0.4, 0);
  }
  cup.visible = appearance.accessoryCode === "a4";
  if (cup.visible) {
    follow(cup, "handr");
    cup.position.z += 0.18;
  }
  particles.forEach((dot, i) => {
    const angle = i * Math.PI / 5 + t * 0.4;
    dot.position.set(Math.cos(angle) * 1.05, -0.55 + (i % 4) * 0.56 + Math.sin(i + t) * 0.1, Math.sin(angle) * 0.92);
    dot.rotation.z = angle;
  });
}

export function disposeCharacterRig(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  root.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
    // The loader cache owns the original GLB geometries.
    if (!mesh.material.map) mesh.geometry.dispose();
    materials.add(mesh.material);
  });
  for (const material of materials) {
    (material as THREE.MeshStandardMaterial).map?.dispose();
    material.dispose();
  }
}
