import * as THREE from 'three';

export type AutoRigResult = {
  rigged: boolean;
  kirbyEyes: THREE.Object3D | null;
  kirbyMouth: THREE.Object3D | null;
};

type BoneDef = {
  name: string;
  parent: number;
  x: number;
  y: number;
  z: number;
};

type WeightPair = {
  idx: number;
  w: number;
};

const BONE_IDX = {
  Hips: 0,
  Spine: 1,
  Spine2: 2,
  Head: 3,
  LeftShoulder: 4,
  LeftArm: 5,
  LeftForeArm: 6,
  LeftHand: 7,
  RightShoulder: 8,
  RightArm: 9,
  RightForeArm: 10,
  RightHand: 11,
  LeftUpLeg: 12,
  LeftLeg: 13,
  LeftFoot: 14,
  RightUpLeg: 15,
  RightLeg: 16,
  RightFoot: 17,
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function isKirbyRigidProp(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name === 'Star' || cur.name === '柱体') return true;
    cur = cur.parent;
  }
  return false;
}

function getMeshMaterialName(mesh: THREE.Mesh): string {
  const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return (m?.name ?? '').toLowerCase();
}

function writeNormalizedWeights(
  candidates: WeightPair[],
  outIndices: Uint16Array,
  outWeights: Float32Array,
  vertexIndex: number,
  fallbackBone: number,
) {
  const filtered = candidates
    .filter((c) => c.w > 0.001)
    .sort((a, b) => b.w - a.w)
    .slice(0, 4);

  if (filtered.length === 0) {
    filtered.push({ idx: fallbackBone, w: 1 });
  }

  let sum = 0;
  for (const c of filtered) sum += c.w;
  const inv = sum > 1e-6 ? 1 / sum : 1;

  const base = vertexIndex * 4;
  for (let k = 0; k < 4; k++) {
    if (k < filtered.length) {
      outIndices[base + k] = filtered[k].idx;
      outWeights[base + k] = filtered[k].w * inv;
    } else {
      outIndices[base + k] = 0;
      outWeights[base + k] = 0;
    }
  }
}

function buildSkeletonLayout(
  fighterCode: string,
  min: THREE.Vector3,
  max: THREE.Vector3,
): BoneDef[] {
  const w = Math.max(0.01, max.x - min.x);
  const h = Math.max(0.01, max.y - min.y);
  const d = Math.max(0.01, max.z - min.z);
  const cx = (min.x + max.x) * 0.5;
  const cz = (min.z + max.z) * 0.5;
  const by = min.y;

  const isKirby = fighterCode === 'skin_kirby';
  const isSnorlax = fighterCode === 'skin_snorlax';

  const hipsY = by + h * (isKirby ? 0.34 : isSnorlax ? 0.32 : 0.44);
  const spineY = by + h * (isKirby ? 0.46 : isSnorlax ? 0.48 : 0.56);
  const chestY = by + h * (isKirby ? 0.62 : isSnorlax ? 0.64 : 0.69);
  const headY = by + h * (isKirby ? 0.72 : isSnorlax ? 0.78 : 0.82);

  const shoulderX = w * (isKirby ? 0.25 : isSnorlax ? 0.22 : 0.16);
  const shoulderY = by + h * (isKirby ? 0.52 : isSnorlax ? 0.61 : 0.7);
  const armLen1 = w * (isKirby ? 0.12 : isSnorlax ? 0.13 : 0.14);
  const armLen2 = w * (isKirby ? 0.12 : isSnorlax ? 0.13 : 0.14);
  const armLen3 = w * (isKirby ? 0.08 : isSnorlax ? 0.09 : 0.09);

  const hipLegX = w * (isKirby ? 0.2 : isSnorlax ? 0.24 : 0.16);
  const legUpperY = by + h * (isKirby ? 0.26 : isSnorlax ? 0.26 : 0.36);
  const kneeY = by + h * (isKirby ? 0.14 : isSnorlax ? 0.14 : 0.2);
  const footY = by + h * (isKirby ? 0.05 : isSnorlax ? 0.05 : 0.06);
  const footZ = cz + d * 0.08;

  return [
    { name: 'Hips', parent: -1, x: cx, y: hipsY, z: cz }, // 0
    { name: 'Spine', parent: 0, x: 0, y: spineY - hipsY, z: 0 }, // 1
    { name: 'Spine2', parent: 1, x: 0, y: chestY - spineY, z: 0 }, // 2
    { name: 'Head', parent: 2, x: 0, y: headY - chestY, z: d * 0.02 }, // 3

    { name: 'LeftShoulder', parent: 2, x: shoulderX, y: shoulderY - chestY, z: 0 }, // 4
    { name: 'LeftArm', parent: 4, x: armLen1, y: 0, z: 0 }, // 5
    { name: 'LeftForeArm', parent: 5, x: armLen2, y: -h * 0.04, z: d * 0.02 }, // 6
    { name: 'LeftHand', parent: 6, x: armLen3, y: -h * 0.02, z: d * 0.02 }, // 7

    { name: 'RightShoulder', parent: 2, x: -shoulderX, y: shoulderY - chestY, z: 0 }, // 8
    { name: 'RightArm', parent: 8, x: -armLen1, y: 0, z: 0 }, // 9
    { name: 'RightForeArm', parent: 9, x: -armLen2, y: -h * 0.04, z: d * 0.02 }, // 10
    { name: 'RightHand', parent: 10, x: -armLen3, y: -h * 0.02, z: d * 0.02 }, // 11

    { name: 'LeftUpLeg', parent: 0, x: hipLegX, y: legUpperY - hipsY, z: 0 }, // 12
    { name: 'LeftLeg', parent: 12, x: 0, y: kneeY - legUpperY, z: 0 }, // 13
    { name: 'LeftFoot', parent: 13, x: 0, y: footY - kneeY, z: footZ - cz }, // 14

    { name: 'RightUpLeg', parent: 0, x: -hipLegX, y: legUpperY - hipsY, z: 0 }, // 15
    { name: 'RightLeg', parent: 15, x: 0, y: kneeY - legUpperY, z: 0 }, // 16
    { name: 'RightFoot', parent: 16, x: 0, y: footY - kneeY, z: footZ - cz }, // 17
  ];
}

