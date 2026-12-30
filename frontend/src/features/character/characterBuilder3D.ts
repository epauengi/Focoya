import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import {
  BODY_TONE_PALETTES,
  getPresetSpec,
  OUTFIT_PALETTES,
  type CharacterAppearance,
  type CharacterMode,
  type CharacterPose,
  type PresetCharacterSpec,
} from "./characterModel";

// Shared cached GLTF loader configured with local MeshoptDecoder + local DRACOLoader (zero CDN dependency).
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("/draco/");

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
loader.setDRACOLoader(dracoLoader);

const gltfCache = new Map<string, Promise<GLTF>>();

function loadGltf(url: string): Promise<GLTF> {
  let cached = gltfCache.get(url);
  if (!cached) {
    cached = loader.loadAsync(url).catch((err) => {
      gltfCache.delete(url);
      throw err;
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

export type LoadedPresetAssets = {
  mode: "PRESET";
  spec: PresetCharacterSpec;
  sceneGltf: GLTF;
};

type CustomBaseTemplate = {
  modelUrl: string;
  targetHeight: number;
  yawOffset: number;
  headFocusRatio: number;
  bustFocusRatio: number;
  baseSkinHex: string;
  defaultHairHex: string;
  hideMeshes: string[];
  hatScaleMul: number;
  hatZOffset: number;
  glassesScale: number;
  glassesZOffset: number;
  glassesYOffset: number;
  poseClips: PresetCharacterSpec["poseClips"];
};

const CUSTOM_BASE_SPECS: Record<"POLYFORK_FEMALE" | "POLYFORK_MALE" | "QUATERNIUS_FEMALE" | "QUATERNIUS_MALE", CustomBaseTemplate> = {
  POLYFORK_FEMALE: {
    modelUrl: "/characters/custom/polyfork_female.glb",
    targetHeight: 1.66,
    yawOffset: 0,
    headFocusRatio: 0.85,
    bustFocusRatio: 0.67,
    baseSkinHex: "#d9ae8c",
    defaultHairHex: "#3b2420",
    hideMeshes: ["attach-back-mesh"],
    hatScaleMul: 0.9,
    hatZOffset: 0,
    glassesScale: 0.43,
    glassesZOffset: 0.146,
    glassesYOffset: 0.074,
    poseClips: {
      IDLE: ["Idle"],
      STUDYING: ["Idle"],
      BREAK: ["Walk", "Idle"],
      RUN: ["Run", "Walk", "Idle"],
      WALK: ["Walk", "Idle"],
      JUMP: ["Run", "Walk", "Idle"],
      CHEER: ["Walk", "Idle"],
    },
  },
  POLYFORK_MALE: {
    modelUrl: "/characters/custom/polyfork_male.glb",
    targetHeight: 1.74,
    yawOffset: 0,
    headFocusRatio: 0.85,
    bustFocusRatio: 0.68,
    baseSkinHex: "#d6b293",
    defaultHairHex: "#27232f",
    hideMeshes: ["attach-lefthand-mesh", "attach-righthand-mesh"],
    hatScaleMul: 0.9,
    hatZOffset: 0,
    glassesScale: 0.43,
    glassesZOffset: 0.146,
    glassesYOffset: 0.074,
    poseClips: {
      IDLE: ["Idle"],
      STUDYING: ["Idle"],
      BREAK: ["Walk", "Idle"],
      RUN: ["Run", "Walk", "Idle"],
      WALK: ["Walk", "Idle"],
      JUMP: ["Run", "Walk", "Idle"],
      CHEER: ["Walk", "Idle"],
    },
  },
  QUATERNIUS_FEMALE: {
    modelUrl: "/characters/custom/quaternius_female.glb",
    targetHeight: 1.66,
    yawOffset: 0,
    headFocusRatio: 0.88,
    bustFocusRatio: 0.7,
    baseSkinHex: "#d8b498",
    defaultHairHex: "#3e2b26",
    hideMeshes: [],
    hatScaleMul: 0.69,
    hatZOffset: 0.016,
    glassesScale: 0.36,
    glassesZOffset: 0.156,
    glassesYOffset: 0.076,
    poseClips: {
      IDLE: ["Female_Idle", "Female_Standing"],
      STUDYING: ["Female_Idle", "Female_Standing"],
      BREAK: ["Female_Walk", "Female_Standing", "Female_Idle"],
      RUN: ["Female_Run", "Female_Walk", "Female_Idle"],
      WALK: ["Female_Walk", "Female_Idle"],
      JUMP: ["Female_RunningJump", "Female_Jump", "Female_Run", "Female_Idle"],
      CHEER: ["Female_Jump", "Female_Clapping", "Female_Idle"],
    },
  },
  QUATERNIUS_MALE: {
    modelUrl: "/characters/custom/quaternius_male.glb",
    targetHeight: 1.75,
    yawOffset: 0,
    headFocusRatio: 0.89,
    bustFocusRatio: 0.71,
    baseSkinHex: "#c89b78",
    defaultHairHex: "#2a2320",
    hideMeshes: [],
    hatScaleMul: 0.69,
    hatZOffset: 0.016,
    glassesScale: 0.36,
    glassesZOffset: 0.156,
    glassesYOffset: 0.076,
    poseClips: {
      IDLE: ["Man_Idle", "Man_Standing"],
      STUDYING: ["Man_Idle", "Man_Standing"],
      BREAK: ["Man_Walk", "Man_Standing", "Man_Idle"],
      RUN: ["Man_Run", "Man_Walk", "Man_Idle"],
      WALK: ["Man_Walk", "Man_Idle"],
      JUMP: ["Man_RunningJump", "Man_Jump", "Man_Run", "Man_Idle"],
      CHEER: ["Man_Jump", "Man_Clapping", "Man_Idle"],
    },
  },
};

function resolveCustomBaseTemplate(appearance: CharacterAppearance): CustomBaseTemplate {
  if (appearance.baseStyle === "QUATERNIUS") {
    return appearance.baseGender === "MALE"
      ? CUSTOM_BASE_SPECS.QUATERNIUS_MALE
      : CUSTOM_BASE_SPECS.QUATERNIUS_FEMALE;
  }
  return appearance.baseGender === "MALE"
    ? CUSTOM_BASE_SPECS.POLYFORK_MALE
    : CUSTOM_BASE_SPECS.POLYFORK_FEMALE;
}

type HeadgearConfig = {
  hairColor: string;
  hatUrl?: string;
  hatScale?: number;
  hatY?: number;
  hatZ?: number;
  hatRotX?: number;
  hatRotY?: number;
  hatColor?: string;
};

function resolveHeadgearConfig(code: string, isMale: boolean, defaultHair: string): HeadgearConfig {
  switch (code) {
    case "h0":
      return { hairColor: defaultHair };
    case "h1":
      return {
        hairColor: defaultHair,
        hatUrl: "/characters/accessories/hat_beanie.glb",
        hatScale: 0.42,
        hatY: 0.005,
        hatZ: -0.01,
        hatColor: "#29417d",
      };
    case "h2":
      return {
        hairColor: isMale ? "#222b3d" : "#44303a",
        hatUrl: "/characters/accessories/headphones.glb",
        hatScale: 0.45,
        hatY: -0.118,
        hatZ: 0.0,
      };
    case "h3":
      return {
        hairColor: defaultHair,
        hatUrl: "/characters/accessories/hat_cap.glb",
        hatScale: 0.44,
        hatY: -0.012,
        hatZ: 0.03,
        hatColor: "#1f2937",
      };
    case "h4":
      return {
        hairColor: isMale ? "#5b3a29" : "#7c4734",
      };
    case "h5":
      return {
        hairColor: defaultHair,
        hatUrl: "/characters/accessories/hat_straw.glb",
        hatScale: 0.64,
        hatY: 0.0,
        hatZ: 0.0,
      };
    case "h6":
      return {
        hairColor: isMale ? "#3a3228" : "#6b4d2a",
        hatUrl: "/characters/accessories/crown.glb",
        hatScale: 0.28,
        hatY: 0.05,
        hatZ: 0.0,
      };
    case "h7":
      return {
        hairColor: "#2e204f",
        hatUrl: "/characters/accessories/wizard_hat.glb",
        hatScale: 0.66,
        hatY: 0.195,
        hatZ: -0.01,
      };
    case "h8":
      return {
        hairColor: isMale ? "#3c4a63" : "#6b3e46",
      };
    case "h9":
      return {
        hairColor: isMale ? "#181d29" : "#c89b6e",
      };
    case "h10":
      return {
        hairColor: "#2846a8",
      };
    case "h11":
      return {
        hairColor: "#ec7da8",
      };
    default:
      return { hairColor: defaultHair };
  }
}

const ACCESSORY_URLS: Record<string, string> = {
  a3: "/characters/accessories/backpack.glb",
  a4: "/characters/accessories/coffee_cup.glb",
  a6: "/characters/accessories/book.glb",
  a7: "/characters/accessories/headphones.glb",
  a8: "/characters/accessories/guitar.glb",
  a9: "/characters/accessories/magic_wand.glb",
};

export type LoadedCustomAssets = {
  mode: "CUSTOM";
  template: CustomBaseTemplate;
  sceneGltf: GLTF;
  hat: GLTF | null;
  hatConfig: HeadgearConfig;
  accessory: GLTF | null;
};

export type LoadedCharacterAssets = LoadedPresetAssets | LoadedCustomAssets;

export async function loadCharacter(appearance: CharacterAppearance): Promise<LoadedCharacterAssets> {
  if (appearance.mode === "PRESET") {
    const spec = getPresetSpec(appearance.activePresetCode);
    const sceneGltf = await loadGltf(spec.modelUrl);
    return { mode: "PRESET", spec, sceneGltf };
  }

  const isMale = appearance.baseGender === "MALE";
  const template = resolveCustomBaseTemplate(appearance);
  const hatConfig = resolveHeadgearConfig(appearance.headgearCode, isMale, template.defaultHairHex);
  const accUrl = ACCESSORY_URLS[appearance.accessoryCode];

  const [sceneGltf, hat, accessory] = await Promise.all([
    loadGltf(template.modelUrl),
    hatConfig.hatUrl ? loadGltf(hatConfig.hatUrl).catch(() => null) : Promise.resolve(null),
    accUrl ? loadGltf(accUrl).catch(() => null) : Promise.resolve(null),
  ]);

  return {
    mode: "CUSTOM",
    template,
    sceneGltf,
    hat,
    hatConfig,
    accessory,
  };
}

function findBoneByNames(root: THREE.Object3D, candidates: string[]): THREE.Object3D | null {
  for (const suffix of candidates) {
    const lower = suffix.toLowerCase();
    let found: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (found) return;
      const name = (obj.name || "").toLowerCase();
      if (
        name === `mixamorig${lower}` ||
        name === `mixamorig:${lower}` ||
        name === lower ||
        name.endsWith(`:${lower}`)
      ) {
        found = obj;
      }
    });
    if (found) return found;
  }
  return null;
}

function rgbDist(a: THREE.Color, b: THREE.Color): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function recolorVertexColors(
  mesh: THREE.Mesh,
  ownedGeometries: THREE.BufferGeometry[],
  mapper: (src: THREE.Color) => THREE.Color | null,
) {
  const attr = mesh.geometry.getAttribute("color");
  if (!attr) return;
  const geom = mesh.geometry.clone();
  ownedGeometries.push(geom);
  const colorAttr = geom.getAttribute("color") as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < colorAttr.count; i++) {
    c.fromBufferAttribute(colorAttr, i);
    const next = mapper(c);
    if (next) {
      colorAttr.setXYZ(i, next.r, next.g, next.b);
    }
  }
  colorAttr.needsUpdate = true;
  mesh.geometry = geom;
}

function tintPreservingShade(
  src: THREE.Color,
  baseLum: number,
  target: THREE.Color,
  minRatio = 0.78,
  maxRatio = 1.15,
): THREE.Color {
  const srcLum = 0.2126 * src.r + 0.7152 * src.g + 0.0722 * src.b;
  const ratio = baseLum > 0.005 ? THREE.MathUtils.clamp(srcLum / baseLum, minRatio, maxRatio) : 1;
  return new THREE.Color(
    THREE.MathUtils.clamp(target.r * ratio, 0, 1),
    THREE.MathUtils.clamp(target.g * ratio, 0, 1),
    THREE.MathUtils.clamp(target.b * ratio, 0, 1),
  );
}

function computeAvgLuminance(
  mesh: THREE.Mesh,
  predicate: (c: THREE.Color) => boolean,
): number {
  const attr = mesh.geometry.getAttribute("color");
  if (!attr) return 0.5;
  const c = new THREE.Color();
  let sum = 0;
  let count = 0;
  for (let i = 0; i < attr.count; i++) {
    c.fromBufferAttribute(attr, i);
    if (predicate(c)) {
      sum += 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      count += 1;
    }
  }
  return count > 0 ? sum / count : 0.5;
}

function recolorPolyforkMesh(
  mesh: THREE.Mesh,
  name: string,
  baseSkinColor: THREE.Color,
  toneSkin: THREE.Color,
  hairColor: THREE.Color,
  outfitMain: THREE.Color,
  outfitSecondary: THREE.Color,
  outfitPants: THREE.Color,
  outfitShoe: THREE.Color,
  ownedGeometries: THREE.BufferGeometry[],
) {
  const lower = name.toLowerCase();
  if (lower === "body") {
    const baseLum = 0.2126 * baseSkinColor.r + 0.7152 * baseSkinColor.g + 0.0722 * baseSkinColor.b;
    recolorVertexColors(mesh, ownedGeometries, (src) => {
      // Preserve dark eyes/eyebrows, reddish mouth, and bright off-white sclera pixels.
      if (rgbDist(src, baseSkinColor) < 0.19) {
        return tintPreservingShade(src, baseLum, toneSkin, 0.72, 1.18);
      }
      return null;
    });
    return;
  }

  if (lower.includes("hair")) {
    recolorVertexColors(mesh, ownedGeometries, () => hairColor);
    return;
  }

  if (lower.includes("coat") || lower.includes("top")) {
    const isSecondary = (src: THREE.Color) => {
      const lum = 0.2126 * src.r + 0.7152 * src.g + 0.0722 * src.b;
      const sat = Math.max(src.r, src.g, src.b) - Math.min(src.r, src.g, src.b);
      return (lum > 0.58 && sat < 0.12) || (src.r > 0.45 && src.g > 0.28 && src.b < 0.12);
    };
    const avgLum = computeAvgLuminance(mesh, (src) => !isSecondary(src));
    recolorVertexColors(mesh, ownedGeometries, (src) => {
      if (isSecondary(src)) return outfitSecondary;
      return tintPreservingShade(src, avgLum, outfitMain);
    });
    return;
  }

  if (lower.includes("neck")) {
    recolorVertexColors(mesh, ownedGeometries, () => outfitSecondary);
    return;
  }

  if (lower.includes("bottom")) {
    const avgLum = computeAvgLuminance(mesh, () => true);
    recolorVertexColors(mesh, ownedGeometries, (src) => {
      return tintPreservingShade(src, avgLum, outfitPants);
    });
    return;
  }

  if (lower.includes("feet")) {
    const isSock = (src: THREE.Color) => {
      const lum = 0.2126 * src.r + 0.7152 * src.g + 0.0722 * src.b;
      const sat = Math.max(src.r, src.g, src.b) - Math.min(src.r, src.g, src.b);
      return lum > 0.55 && sat < 0.14;
    };
    const avgLum = computeAvgLuminance(mesh, (src) => !isSock(src));
    recolorVertexColors(mesh, ownedGeometries, (src) => {
      if (isSock(src)) return null;
      return tintPreservingShade(src, avgLum, outfitShoe);
    });
  }
}

function cloneAndNormalizeProp(source: THREE.Object3D, targetMaxSize: number, tintColor?: string): THREE.Group {
  const holder = new THREE.Group();
  const obj = clone(source);
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      if (m.material) {
        const clonedMat = (m.material as THREE.MeshStandardMaterial).clone();
        if (tintColor && "color" in clonedMat && clonedMat.color) {
          clonedMat.color.set(tintColor);
        }
        m.material = clonedMat;
      }
    }
  });
  holder.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const s = targetMaxSize / maxDim;
  obj.scale.multiplyScalar(s);
  obj.position.set(-center.x * s, -center.y * s, -center.z * s);
  return holder;
}

