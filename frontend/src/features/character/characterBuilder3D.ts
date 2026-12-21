import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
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

// Shared cached GLTF loader configured with local MeshoptDecoder (zero CDN dependency).
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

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

type CustomOutfitMeshConfig = {
  topUrl: string;
  bottomUrl: string;
  shoesUrl: string;
};

const CUSTOM_OUTFIT_MESHES: Record<string, CustomOutfitMeshConfig> = {
  o0: { topUrl: "/characters/custom/Top_01.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o1: { topUrl: "/characters/custom/Top_02.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o2: { topUrl: "/characters/custom/Top_01.glb", bottomUrl: "/characters/custom/Bottom_02.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o3: { topUrl: "/characters/custom/Top_03.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o4: { topUrl: "/characters/custom/Top_02.glb", bottomUrl: "/characters/custom/Bottom_02.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o5: { topUrl: "/characters/custom/Top_01.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o6: { topUrl: "/characters/custom/Top_02.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o7: { topUrl: "/characters/custom/Top_03.glb", bottomUrl: "/characters/custom/Bottom_02.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o8: { topUrl: "/characters/custom/Top_01.glb", bottomUrl: "/characters/custom/Bottom_02.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
  o9: { topUrl: "/characters/custom/Top_02.glb", bottomUrl: "/characters/custom/Bottom_01.glb", shoesUrl: "/characters/custom/Shoes_02.glb" },
};

type HeadgearConfig = {
  hairUrl: string;
  hairColor: string;
  hatUrl?: string;
  hatScale?: number;
  hatY?: number;
  hatZ?: number;
  hatRotX?: number;
  hatRotY?: number;
  hatColor?: string;
};

function resolveHeadgearConfig(code: string, isMale: boolean): HeadgearConfig {
  const defaultHair = isMale ? "/characters/custom/Hair_05.glb" : "/characters/custom/Hair_06.glb";
  const defaultColor = isMale ? "#27232f" : "#3b2a2f";
  switch (code) {
    case "h0":
      return { hairUrl: defaultHair, hairColor: defaultColor };
    case "h1":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_01.glb" : "/characters/custom/Hair_07.glb",
        hairColor: defaultColor,
        hatUrl: "/characters/accessories/hat_beanie.glb",
        hatScale: 0.56,
        hatY: -0.08,
        hatZ: -0.01,
        hatColor: "#29417d",
      };
    case "h2":
      return {
        hairUrl: defaultHair,
        hairColor: isMale ? "#222b3d" : "#44303a",
        hatUrl: "/characters/accessories/headphones.glb",
        hatScale: 0.8,
        hatY: -0.22,
        hatZ: 0.0,
      };
    case "h3":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_01.glb" : "/characters/custom/Hair_07.glb",
        hairColor: defaultColor,
        hatUrl: "/characters/accessories/hat_cap.glb",
        hatScale: 0.58,
        hatY: -0.07,
        hatZ: 0.04,
        hatColor: "#1f2937",
      };
    case "h4":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_05.glb" : "/characters/custom/Hair_09.glb",
        hairColor: isMale ? "#352822" : "#5a3428",
      };
    case "h5":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_01.glb" : "/characters/custom/Hair_07.glb",
        hairColor: defaultColor,
        hatUrl: "/characters/accessories/hat_straw.glb",
        hatScale: 0.86,
        hatY: -0.02,
        hatZ: 0.0,
      };
    case "h6":
      return {
        hairUrl: defaultHair,
        hairColor: isMale ? "#3a3228" : "#6b4d2a",
        hatUrl: "/characters/accessories/crown.glb",
        hatScale: 0.36,
        hatY: 0.04,
        hatZ: 0.02,
      };
    case "h7":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_03.glb" : "/characters/custom/Hair_08.glb",
        hairColor: "#2e204f",
        hatUrl: "/characters/accessories/wizard_hat.glb",
        hatScale: 0.9,
        hatY: 0.17,
        hatZ: -0.02,
      };
    case "h8":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_08.glb" : "/characters/custom/Hair_06.glb",
        hairColor: isMale ? "#293245" : "#40262b",
      };
    case "h9":
      return {
        hairUrl: "/characters/custom/Hair_02.glb",
        hairColor: isMale ? "#1e2433" : "#4a2c2a",
      };
    case "h10":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_05.glb" : "/characters/custom/Hair_08.glb",
        hairColor: "#2846a8",
      };
    case "h11":
      return {
        hairUrl: isMale ? "/characters/custom/Hair_05.glb" : "/characters/custom/Hair_09.glb",
        hairColor: "#ec7da8",
      };
    default:
      return { hairUrl: defaultHair, hairColor: defaultColor };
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
  armature: GLTF;
  poses: GLTF;
  body: GLTF;
  head: GLTF;
  eyes: GLTF;
  eyebrow: GLTF;
  nose: GLTF;
  hair: GLTF;
  top: GLTF;
  bottom: GLTF;
  shoes: GLTF;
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
  const outfitCfg = CUSTOM_OUTFIT_MESHES[appearance.outfitCode] ?? CUSTOM_OUTFIT_MESHES.o0;
  const hatConfig = resolveHeadgearConfig(appearance.headgearCode, isMale);
  const accUrl = ACCESSORY_URLS[appearance.accessoryCode];

  const [
    armature,
    poses,
    body,
    head,
    eyes,
    eyebrow,
    nose,
    hair,
    top,
    bottom,
    shoes,
    hat,
    accessory,
  ] = await Promise.all([
    loadGltf("/characters/custom/Armature.glb"),
    loadGltf("/characters/custom/Poses.glb"),
    loadGltf("/characters/custom/NakedFullBody.glb"),
    loadGltf(isMale ? "/characters/custom/Head_Male.glb" : "/characters/custom/Head_Female.glb"),
    loadGltf(isMale ? "/characters/custom/Eyes_Male.glb" : "/characters/custom/Eyes_Female.glb"),
    loadGltf(isMale ? "/characters/custom/Eyebrow_Male.glb" : "/characters/custom/Eyebrow_Female.glb"),
    loadGltf(isMale ? "/characters/custom/Nose_Male.glb" : "/characters/custom/Nose_Female.glb"),
    loadGltf(hatConfig.hairUrl),
    loadGltf(outfitCfg.topUrl),
    loadGltf(outfitCfg.bottomUrl),
    loadGltf(outfitCfg.shoesUrl),
    hatConfig.hatUrl ? loadGltf(hatConfig.hatUrl).catch(() => null) : Promise.resolve(null),
    accUrl ? loadGltf(accUrl).catch(() => null) : Promise.resolve(null),
  ]);

  return {
    mode: "CUSTOM",
    armature,
    poses,
    body,
    head,
    eyes,
    eyebrow,
    nose,
    hair,
    top,
    bottom,
    shoes,
    hat,
    hatConfig,
    accessory,
  };
}