function computeSkinAttributes(
  geom: THREE.BufferGeometry,
  toModelMat: THREE.Matrix4,
  min: THREE.Vector3,
  max: THREE.Vector3,
  fighterCode: string,
  meshName: string,
  matName: string,
): void {
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return;

  const w = Math.max(0.01, max.x - min.x);
  const h = Math.max(0.01, max.y - min.y);
  const d = Math.max(0.01, max.z - min.z);
  const cx = (min.x + max.x) * 0.5;
  const cz = (min.z + max.z) * 0.5;
  const v = new THREE.Vector3();

  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const isKirby = fighterCode === 'skin_kirby';
  const isSnorlax = fighterCode === 'skin_snorlax';
  const isKirbyFeet = isKirby && (meshName === 'Object_6' || matName.includes('foot'));
  const isKirbyFace =
    isKirby &&
    (meshName === 'Object_4' ||
      meshName === 'Object_5' ||
      meshName === 'Object_9' ||
      matName.includes('eye') ||
      matName.includes('cheek') ||
      matName.includes('mouth'));

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(toModelMat);
    const nx = (v.x - cx) / (w * 0.5); // -1 (Right) .. +1 (Left)
    const ny = THREE.MathUtils.clamp((v.y - min.y) / h, 0, 1); // 0 (bottom) .. 1 (top)
    const ax = Math.abs(nx);

    if (isKirbyFeet) {
      // Split Kirby's two separate red shoes cleanly by side so each kicks independently
      if (nx >= 0) {
        const footW = 1 - smoothstep(0.08, 0.34, ny);
        writeNormalizedWeights(
          [
            { idx: BONE_IDX.LeftFoot, w: 0.72 * footW + 0.15 },
            { idx: BONE_IDX.LeftLeg, w: 0.28 + (1 - footW) * 0.35 },
            { idx: BONE_IDX.LeftUpLeg, w: (1 - footW) * 0.3 },
          ],
          skinIndices,
          skinWeights,
          i,
          BONE_IDX.LeftFoot,
        );
      } else {
        const footW = 1 - smoothstep(0.08, 0.34, ny);
        writeNormalizedWeights(
          [
            { idx: BONE_IDX.RightFoot, w: 0.72 * footW + 0.15 },
            { idx: BONE_IDX.RightLeg, w: 0.28 + (1 - footW) * 0.35 },
            { idx: BONE_IDX.RightUpLeg, w: (1 - footW) * 0.3 },
          ],
          skinIndices,
          skinWeights,
          i,
          BONE_IDX.RightFoot,
        );
      }
      continue;
    }

    if (isKirbyFace) {
      writeNormalizedWeights(
        [
          { idx: BONE_IDX.Head, w: 0.7 },
          { idx: BONE_IDX.Spine2, w: 0.3 },
        ],
        skinIndices,
        skinWeights,
        i,
        BONE_IDX.Head,
      );
      continue;
    }

    if (isKirby) {
      // Spherical pink body: keep torso rounded while letting lateral stub arms & head bob smoothly
      const armBand = smoothstep(0.28, 0.45, ny) * (1 - smoothstep(0.68, 0.85, ny));
      const armMask = smoothstep(0.56, 0.84, ax) * armBand;
      const tipMask = smoothstep(0.76, 0.96, ax) * armBand;
      const headMask = smoothstep(0.6, 0.88, ny) * (1 - armMask * 0.8);
      const hipsMask = (1 - smoothstep(0.26, 0.56, ny)) * (1 - armMask * 0.8);
      const spineMask = Math.max(0.05, 1 - Math.min(1, headMask + hipsMask + armMask));

      const sideArm = nx >= 0 ? BONE_IDX.LeftArm : BONE_IDX.RightArm;
      const sideFore = nx >= 0 ? BONE_IDX.LeftForeArm : BONE_IDX.RightForeArm;
      const sideHand = nx >= 0 ? BONE_IDX.LeftHand : BONE_IDX.RightHand;

      writeNormalizedWeights(
        [
          { idx: BONE_IDX.Hips, w: hipsMask },
          { idx: BONE_IDX.Spine2, w: spineMask },
          { idx: BONE_IDX.Head, w: headMask },
          { idx: sideArm, w: armMask * (1 - tipMask * 0.65) },
          { idx: sideFore, w: tipMask * 0.5 },
          { idx: sideHand, w: tipMask * 0.35 },
        ],
        skinIndices,
        skinWeights,
        i,
        BONE_IDX.Spine2,
      );
      continue;
    }

    // Snorlax (wide sumo build) & generic fallback static meshes
    const nz = (v.z - cz) / Math.max(0.01, d * 0.5); // -1 (back) .. +1 (front)
    const bellyProtect = isSnorlax ? smoothstep(0.12, 0.35, nz) * (1 - smoothstep(0.32, 0.56, ax)) : 0;
    const armHeightBand = isSnorlax
      ? smoothstep(0.32, 0.46, ny) * (1 - smoothstep(0.74, 0.88, ny))
      : smoothstep(0.42, 0.58, ny) * (1 - smoothstep(0.8, 0.94, ny));
    const armReach =
      smoothstep(isSnorlax ? 0.5 : 0.44, isSnorlax ? 0.72 : 0.66, ax) *
      armHeightBand *
      (1 - bellyProtect * 0.85);
    const foreArmReach = smoothstep(0.7, 0.88, ax) * armHeightBand * (1 - bellyProtect * 0.85);
    const handReach = smoothstep(0.84, 0.97, ax) * armHeightBand * (1 - bellyProtect * 0.85);

    const legBand = (1 - smoothstep(isSnorlax ? 0.28 : 0.38, isSnorlax ? 0.42 : 0.5, ny)) * (1 - armReach);
    const kneeBand = 1 - smoothstep(0.14, 0.28, ny);
    const footBand = 1 - smoothstep(0.05, 0.14, ny);

    const headBand = smoothstep(isSnorlax ? 0.7 : 0.74, isSnorlax ? 0.85 : 0.88, ny) * (1 - armReach * 0.75);
    const chestBand = smoothstep(0.46, 0.64, ny) * (1 - headBand) * (1 - armReach);
    const spineBand = smoothstep(0.28, 0.48, ny) * (1 - smoothstep(0.62, 0.78, ny)) * (1 - armReach);
    const hipsBand = Math.max(0.04, 1 - Math.min(1, headBand + chestBand + armReach + legBand));

    const sideArm = nx >= 0 ? BONE_IDX.LeftArm : BONE_IDX.RightArm;
    const sideFore = nx >= 0 ? BONE_IDX.LeftForeArm : BONE_IDX.RightForeArm;
    const sideHand = nx >= 0 ? BONE_IDX.LeftHand : BONE_IDX.RightHand;
    const sideUpLeg = nx >= 0 ? BONE_IDX.LeftUpLeg : BONE_IDX.RightUpLeg;
    const sideLeg = nx >= 0 ? BONE_IDX.LeftLeg : BONE_IDX.RightLeg;
    const sideFoot = nx >= 0 ? BONE_IDX.LeftFoot : BONE_IDX.RightFoot;

    const candidates: WeightPair[] = [];
    if (armReach > 0.01) {
      candidates.push({ idx: sideArm, w: armReach * (1 - foreArmReach * 0.65) });
      candidates.push({ idx: sideFore, w: foreArmReach * (1 - handReach * 0.5) });
      candidates.push({ idx: sideHand, w: handReach * 0.75 });
    }
    if (legBand > 0.01) {
      candidates.push({ idx: sideUpLeg, w: legBand * (1 - kneeBand * 0.7) });
      candidates.push({ idx: sideLeg, w: legBand * kneeBand * (1 - footBand * 0.6) });
      candidates.push({ idx: sideFoot, w: legBand * footBand });
    }
    candidates.push({ idx: BONE_IDX.Head, w: headBand });
    candidates.push({ idx: BONE_IDX.Spine2, w: chestBand });
    candidates.push({ idx: BONE_IDX.Spine, w: spineBand });
    candidates.push({ idx: BONE_IDX.Hips, w: hipsBand });

    writeNormalizedWeights(candidates, skinIndices, skinWeights, i, BONE_IDX.Hips);
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

/**
 * Deterministically auto-skins unrigged static fighter meshes (e.g. `snorlax.glb`, `kirby.glb`)
 * into real `THREE.SkinnedMesh` instances bound to a shared 18-bone `THREE.Skeleton`,
 * cloning every geometry so cached GLTF assets are never mutated.
 */
export function autoRigStaticFighter(
  model: THREE.Object3D,
  fighterCode: string,
  disposeSkeletons?: THREE.Skeleton[],
  ownedGeometries?: THREE.BufferGeometry[],
): AutoRigResult {
  const targetMeshes: THREE.Mesh[] = [];
  let kirbyEyes: THREE.Object3D | null = null;
  let kirbyMouth: THREE.Object3D | null = null;

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!mesh.geometry?.getAttribute('position')) return;
    if (fighterCode === 'skin_kirby' && isKirbyRigidProp(mesh)) return;
    targetMeshes.push(mesh);
  });

  if (targetMeshes.length === 0) {
    return { rigged: false, kirbyEyes: null, kirbyMouth: null };
  }

  // Compute combined bounding box of body meshes in `model`-local space
  model.updateMatrixWorld(true);
  const modelInv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const tmpV = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  for (const mesh of targetMeshes) {
    tmpMat.copy(modelInv).multiply(mesh.matrixWorld);
    const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(tmpMat);
      min.min(tmpV);
      max.max(tmpV);
    }
  }

  if (!Number.isFinite(min.y) || max.y - min.y < 1e-4) {
    return { rigged: false, kirbyEyes: null, kirbyMouth: null };
  }

  // Build 18-bone anatomical skeleton directly under `model`
  const boneDefs = buildSkeletonLayout(fighterCode, min, max);
  const bones: THREE.Bone[] = boneDefs.map((def) => {
    const b = new THREE.Bone();
    b.name = def.name;
    b.position.set(def.x, def.y, def.z);
    return b;
  });

  for (let i = 0; i < boneDefs.length; i++) {
    const parentIdx = boneDefs[i].parent;
    if (parentIdx >= 0) bones[parentIdx].add(bones[i]);
    else model.add(bones[i]);
  }

  model.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  disposeSkeletons?.push(skeleton);

  // Convert each static mesh into a SkinnedMesh bound to the shared skeleton
  for (const mesh of targetMeshes) {
    const parent = mesh.parent;
    if (!parent) continue;

    const clonedGeom = mesh.geometry.clone();
    ownedGeometries?.push(clonedGeom);

    tmpMat.copy(modelInv).multiply(mesh.matrixWorld);
    const matName = getMeshMaterialName(mesh);
    computeSkinAttributes(clonedGeom, tmpMat, min, max, fighterCode, mesh.name || '', matName);

    const skinned = new THREE.SkinnedMesh(clonedGeom, mesh.material);
    skinned.name = mesh.name;
    skinned.position.copy(mesh.position);
    skinned.quaternion.copy(mesh.quaternion);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = mesh.castShadow;
    skinned.receiveShadow = mesh.receiveShadow;
    skinned.frustumCulled = false;

    parent.add(skinned);
    parent.remove(mesh);
    skinned.updateMatrixWorld(true);
    skinned.bind(skeleton);

    if (fighterCode === 'skin_kirby') {
      if (mesh.name === 'Object_5' || matName.includes('eye')) {
        kirbyEyes = skinned;
      } else if (mesh.name === 'Object_9' || matName.includes('mouth')) {
        kirbyMouth = skinned;
      }
    }
  }

  model.updateMatrixWorld(true);
  return { rigged: true, kirbyEyes, kirbyMouth };
}