function attachPropAtWorldPos(root: THREE.Group, bone: THREE.Object3D, prop: THREE.Object3D, worldPos: THREE.Vector3) {
  // Position prop in normalized root world space first, then attach so Three.js computes exact inverse bone matrix.
  prop.position.copy(worldPos);
  root.add(prop);
  root.updateMatrixWorld(true);
  bone.attach(prop);
}

function createGlassesProp(): THREE.Group {
  const g = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: "#f6c453", metalness: 0.72, roughness: 0.22 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: "#e0f2fe",
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.1,
  });
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 10, 24), rimMat);
    rim.position.set(side * 0.115, 0, 0);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.082, 24), lensMat);
    lens.position.set(side * 0.115, 0, 0);
    lensMat.depthWrite = false;
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.32), rimMat);
    temple.position.set(side * 0.224, 0, -0.155);
    temple.rotation.y = -side * 0.14;
    g.add(rim, lens, temple);
  }
  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 8), rimMat);
  bridge.rotation.z = Math.PI / 2;
  g.add(bridge);
  return g;
}

function createScarfProp(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#d93644", roughness: 0.88, metalness: 0.0 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.058, 14, 32), mat);
  ring.rotation.x = Math.PI / 2;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.04), mat);
  tail.position.set(0.095, -0.15, 0.2);
  tail.rotation.z = -0.14;
  tail.rotation.x = -0.15;
  g.add(ring, tail);
  return g;
}