function findBoneBySuffix(root: THREE.Object3D, suffix: string): THREE.Object3D | null {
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
  return found;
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
    g.add(rim, lens);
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

export type CharacterRig = {
  mode: CharacterMode;
  root: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  clips: Map<string, THREE.AnimationAction>;
  activeAction: THREE.AnimationAction | null;
  particles: THREE.Mesh[];
  auraRing: THREE.Mesh | null;
  appearance: CharacterAppearance;
  boundsHeight: number;
  headFocusY: number;
  bustFocusY: number;
  isProceduralOnly: boolean;
  poseClips: PresetCharacterSpec["poseClips"] | null;
  baseModelY: number;
  baseModelYaw: number;
  ownedMaterials: THREE.Material[];
  ownedGeometries: THREE.BufferGeometry[];
  disposeSkeletons: THREE.Skeleton[];
};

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

  normalizeModelToGround(model, spec.targetHeight, spec.yawOffset);
  root.add(model);

  const mixer = sceneGltf.animations.length > 0 ? new THREE.AnimationMixer(model) : null;
  const clips = new Map<string, THREE.AnimationAction>();
  if (mixer) {
    for (const clip of sceneGltf.animations) {
      clips.set(clip.name.toLowerCase(), mixer.clipAction(clip));
    }
  }

  return {
    mode: "PRESET",
    root,
    model,
    mixer,
    clips,
    activeAction: null,
    particles: [],
    auraRing: null,
    appearance,
    boundsHeight: spec.targetHeight,
    headFocusY: spec.targetHeight * spec.headFocusRatio,
    bustFocusY: spec.targetHeight * spec.bustFocusRatio,
    isProceduralOnly: sceneGltf.animations.length === 0,
    poseClips: spec.poseClips,
    baseModelY: model.position.y,
    baseModelYaw: model.rotation.y,
    ownedMaterials,
    ownedGeometries: [],
    disposeSkeletons: [],
  };
}