function createCrystalWingsProp(): THREE.Group {
  const g = new THREE.Group();
  const wingMat = new THREE.MeshStandardMaterial({
    color: "#c7ebff",
    emissive: "#60a5fa",
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const feather = new THREE.Mesh(new THREE.OctahedronGeometry(0.38 - i * 0.06, 0), wingMat);
      feather.scale.set(1.25, 0.24, 0.1);
      feather.position.set(side * (0.4 - i * 0.055), 0.18 - i * 0.13, -0.06);
      feather.rotation.z = side * (0.58 - i * 0.24);
      g.add(feather);
    }
  }
  return g;
}

function createAura(root: THREE.Group, auraCode: string): { particles: THREE.Mesh[]; ring: THREE.Mesh | null } {
  const particles: THREE.Mesh[] = [];
  let ring: THREE.Mesh | null = null;
  if (auraCode === "u0") return { particles, ring };

  if (auraCode === "u1" || auraCode === "u4") {
    const color = auraCode === "u1" ? "#5eead4" : "#fbbf24";
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.61, 48),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    root.add(ring);
  }

  if (auraCode === "u2" || auraCode === "u3" || auraCode === "u4") {
    const petal = auraCode === "u2";
    const color = petal ? "#f9a8d4" : auraCode === "u3" ? "#fde047" : "#fbbf24";
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: petal ? 0.45 : 0.9,
      roughness: 0.35,
    });
    const geom = petal ? new THREE.OctahedronGeometry(0.048, 0) : new THREE.SphereGeometry(0.024, 10, 10);
    for (let i = 0; i < 12; i++) {
      const dot = new THREE.Mesh(geom, mat);
      if (petal) dot.scale.set(1.2, 0.35, 0.8);
      root.add(dot);
      particles.push(dot);
    }
  }

  return { particles, ring };
}

function normalizeModelToGround(model: THREE.Object3D, targetHeight: number, yawOffset: number) {
  model.rotation.y = yawOffset;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const height = Math.max(size.y, 0.01);
  const scale = targetHeight / height;
  model.scale.multiplyScalar(scale);
  model.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;
}

export type BoardCharacterClip =
  | "Idle"
  | "Run"
  | "Walk"
  | "Jump"
  | "Cheer"
  | "Break"
  | "Sit_Floor_Idle";

type PoseKey = keyof PresetCharacterSpec["poseClips"];

export type CharacterRig = {
  mode: CharacterMode;
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  clips: Map<string, THREE.AnimationAction>;
  activeAction: THREE.AnimationAction | null;
  activePoseKey: PoseKey | null;
  lastElapsed: number | null;
  particles: THREE.Mesh[];
  auraRing: THREE.Mesh | null;
  appearance: CharacterAppearance;
  boundsHeight: number;
  headFocusY: number;
  bustFocusY: number;
  isProceduralOnly: boolean;
  hasDedicatedStudyClip: boolean;
  hasDedicatedBreakClip: boolean;
  hasDedicatedRunClip: boolean;
  hasDedicatedJumpClip: boolean;
  hasDedicatedCheerClip: boolean;
  poseClips: PresetCharacterSpec["poseClips"] | null;
  headBone: THREE.Object3D | null;
  spineBone: THREE.Object3D | null;
  restRotations: Map<THREE.Object3D, THREE.Euler>;
  baseModelY: number;
  baseModelYaw: number;
  ownedMaterials: THREE.Material[];
  ownedGeometries: THREE.BufferGeometry[];
  disposeSkeletons: THREE.Skeleton[];
};