function buildCustomRig(appearance: CharacterAppearance, assets: LoadedCustomAssets): CharacterRig {
  const isMale = appearance.baseGender === "MALE";
  const tone = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const disposeSkeletons: THREE.Skeleton[] = [];

  const root = new THREE.Group();
  const rigHolder = new THREE.Group();
  root.add(rigHolder);

  const armScene = clone(assets.armature.scene);
  let masterSkeleton: THREE.Skeleton | null = null;
  let masterBindMatrix: THREE.Matrix4 | null = null;

  armScene.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sk = obj as THREE.SkinnedMesh;
      if (!masterSkeleton && sk.skeleton) {
        masterSkeleton = sk.skeleton;
        masterBindMatrix = sk.bindMatrix.clone();
        disposeSkeletons.push(sk.skeleton);
      }
      sk.visible = false;
    }
  });

  // Gentle silhouette tuning between Male and Female templates
  rigHolder.scale.set(isMale ? 1.04 : 0.96, isMale ? 1.02 : 0.98, isMale ? 1.02 : 0.96);
  rigHolder.add(armScene);

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: tone.skin,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: assets.hatConfig.hairColor,
    roughness: 0.56,
    metalness: 0.04,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: outfit.main,
    roughness: 0.72,
    metalness: 0.04,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: outfit.pants,
    roughness: 0.78,
    metalness: 0.03,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: outfit.shoe,
    roughness: 0.55,
    metalness: 0.08,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: "#151926",
    roughness: 0.14,
    metalness: 0.12,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.45,
    metalness: 0.02,
  });
  ownedMaterials.push(skinMat, hairMat, topMat, bottomMat, shoeMat, eyeMat, whiteMat);

  const armatureNode = armScene.getObjectByName("Armature") ?? armScene;
  const masterBonesByName = new Map<string, THREE.Bone>();
  armScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && obj.name) {
      masterBonesByName.set(obj.name, obj as THREE.Bone);
    }
  });

  function attachSkinnedPart(gltf: GLTF, colorMaterial: THREE.Material) {
    gltf.scene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh || !masterSkeleton) return;
      const src = child as THREE.Mesh;
      const matName = ((src.material as THREE.Material)?.name || "").toLowerCase();
      let mat: THREE.Material = colorMaterial;
      if (matName.includes("skin")) mat = skinMat;
      else if (matName.includes("blackshiny")) mat = eyeMat;
      else if (matName.includes("white")) mat = whiteMat;
      else if (matName.includes("insidemouth") || matName.includes("teeth")) {
        const cloned = (src.material as THREE.Material).clone();
        ownedMaterials.push(cloned);
        mat = cloned;
      }

      const srcSkinned = src as THREE.SkinnedMesh;
      const hasSkinAttrs = Boolean(src.geometry.getAttribute("skinIndex") && src.geometry.getAttribute("skinWeight"));
      if (!srcSkinned.isSkinnedMesh || !hasSkinAttrs) return;

      const skinned = new THREE.SkinnedMesh(src.geometry, mat);
      skinned.castShadow = true;
      skinned.receiveShadow = true;
      skinned.frustumCulled = false;
      if (src.morphTargetDictionary && src.morphTargetInfluences) {
        skinned.morphTargetDictionary = { ...src.morphTargetDictionary };
        skinned.morphTargetInfluences = [...src.morphTargetInfluences];
      }

      // Remap part skeleton bones by name onto master armature bones so bone order differences never warp meshes.
      const srcBones = srcSkinned.skeleton.bones;
      const remappedBones = srcBones.map((b) => masterBonesByName.get(b.name) ?? masterSkeleton!.bones[0]);
      const partSkeleton = new THREE.Skeleton(
        remappedBones,
        srcSkinned.skeleton.boneInverses.map((inv) => inv.clone()),
      );
      disposeSkeletons.push(partSkeleton);
      skinned.bind(partSkeleton, masterBindMatrix ?? srcSkinned.bindMatrix);
      armatureNode.add(skinned);
    });
  }

  attachSkinnedPart(assets.body, skinMat);
  attachSkinnedPart(assets.head, skinMat);
  attachSkinnedPart(assets.eyes, eyeMat);
  attachSkinnedPart(assets.eyebrow, hairMat);
  attachSkinnedPart(assets.nose, skinMat);
  attachSkinnedPart(assets.hair, hairMat);
  attachSkinnedPart(assets.top, topMat);
  attachSkinnedPart(assets.bottom, bottomMat);
  attachSkinnedPart(assets.shoes, shoeMat);

  // Normalize custom avatar to target height FIRST so all world-space prop attachments are millimeter exact.
  const targetHeight = isMale ? 1.76 : 1.68;
  normalizeModelToGround(rigHolder, targetHeight, 0);
  root.updateMatrixWorld(true);

  const headBone = findBoneBySuffix(armScene, "Head");
  const neckBone = findBoneBySuffix(armScene, "Neck");
  const spineBone = findBoneBySuffix(armScene, "Spine2") ?? findBoneBySuffix(armScene, "Spine1") ?? findBoneBySuffix(armScene, "Spine");
  const rightHandBone = findBoneBySuffix(armScene, "RightHand");

  // Compute exact world positions for head/neck/hand anchors from the normalized avatar bounds.
  const headPos = new THREE.Vector3(0, targetHeight * 0.78, 0);
  const neckPos = new THREE.Vector3(0, targetHeight * 0.54, 0);
  const spinePos = new THREE.Vector3(0, targetHeight * 0.44, 0);
  const handPos = new THREE.Vector3(-0.42, targetHeight * 0.42, 0.05);
  if (headBone) headBone.getWorldPosition(headPos);
  if (neckBone) neckBone.getWorldPosition(neckPos);
  if (spineBone) spineBone.getWorldPosition(spinePos);
  if (rightHandBone) rightHandBone.getWorldPosition(handPos);

  // Measure actual front/top of head using the avatar's bounding box height.
  const headTopY = targetHeight * 0.96;
  const eyeLineY = headPos.y + (headTopY - headPos.y) * 0.48;
  const faceFrontZ = isMale ? 0.31 : 0.30;

  // Rigid 3D hats anchored exactly at head crown / ear level
  if (assets.hat && headBone) {
    const hatProp = cloneAndNormalizeProp(assets.hat.scene, assets.hatConfig.hatScale ?? 0.62, assets.hatConfig.hatColor);
    if (assets.hatConfig.hatRotX) hatProp.rotation.x = assets.hatConfig.hatRotX;
    if (assets.hatConfig.hatRotY) hatProp.rotation.y = assets.hatConfig.hatRotY;
    attachPropAtWorldPos(
      root,
      headBone,
      hatProp,
      new THREE.Vector3(headPos.x, headTopY + (assets.hatConfig.hatY ?? 0), headPos.z + (assets.hatConfig.hatZ ?? 0)),
    );
  }

  // Accessories anchored cleanly via bone.attach from exact world coordinates
  if (appearance.accessoryCode === "a1" && headBone) {
    attachPropAtWorldPos(root, headBone, createGlassesProp(), new THREE.Vector3(headPos.x, eyeLineY, headPos.z + faceFrontZ));
  } else if (appearance.accessoryCode === "a2" && neckBone) {
    attachPropAtWorldPos(root, neckBone, createScarfProp(), new THREE.Vector3(neckPos.x, neckPos.y + 0.03, neckPos.z + 0.02));
  } else if (appearance.accessoryCode === "a5" && spineBone) {
    attachPropAtWorldPos(root, spineBone, createCrystalWingsProp(), new THREE.Vector3(spinePos.x, spinePos.y + 0.1, spinePos.z - 0.18));
  } else if (assets.accessory) {
    if (appearance.accessoryCode === "a3" && spineBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.48);
      prop.rotation.y = Math.PI;
      attachPropAtWorldPos(root, spineBone, prop, new THREE.Vector3(spinePos.x, spinePos.y + 0.02, spinePos.z - 0.24));
    } else if (appearance.accessoryCode === "a4" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.2);
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x - 0.04, handPos.y - 0.02, handPos.z + 0.08));
    } else if (appearance.accessoryCode === "a6" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.28);
      prop.rotation.x = -0.35;
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x - 0.03, handPos.y - 0.01, handPos.z + 0.08));
    } else if (appearance.accessoryCode === "a7" && neckBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.36);
      prop.rotation.x = Math.PI * 0.42;
      attachPropAtWorldPos(root, neckBone, prop, new THREE.Vector3(neckPos.x, neckPos.y + 0.03, neckPos.z + 0.04));
    } else if (appearance.accessoryCode === "a8" && spineBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.88);
      prop.rotation.z = 0.52;
      prop.rotation.y = Math.PI;
      attachPropAtWorldPos(root, spineBone, prop, new THREE.Vector3(spinePos.x + 0.04, spinePos.y + 0.06, spinePos.z - 0.2));
    } else if (appearance.accessoryCode === "a9" && rightHandBone) {
      const prop = cloneAndNormalizeProp(assets.accessory.scene, 0.48);
      prop.rotation.x = 0.25;
      attachPropAtWorldPos(root, rightHandBone, prop, new THREE.Vector3(handPos.x - 0.04, handPos.y + 0.08, handPos.z + 0.08));
    }
  }

  // Mixer on Armature root using Poses.glb clips (filtered to valid bones to avoid _end_end warnings)
  const mixer = assets.poses.animations.length > 0 ? new THREE.AnimationMixer(armScene) : null;
  const clips = new Map<string, THREE.AnimationAction>();
  if (mixer) {
    for (const clip of assets.poses.animations) {
      const validTracks = clip.tracks.filter((track) => {
        const nodeName = track.name.split(".")[0];
        return !nodeName.endsWith("_end_end") && Boolean(armScene.getObjectByName(nodeName));
      });
      if (validTracks.length === 0) continue;
      const filtered = new THREE.AnimationClip(clip.name, clip.duration, validTracks);
      clips.set(clip.name.toLowerCase(), mixer.clipAction(filtered));
    }
  }

  const { particles, ring } = createAura(root, appearance.auraCode);

  return {
    mode: "CUSTOM",
    root,
    model: rigHolder,
    mixer,
    clips,
    activeAction: null,
    particles,
    auraRing: ring,
    appearance,
    boundsHeight: targetHeight,
    headFocusY: targetHeight * 0.86,
    bustFocusY: targetHeight * 0.72,
    isProceduralOnly: false,
    poseClips: {
      IDLE: ["idle", "chill"],
      STUDYING: ["busy", "idle"],
      BREAK: ["cool", "king", "idle"],
      CHEER: ["king", "cool", "idle"],
    },
    baseModelY: rigHolder.position.y,
    baseModelYaw: rigHolder.rotation.y,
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

function selectPoseAction(rig: CharacterRig, poseKey: "IDLE" | "STUDYING" | "BREAK" | "CHEER"): THREE.AnimationAction | null {
  if (!rig.mixer || rig.clips.size === 0 || !rig.poseClips) return null;
  const preferred = rig.poseClips[poseKey];
  for (const name of preferred) {
    const found = rig.clips.get(name.toLowerCase());
    if (found) return found;
  }
  return rig.clips.values().next().value ?? null;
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

export function applyCharacterPose(rig: CharacterRig, pose: CharacterPose, elapsed: number, reduced = false) {
  const t = reduced ? 0.35 : elapsed;
  const action = selectPoseAction(rig, pose);
  if (rig.mixer && action) {
    if (rig.activeAction !== action) {
      rig.mixer.stopAllAction();
      action.reset().play();
      rig.activeAction = action;
    }
    rig.mixer.setTime(t * (pose === "STUDYING" ? 0.55 : 0.72));
  }

  // Subtle lively secondary motion for static/low-anim presets (e.g. Chiikawa Usagi)
  if (!reduced) {
    if (rig.isProceduralOnly) {
      if (pose === "BREAK") {
        rig.model.position.y = rig.baseModelY + Math.abs(Math.sin(t * 4.2)) * 0.09;
        rig.model.rotation.z = Math.sin(t * 4.2) * 0.06;
      } else if (pose === "STUDYING") {
        rig.model.position.y = rig.baseModelY + Math.sin(t * 2.1) * 0.015;
        rig.model.rotation.x = 0.06 + Math.sin(t * 2.1) * 0.02;
        rig.model.rotation.z = 0;
      } else {
        rig.model.position.y = rig.baseModelY + Math.sin(t * 2.2) * 0.025;
        rig.model.rotation.x = 0;
        rig.model.rotation.z = Math.sin(t * 1.4) * 0.022;
      }
    } else if (rig.mode === "PRESET" && pose === "BREAK") {
      rig.model.position.y = rig.baseModelY + Math.abs(Math.sin(t * 3.4)) * 0.035;
    } else {
      rig.model.position.y = rig.baseModelY;
      rig.model.rotation.x = 0;
      rig.model.rotation.z = 0;
    }
  } else {
    rig.model.position.y = rig.baseModelY;
    rig.model.rotation.x = 0;
    rig.model.rotation.z = 0;
  }

  updateAuraParticles(rig, t);
}

export function applyBoardCharacterPose(
  rig: CharacterRig,
  clipName: "Idle" | "Cheer" | "Sit_Floor_Idle",
  elapsed: number,
  reduced = false,
) {
  const poseKey: "IDLE" | "STUDYING" | "BREAK" | "CHEER" =
    clipName === "Cheer" ? "CHEER" : clipName === "Sit_Floor_Idle" ? "STUDYING" : "IDLE";
  const t = reduced ? 0.35 : elapsed;
  const action = selectPoseAction(rig, poseKey);
  if (rig.mixer && action) {
    if (rig.activeAction !== action) {
      rig.mixer.stopAllAction();
      action.reset().play();
      rig.activeAction = action;
    }
    rig.mixer.setTime(t * 0.72);
  }
  if (!reduced && rig.isProceduralOnly) {
    rig.model.position.y =
      rig.baseModelY +
      (poseKey === "CHEER" ? Math.abs(Math.sin(t * 5.0)) * 0.1 : Math.sin(t * 2.1) * 0.02);
  }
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