function computeRigPoseCapabilities(
  clips: Map<string, THREE.AnimationAction>,
  poseClips: PresetCharacterSpec["poseClips"],
) {
  const find = (key: PoseKey) => {
    for (const name of poseClips[key]) {
      const hit = clips.get(name.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };
  const idle = find("IDLE");
  const study = find("STUDYING");
  const brk = find("BREAK");
  const run = find("RUN");
  const jump = find("JUMP");
  const cheer = find("CHEER");
  return {
    hasDedicatedStudyClip: Boolean(study && study !== idle),
    hasDedicatedBreakClip: Boolean(brk && brk !== idle),
    hasDedicatedRunClip: Boolean(run && run !== idle),
    hasDedicatedJumpClip: Boolean(jump && jump !== idle),
    hasDedicatedCheerClip: Boolean(cheer && cheer !== idle),
  };
}

function captureBoneRest(model: THREE.Object3D) {
  const headBone = findBoneByNames(model, ["Head"]);
  const spineBone = findBoneByNames(model, ["Spine2", "UpperChest", "Torso", "Chest", "Spine1", "Spine"]);
  const restRotations = new Map<THREE.Object3D, THREE.Euler>();
  if (headBone) restRotations.set(headBone, headBone.rotation.clone());
  if (spineBone) restRotations.set(spineBone, spineBone.rotation.clone());
  return { headBone, spineBone, restRotations };
}

function applyPresetRestPoseFixes(model: THREE.Object3D, code: string) {
  if (code === "skin_pikachu") {
    // pikachu.glb bakes +90deg X on GLTF_created_0 and only applies -90deg X on Pikachu_46 inside Impactrueno.
    const rootBone = model.getObjectByName("Pikachu_46");
    if (rootBone) {
      rootBone.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
      model.updateMatrixWorld(true);
      model.traverse((node) => {
        if ((node as THREE.SkinnedMesh).isSkinnedMesh) {
          const skinned = node as THREE.SkinnedMesh;
          skinned.skeleton.update();
          skinned.computeBoundingBox();
        }
      });
    }
  }
}

function buildPresetRig(appearance: CharacterAppearance, assets: LoadedPresetAssets): CharacterRig {
  const { spec, sceneGltf } = assets;
  const root = new THREE.Group();
  const model = clone(sceneGltf.scene);
  const ownedMaterials: THREE.Material[] = [];

  model.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const mesh = node as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = mats.map((m) => {
          const copy = m.clone();
          if (copy instanceof THREE.MeshStandardMaterial) {
            copy.envMapIntensity = Math.min(copy.envMapIntensity ?? 1, 0.9);
            // Strip redundant full-albedo self-emissive baked into chiikawa_usagi.glb so fur never blows out under scene lights
            if (
              spec.code === "skin_chiikawa" ||
              (copy.emissiveMap && copy.map && copy.emissiveMap === copy.map)
            ) {
              copy.emissiveMap = null;
              copy.emissive.setHex(0x000000);
              copy.emissiveIntensity = 0;
              copy.roughness = Math.max(copy.roughness, 0.78);
              copy.envMapIntensity = Math.min(copy.envMapIntensity ?? 1, 0.35);
              copy.needsUpdate = true;
            }
            if (spec.tintOverrides && copy.name && spec.tintOverrides[copy.name]) {
              copy.color.set(spec.tintOverrides[copy.name]);
            }
          }
          ownedMaterials.push(copy);
          return copy;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      }
    }
  });

  applyPresetRestPoseFixes(model, spec.code);
  normalizeModelToGround(model, spec.targetHeight, spec.yawOffset);
  root.add(model);

  const mixer = sceneGltf.animations.length > 0 ? new THREE.AnimationMixer(model) : null;
  const clips = new Map<string, THREE.AnimationAction>();
  if (mixer) {
    for (const clip of sceneGltf.animations) {
      clips.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }
  }
  const caps = computeRigPoseCapabilities(clips, spec.poseClips);
  const { headBone, spineBone, restRotations } = captureBoneRest(model);

  return {
    mode: "PRESET",
    root,
    model,
    mixer,
    clips,
    activeAction: null,
    activePoseKey: null,
    lastElapsed: null,
    particles: [],
    auraRing: null,
    appearance,
    boundsHeight: spec.targetHeight,
    headFocusY: spec.targetHeight * spec.headFocusRatio,
    bustFocusY: spec.targetHeight * spec.bustFocusRatio,
    isProceduralOnly: sceneGltf.animations.length === 0,
    ...caps,
    poseClips: spec.poseClips,
    headBone,
    spineBone,
    restRotations,
    baseModelY: model.position.y,
    baseModelYaw: model.rotation.y,
    ownedMaterials,
    ownedGeometries: [],
    disposeSkeletons: [],
  };
}

function buildCustomRig(appearance: CharacterAppearance, assets: LoadedCustomAssets): CharacterRig {
  const { template, sceneGltf, hatConfig } = assets;
  const isPolyfork = appearance.baseStyle === "POLYFORK";
  const tone = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const disposeSkeletons: THREE.Skeleton[] = [];

  const baseSkinColor = new THREE.Color(template.baseSkinHex);
  const toneSkinColor = new THREE.Color(tone.skin);
  const hairColor = new THREE.Color(hatConfig.hairColor);
  const outfitMain = new THREE.Color(outfit.main);
  const outfitSecondary = new THREE.Color(outfit.secondary);
  const outfitPants = new THREE.Color(outfit.pants);
  const outfitShoe = new THREE.Color(outfit.shoe);

  const root = new THREE.Group();
  const model = clone(sceneGltf.scene);
  const hideSet = new Set(template.hideMeshes.map((n) => n.toLowerCase()));

  model.traverse((node) => {
    if (!(node as THREE.Mesh).isMesh) return;
    const mesh = node as THREE.Mesh;
    const lowerName = (mesh.name || "").toLowerCase();
    if (hideSet.has(lowerName)) {
      mesh.visible = false;
      return;
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    if (isPolyfork) {
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = mats.map((m) => {
          const copy = m.clone();
          if (copy instanceof THREE.MeshStandardMaterial) {
            copy.roughness = 0.82;
            copy.metalness = 0.02;
            copy.envMapIntensity = 0.42;
          }
          ownedMaterials.push(copy);
          return copy;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      }
      recolorPolyforkMesh(
        mesh,
        lowerName,
        baseSkinColor,
        toneSkinColor,
        hairColor,
        outfitMain,
        outfitSecondary,
        outfitPants,
        outfitShoe,
        ownedGeometries,
      );
      return;
    }

    // Quaternius: clean per-part material slots
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const cloned = mats.map((m) => {
        const copy = m.clone();
        if (copy instanceof THREE.MeshStandardMaterial) {
          const matName = (copy.name || "").toLowerCase();
          copy.envMapIntensity = 0.42;
          if (matName.includes("skin")) {
            copy.color.copy(toneSkinColor);
            copy.roughness = 0.76;
            copy.metalness = 0.02;
          } else if (matName.includes("hair")) {
            copy.color.copy(hairColor);
            copy.roughness = 0.64;
            copy.metalness = 0.04;
          } else if (matName.includes("eyebrow")) {
            copy.color.copy(hairColor);
          } else if (matName.includes("lightjacket")) {
            copy.color.copy(outfitSecondary);
            copy.roughness = 0.74;
          } else if (matName.includes("shirt") || matName.includes("jacket")) {
            copy.color.copy(outfitMain);
            copy.roughness = 0.76;
          } else if (matName.includes("pants") || matName.includes("dress")) {
            copy.color.copy(outfitPants);
            copy.roughness = 0.8;
          } else if (matName.includes("shoe")) {
            copy.color.copy(outfitShoe);
            copy.roughness = 0.6;
          } else if (matName.includes("sock")) {
            copy.color.set("#edf2f7");
            copy.roughness = 0.82;
          }
        }
        ownedMaterials.push(copy);
        return copy;
      });
      mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
    }
  });

  // Normalize first so bone world positions & head bounds are accurate.
  const targetHeight = template.targetHeight;
  normalizeModelToGround(model, targetHeight, template.yawOffset);
  root.add(model);
  root.updateMatrixWorld(true);

  const headBone = findBoneByNames(model, ["Head"]);
  const neckBone = findBoneByNames(model, ["Neck"]);
  const spineBone = findBoneByNames(model, ["Spine2", "UpperChest", "Torso", "Chest", "Spine1", "Spine"]);
  const rightHandBone = findBoneByNames(model, ["RightHand", "MiddleHandR", "PalmR", "Palm.R", "Hand.R", "Wrist.R", "LowerArm.R"]);

  const headPos = new THREE.Vector3(0, targetHeight * 0.82, 0);
  const neckPos = new THREE.Vector3(0, targetHeight * 0.72, 0);
  const spinePos = new THREE.Vector3(0, targetHeight * 0.56, 0);
  const handPos = new THREE.Vector3(-0.32, targetHeight * 0.45, 0.08);
  if (headBone) headBone.getWorldPosition(headPos);
  if (neckBone) neckBone.getWorldPosition(neckPos);
  if (spineBone) spineBone.getWorldPosition(spinePos);
  if (rightHandBone) rightHandBone.getWorldPosition(handPos);

  // Eye centres measured relative to Head in the normalized bind pose.
  const eyeLineY = headPos.y + template.glassesYOffset;
  const faceFrontZ = template.glassesZOffset;
  const headTopY = targetHeight;

  // Hats & headphones
  if (assets.hat && headBone) {
    const hatScale = (hatConfig.hatScale ?? 0.48) * template.hatScaleMul;
    const hatProp = cloneAndNormalizeProp(assets.hat.scene, hatScale, hatConfig.hatColor);
    if (hatConfig.hatRotX) hatProp.rotation.x = hatConfig.hatRotX;
    if (hatConfig.hatRotY) hatProp.rotation.y = hatConfig.hatRotY;
    attachPropAtWorldPos(
      root,
      headBone,
      hatProp,
      new THREE.Vector3(
        headPos.x,
        headTopY + (hatConfig.hatY ?? 0) * template.hatScaleMul,
        headPos.z + (hatConfig.hatZ ?? 0) + template.hatZOffset,
      ),
    );
  }

  // Accessories anchored cleanly via bone.attach from normalized world coordinates
  if (appearance.accessoryCode === "a1" && headBone) {
    const glasses = createGlassesProp();
    glasses.scale.setScalar(template.glassesScale);
    attachPropAtWorldPos(root, headBone, glasses, new THREE.Vector3(headPos.x, eyeLineY, headPos.z + faceFrontZ));
  } else if (appearance.accessoryCode === "a2" && neckBone) {
    const scarf = createScarfProp();
    scarf.scale.set(isPolyfork ? 0.61 : 0.49, 0.57, isPolyfork ? 0.69 : 0.58);
    attachPropAtWorldPos(root, neckBone, scarf, new THREE.Vector3(neckPos.x, neckPos.y - 0.015, neckPos.z + 0.015));
  } else if (appearance.accessoryCode === "a5" && spineBone) {
    const wings = createCrystalWingsProp();
    wings.scale.setScalar(0.82);
    attachPropAtWorldPos(root, spineBone, wings, new THREE.Vector3(spinePos.x, spinePos.y + 0.14, spinePos.z - 0.14));
  } else if (assets.accessory) {
    if (appearance.accessoryCode === "a3" && spineBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.38);
      prop.rotation.y = Math.PI;
      attachPropAtWorldPos(root, spineBone, prop, new THREE.Vector3(spinePos.x, spinePos.y + 0.06, spinePos.z - 0.18));
    } else if (appearance.accessoryCode === "a4" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.16);
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x, handPos.y - 0.02, handPos.z + 0.06));
    } else if (appearance.accessoryCode === "a6" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.24);
      prop.rotation.x = -0.35;
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x, handPos.y - 0.01, handPos.z + 0.07));
    } else if (appearance.accessoryCode === "a7" && neckBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.28);
      prop.rotation.x = Math.PI * 0.42;
      attachPropAtWorldPos(root, neckBone, prop, new THREE.Vector3(neckPos.x, neckPos.y + 0.02, neckPos.z + 0.03));
    } else if (appearance.accessoryCode === "a8" && spineBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.78);
      prop.rotation.z = 0.52;
      prop.rotation.y = Math.PI;
      attachPropAtWorldPos(root, spineBone, prop, new THREE.Vector3(spinePos.x + 0.03, spinePos.y + 0.08, spinePos.z - 0.16));
    } else if (appearance.accessoryCode === "a9" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.42);
      prop.rotation.x = 0.25;
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x, handPos.y + 0.08, handPos.z + 0.06));
    }
  }

  const mixer = sceneGltf.animations.length > 0 ? new THREE.AnimationMixer(model) : null;
  const clips = new Map<string, THREE.AnimationAction>();
  if (mixer) {
    for (const clip of sceneGltf.animations) {
      clips.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }
  }

  const { particles, ring } = createAura(root, appearance.auraCode);
  const caps = computeRigPoseCapabilities(clips, template.poseClips);
  const customRest = captureBoneRest(model);

  return {
    mode: "CUSTOM",
    root,
    model,
    mixer,
    clips,
    activeAction: null,
    activePoseKey: null,
    lastElapsed: null,
    particles,
    auraRing: ring,
    appearance,
    boundsHeight: targetHeight,
    headFocusY: targetHeight * template.headFocusRatio,
    bustFocusY: targetHeight * template.bustFocusRatio,
    isProceduralOnly: sceneGltf.animations.length === 0,
    ...caps,
    poseClips: template.poseClips,
    headBone: customRest.headBone,
    spineBone: customRest.spineBone,
    restRotations: customRest.restRotations,
    baseModelY: model.position.y,
    baseModelYaw: model.rotation.y,
    ownedMaterials,
    ownedGeometries,
    disposeSkeletons,
  };
}

export function buildCharacterRig(appearance: CharacterAppearance, assets: LoadedCharacterAssets): CharacterRig {
  if (assets.mode === "PRESET") {
    return buildPresetRig(appearance, assets);
  }
  return buildCustomRig(appearance, assets);
}

function selectPoseAction(rig: CharacterRig, poseKey: PoseKey): THREE.AnimationAction | null {
  if (!rig.mixer || rig.clips.size === 0 || !rig.poseClips) return null;
  const preferred = rig.poseClips[poseKey];
  for (const name of preferred) {
    const found = rig.clips.get(name.toLowerCase());
    if (found) return found;
  }
  return null;
}

function updateAuraParticles(rig: CharacterRig, t: number) {
  if (rig.particles.length > 0) {
    rig.particles.forEach((dot, i) => {
      const angle = (i * Math.PI * 2) / rig.particles.length + t * 0.45;
      const radius = 0.62 + Math.sin(i * 1.7 + t) * 0.06;
      const yBase = 0.25 + ((i * 0.21 + t * 0.16) % (rig.boundsHeight * 0.92));
      dot.position.set(Math.cos(angle) * radius, yBase, Math.sin(angle) * radius);
      dot.rotation.set(t * 0.8 + i, angle, t * 0.4);
    });
  }
  if (rig.auraRing) {
    const pulse = 1 + Math.sin(t * 1.8) * 0.035;
    rig.auraRing.scale.set(pulse, pulse, 1);
  }
}

function advanceMixerSmoothly(
  rig: CharacterRig,
  poseKey: PoseKey,
  speed: number,
  elapsed: number,
  reduced: boolean,
) {
  const action = selectPoseAction(rig, poseKey);
  if (!rig.mixer || !action) {
    // No clip for this pose (e.g., Pikachu STUDYING or static models) — fade out active clip cleanly.
    if (rig.activeAction && !reduced) {
      rig.activeAction.fadeOut(0.2);
      rig.activeAction = null;
    }
    rig.lastElapsed = elapsed;
    rig.activePoseKey = poseKey;
    return;
  }

  if (reduced) {
    if (rig.activeAction !== action) {
      rig.mixer.stopAllAction();
      action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
      rig.activeAction = action;
    }
    const freezeTime = poseKey === "STUDYING" ? 0.45 : poseKey === "BREAK" || poseKey === "CHEER" ? 0.65 : poseKey === "RUN" ? 0.22 : 0.28;
    rig.mixer.setTime(freezeTime);
    rig.lastElapsed = elapsed;
    rig.activePoseKey = poseKey;
    return;
  }

  const dt =
    rig.lastElapsed === null || elapsed < rig.lastElapsed
      ? 0.016
      : THREE.MathUtils.clamp(elapsed - rig.lastElapsed, 0, 0.08);
  rig.lastElapsed = elapsed;

  if (rig.activeAction !== action) {
    const prev = rig.activeAction;
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(speed).play();
    if (prev) {
      prev.crossFadeTo(action, 0.22, false);
    } else {
      action.fadeIn(0.18);
    }
    rig.activeAction = action;
  } else {
    action.setEffectiveTimeScale(speed);
  }
  rig.activePoseKey = poseKey;
  rig.mixer.update(dt);
}

function restoreBone(rig: CharacterRig, bone: THREE.Object3D | null) {
  if (!bone) return;
  const rest = rig.restRotations.get(bone);
  if (rest) bone.rotation.copy(rest);
}

function applyProceduralOverlay(
  rig: CharacterRig,
  poseKey: PoseKey,
  t: number,
  reduced: boolean,
) {
  const { model, baseModelY } = rig;
  model.position.y = baseModelY;
  model.rotation.x = 0;
  model.rotation.z = 0;
  restoreBone(rig, rig.headBone);
  restoreBone(rig, rig.spineBone);

  if (poseKey === "STUDYING") {
    if (!rig.hasDedicatedStudyClip) {
      const nod = reduced ? 0.14 : 0.14 + Math.sin(t * 2.4) * 0.045;
      const lean = 0.08;
      if (rig.spineBone && rig.headBone) {
        rig.spineBone.rotation.x += lean;
        rig.headBone.rotation.x += nod;
      } else {
        model.rotation.x = lean;
      }
      if (!reduced) {
        model.position.y = baseModelY + Math.sin(t * 2.2) * 0.012;
      }
    }
    return;
  }

  if (poseKey === "BREAK") {
    if (!reduced) {
      const intensity = rig.hasDedicatedBreakClip ? 0.4 : 1.0;
      model.position.y = baseModelY + Math.abs(Math.sin(t * 3.8)) * 0.055 * intensity;
      model.rotation.z = Math.sin(t * 2.4) * 0.065 * intensity;
      if (rig.headBone && !rig.hasDedicatedBreakClip) {
        rig.headBone.rotation.z += Math.sin(t * 2.4) * 0.08;
        rig.headBone.rotation.x += Math.sin(t * 3.8) * 0.05;
      }
    } else if (!rig.hasDedicatedBreakClip) {
      model.rotation.z = 0.08;
      model.position.y = baseModelY + 0.035;
    }
    return;
  }

  if (poseKey === "RUN" || poseKey === "WALK") {
    if (!reduced) {
      const isRun = poseKey === "RUN";
      const freq = isRun ? 10.5 : 6.2;
      const hasClip = isRun ? rig.hasDedicatedRunClip : rig.hasDedicatedBreakClip;
      model.rotation.x = isRun ? 0.13 : 0.05;
      if (!hasClip) {
        model.position.y = baseModelY + Math.abs(Math.sin(t * freq)) * (isRun ? 0.08 : 0.045);
        model.rotation.z = Math.sin(t * (freq * 0.5)) * (isRun ? 0.075 : 0.045);
      }
    }
    return;
  }

  if (poseKey === "JUMP") {
    if (!reduced) {
      model.rotation.x = -0.06;
      if (!rig.hasDedicatedJumpClip) {
        model.rotation.z = Math.sin(t * 6.5) * 0.06;
      }
    }
    return;
  }

  if (poseKey === "CHEER") {
    if (!reduced) {
      const amp = rig.hasDedicatedCheerClip ? 0.045 : 0.1;
      model.position.y = baseModelY + Math.abs(Math.sin(t * 4.8)) * amp;
      model.rotation.z = Math.sin(t * 3.2) * (rig.hasDedicatedCheerClip ? 0.035 : 0.08);
    } else if (!rig.hasDedicatedCheerClip) {
      model.position.y = baseModelY + 0.05;
      model.rotation.z = 0.06;
    }
    return;
  }

  // IDLE: subtle calm breathing motion
  if (!reduced) {
    model.position.y = baseModelY + Math.sin(t * 2.1) * (rig.isProceduralOnly ? 0.025 : 0.01);
    if (rig.isProceduralOnly) {
      model.rotation.z = Math.sin(t * 1.4) * 0.022;
    }
  }
}

export function applyCharacterPose(rig: CharacterRig, pose: CharacterPose, elapsed: number, reduced = false) {
  const t = reduced ? 0.35 : elapsed;
  const speed = pose === "STUDYING" ? 0.8 : pose === "BREAK" ? 1.0 : 0.92;
  advanceMixerSmoothly(rig, pose, speed, t, reduced);
  applyProceduralOverlay(rig, pose, t, reduced);
  updateAuraParticles(rig, t);
}

export function applyBoardCharacterPose(
  rig: CharacterRig,
  clipName: BoardCharacterClip,
  elapsed: number,
  reduced = false,
) {
  const poseKey: PoseKey =
    clipName === "Run"
      ? "RUN"
      : clipName === "Walk"
        ? "WALK"
        : clipName === "Jump"
          ? "JUMP"
          : clipName === "Cheer"
            ? "CHEER"
            : clipName === "Break"
              ? "BREAK"
              : clipName === "Sit_Floor_Idle"
                ? "STUDYING"
                : "IDLE";
  const t = reduced ? 0.35 : elapsed;
  const speed =
    poseKey === "RUN" ? 1.25 : poseKey === "JUMP" ? 1.1 : poseKey === "CHEER" ? 1.05 : poseKey === "WALK" ? 1.0 : 0.85;
  advanceMixerSmoothly(rig, poseKey, speed, t, reduced);
  applyProceduralOverlay(rig, poseKey, t, reduced);
  updateAuraParticles(rig, t);
}

export function disposeCharacterRig(target: THREE.Object3D | CharacterRig) {
  if ("ownedMaterials" in target) {
    target.mixer?.stopAllAction();
    for (const sk of target.disposeSkeletons) {
      sk.dispose();
    }
    for (const g of target.ownedGeometries) {
      g.dispose();
    }
    for (const m of target.ownedMaterials) {
      m.dispose();
    }
    return;
  }

  const materials = new Set<THREE.Material>();
  target.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => materials.add(m));
    }
  });
  for (const m of materials) {
    m.dispose();
  }
}
