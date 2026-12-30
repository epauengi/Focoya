import * as THREE from 'three';
import type { CharacterRig } from '../../../character/characterBuilder3D';
import { autoRigStaticFighter } from './soloArenaAutoRig';
import {
  applyAerialComboPose,
  applyArchetypeIntroFlourish,
} from './fighters/keyframeEngine';
import {
  getCharacterMoveset,
  type CharacterMoveset,
  type CombatBoneSlot,
  type HandPoseMode,
  type HitReactTier,
  type PoseBuilderContext,
  type PoseTarget,
  type SignatureVfxFlavor,
  type SlashArcCue,
} from './soloArenaMovesets';
import { FighterPropController, type PropMountTarget } from './soloArenaProps';
import type {
  SoloArenaFighterRuntime,
  SoloArenaFighterSpec,
} from './soloArenaTypes';

export type { CombatBoneSlot, SignatureVfxFlavor };

export type CombatBoneData = {
  slot: CombatBoneSlot;
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  restCharQuat: THREE.Quaternion;
  restParentCharQuat: THREE.Quaternion;
  restParentCharQuatInv: THREE.Quaternion;
  restDirChar: THREE.Vector3;
};

type CachedMaterial = {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
};

type SubmeshRest = {
  obj: THREE.Object3D;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  restScale: THREE.Vector3;
};

export type FighterAnimatorUpdateInput = {
  fighter: SoloArenaFighterRuntime;
  spec: SoloArenaFighterSpec;
  dt: number;
  nowMs: number;
  elapsedSec: number;
  isWinner: boolean;
  isLoser: boolean;
  isIntro: boolean;
  reducedMotion: boolean;
  hitstopFrozen: boolean;
};

export type SecondaryBoneKind = 'hair' | 'skirt' | 'ear' | 'tail' | 'hat' | 'jaw';

export type SecondarySpringBone = {
  bone: THREE.Object3D;
  kind: SecondaryBoneKind;
  restLocalQuat: THREE.Quaternion;
  angleX: number;
  angleZ: number;
  velX: number;
  velZ: number;
  stiffness: number;
  damping: number;
  gain: number;
};

export type FacialBoneKind = 'eye' | 'brow' | 'lid' | 'mouth' | 'mustache';

export type FacialMicroBone = {
  bone: THREE.Object3D;
  kind: FacialBoneKind;
  restLocalQuat: THREE.Quaternion;
  restLocalScale: THREE.Vector3;
};

export type FingerBoneEntry = {
  bone: THREE.Object3D;
  side: 'left' | 'right';
  isThumb: boolean;
  isIndex: boolean;
  segment: number;
  restLocalQuat: THREE.Quaternion;
  curlAxisLocal: THREE.Vector3;
  curCurl: number;
};

export type DualTrailAnchorResult = StrikeAnchorResult & {
  baseWorldPos: THREE.Vector3;
  hasBase: boolean;
  secondaryHex: string;
};

const BONE_MATCH_RULES: Array<{ slot: CombatBoneSlot; names: string[]; priority: number }> = [
  // Exact Chiikawa naming
  { slot: 'hips', names: ['bone'], priority: 10 },
  { slot: 'spine', names: ['bone.001'], priority: 10 },
  { slot: 'chest', names: ['bone.002'], priority: 10 },
  { slot: 'head', names: ['bone.003'], priority: 10 },
  { slot: 'lArm', names: ['hand_l'], priority: 10 },
  { slot: 'lForeArm', names: ['hand_l.001'], priority: 10 },
  { slot: 'rArm', names: ['hand_r'], priority: 10 },
  { slot: 'rForeArm', names: ['hand_r.001'], priority: 10 },
  { slot: 'lThigh', names: ['toe_l'], priority: 10 },
  { slot: 'lShin', names: ['toe_l.001'], priority: 10 },
  { slot: 'rThigh', names: ['toe_r'], priority: 10 },
  { slot: 'rShin', names: ['toe_r.001'], priority: 10 },

  // Sakura naming (Arm1 = +X Left, Arm-1 = -X Right)
  { slot: 'lArm', names: ['arm1'], priority: 20 },
  { slot: 'rArm', names: ['arm-1'], priority: 20 },
  { slot: 'lThigh', names: ['thigh1'], priority: 20 },
  { slot: 'rThigh', names: ['thigh-1'], priority: 20 },
  { slot: 'lShin', names: ['shin1'], priority: 20 },
  { slot: 'rShin', names: ['shin-1'], priority: 20 },
  { slot: 'lFoot', names: ['shoe1'], priority: 20 },
  { slot: 'rFoot', names: ['shoe-1'], priority: 20 },
  { slot: 'spine', names: ['body'], priority: 20 },

  // Standard Humanoid (Polyfork, Mixamo), Nintendo (Mario/Toad), Pokemon
  { slot: 'hips', names: ['hips'], priority: 50 },
  { slot: 'hips', names: ['hip'], priority: 45 },
  { slot: 'hips', names: ['waist'], priority: 40 },
  { slot: 'hips', names: ['root'], priority: 15 },

  { slot: 'spine', names: ['spine1'], priority: 50 },
  { slot: 'spine', names: ['spine'], priority: 45 },
  { slot: 'chest', names: ['spine2', 'upperchest', 'chest'], priority: 50 },
  { slot: 'head', names: ['head'], priority: 50 },

  // Ears (Pikachu LEar1/REar1, Gengar LEar/REar, Jigglypuff 012 LEar/021 REar)
  { slot: 'lEar', names: ['lear1', 'lear'], priority: 48 },
  { slot: 'rEar', names: ['rear1', 'rear'], priority: 48 },

  { slot: 'lShoulder', names: ['leftshoulder', 'shoulderl', 'lshoulder'], priority: 50 },
  { slot: 'lArm', names: ['leftarm', 'arml1', 'larm'], priority: 50 },
  { slot: 'lForeArm', names: ['leftforearm', 'arml2', 'lforearm'], priority: 50 },
  { slot: 'lHand', names: ['lefthand', 'handl', 'lhand'], priority: 50 },

  { slot: 'rShoulder', names: ['rightshoulder', 'shoulderr', 'rshoulder'], priority: 50 },
  { slot: 'rArm', names: ['rightarm', 'armr1', 'rarm'], priority: 50 },
  { slot: 'rForeArm', names: ['rightforearm', 'armr2', 'rforearm'], priority: 50 },
  { slot: 'rHand', names: ['righthand', 'handr', 'rhand'], priority: 50 },

  { slot: 'lThigh', names: ['leftupleg', 'legl1', 'lthigh'], priority: 50 },
  { slot: 'lShin', names: ['leftleg', 'legl2', 'lleg'], priority: 50 },
  { slot: 'lFoot', names: ['leftfoot', 'footl', 'lfoot'], priority: 50 },

  { slot: 'rThigh', names: ['rightupleg', 'legr1', 'rthigh'], priority: 50 },
  { slot: 'rShin', names: ['rightleg', 'legr2', 'rleg'], priority: 50 },
  { slot: 'rFoot', names: ['rightfoot', 'footr', 'rfoot'], priority: 50 },

  { slot: 'tail1', names: ['tail1', 'tail'], priority: 50 },
  { slot: 'tail2', names: ['tail2'], priority: 50 },
  { slot: 'tail3', names: ['tail3'], priority: 50 },
];

const EXACT_NAME_TO_RULE = new Map<string, { slot: CombatBoneSlot; priority: number }>();
for (const rule of BONE_MATCH_RULES) {
  for (const name of rule.names) {
    EXACT_NAME_TO_RULE.set(name, { slot: rule.slot, priority: rule.priority });
  }
}

// Note: allow `lear`/`lear1`/`rear`/`rear1` for ear animations while still excluding `forearm`, `ear2`, `ear3`, etc.
const EXCLUDED_NAME_RE =
  /finger|thumb|brow|cheek|eyelid|eye|lid|mouth|lip|jaw|tongue|mustache|nose|face_|stereocamera|sub$|attach-|garment-|(?:^|[^a-z])(?:cap|hat|feeler|hair|skirt|sprout|blink|ear[2-9]|lear[2-9]|rear[2-9])/i;

function normalizeBoneName(nodeName: string): string {
  const trimmed = (nodeName || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();

  if (
    lower === 'bone' ||
    lower === 'bone.001' ||
    lower === 'bone.002' ||
    lower === 'bone.003' ||
    lower === 'hand_l' ||
    lower === 'hand_l.001' ||
    lower === 'hand_r' ||
    lower === 'hand_r.001' ||
    lower === 'toe_l' ||
    lower === 'toe_l.001' ||
    lower === 'toe_r' ||
    lower === 'toe_r.001'
  ) {
    return lower;
  }

  return lower
    .replace(/^mixamorig:?/, '')
    .replace(/^\d+\s+/, '')
    .replace(/_\d+$/, '');
}

/** Pure bone-name matcher covering all 5 rig families across the 24 preset GLBs. */
export function matchCombatBoneSlot(nodeName: string): CombatBoneSlot | null {
  const norm = normalizeBoneName(nodeName);
  if (!norm) return null;
  if (EXCLUDED_NAME_RE.test(norm)) return null;
  const hit = EXACT_NAME_TO_RULE.get(norm);
  return hit ? hit.slot : null;
}

function getBoneRulePriority(nodeName: string): number {
  const norm = normalizeBoneName(nodeName);
  return EXACT_NAME_TO_RULE.get(norm)?.priority ?? 0;
}

const STUBBY_MASCOT_CODES = new Set([
  'skin_pikachu',
  'skin_gengar',
  'skin_psyduck',
  'skin_squirtle',
  'skin_jigglypuff',
  'skin_chiikawa',
]);

const DEFAULT_SLOT_DIR: Partial<Record<CombatBoneSlot, THREE.Vector3>> = {
  lArm: new THREE.Vector3(0.85, -0.52, 0).normalize(),
  lForeArm: new THREE.Vector3(0.85, -0.52, 0).normalize(),
  rArm: new THREE.Vector3(-0.85, -0.52, 0).normalize(),
  rForeArm: new THREE.Vector3(-0.85, -0.52, 0).normalize(),
  lThigh: new THREE.Vector3(0, -1, 0),
  lShin: new THREE.Vector3(0, -1, 0),
  rThigh: new THREE.Vector3(0, -1, 0),
  rShin: new THREE.Vector3(0, -1, 0),
  tail1: new THREE.Vector3(0, 0.25, -0.96).normalize(),
  tail2: new THREE.Vector3(0, 0.25, -0.96).normalize(),
  tail3: new THREE.Vector3(0, 0.25, -0.96).normalize(),
};

const CHILD_SLOT_CANDIDATES: Partial<Record<CombatBoneSlot, CombatBoneSlot[]>> = {
  lArm: ['lForeArm', 'lHand'],
  lForeArm: ['lHand'],
  rArm: ['rForeArm', 'rHand'],
  rForeArm: ['rHand'],
  lThigh: ['lShin', 'lFoot'],
  lShin: ['lFoot'],
  rThigh: ['rShin', 'rFoot'],
  rShin: ['rFoot'],
  tail1: ['tail2', 'tail3'],
  tail2: ['tail3'],
};

const BONE_ORDER: CombatBoneSlot[] = [
  'hips',
  'spine',
  'chest',
  'head',
  'lEar',
  'rEar',
  'lShoulder',
  'lArm',
  'lForeArm',
  'lHand',
  'rShoulder',
  'rArm',
  'rForeArm',
  'rHand',
  'lThigh',
  'lShin',
  'lFoot',
  'rThigh',
  'rShin',
  'rFoot',
  'tail1',
  'tail2',
  'tail3',
];

const IDENTITY_QUAT = new THREE.Quaternion();
export type StrikeAnchorResult = {
  worldPos: THREE.Vector3;
  active: boolean;
  accentHex: string;
  width: number;
};

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpQuatC = new THREE.Quaternion();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();

/** Convert a desired character-space delta quaternion into bone-local target quaternion. */
export function computeCharDeltaLocalQuat(
  data: CombatBoneData,
  charDeltaQuat: THREE.Quaternion,
  parentAccumCharDelta: THREE.Quaternion,
  outLocal = new THREE.Quaternion(),
): THREE.Quaternion {
  _tmpQuatA.copy(parentAccumCharDelta).invert().multiply(charDeltaQuat);
  outLocal
    .copy(data.restParentCharQuatInv)
    .multiply(_tmpQuatA)
    .multiply(data.restParentCharQuat)
    .multiply(data.restLocalQuat);
  return outLocal;
}

const SLOT_POLE_CHAR: Partial<Record<CombatBoneSlot, THREE.Vector3>> = {
  lArm: new THREE.Vector3(0.35, -0.45, -0.82).normalize(),
  rArm: new THREE.Vector3(-0.35, -0.45, -0.82).normalize(),
  lForeArm: new THREE.Vector3(0.25, 0.35, 0.9).normalize(),
  rForeArm: new THREE.Vector3(-0.25, 0.35, 0.9).normalize(),
  lThigh: new THREE.Vector3(0.08, 0.15, 0.98).normalize(),
  rThigh: new THREE.Vector3(-0.08, 0.15, 0.98).normalize(),
  lShin: new THREE.Vector3(0.08, 0.15, 0.98).normalize(),
  rShin: new THREE.Vector3(-0.08, 0.15, 0.98).normalize(),
};

const _tmpVecC = new THREE.Vector3();
const _tmpVecD = new THREE.Vector3();
const _tmpQuatD = new THREE.Quaternion();

/**
 * Compute bone-local quaternion that aims a limb's rest direction toward `targetDirChar`
 * in character space (+Z forward, +Y up, +X left), respecting parent chain rotation,
 * guarding anti-parallel flips, and stabilizing elbow/knee twist via anatomical pole vectors.
 */
export function computeAimBoneLocalQuat(
  data: CombatBoneData,
  targetDirChar: THREE.Vector3,
  parentAccumCharDelta: THREE.Quaternion,
  reachFactor = 1,
  outLocal = new THREE.Quaternion(),
  outTotalCharDelta = new THREE.Quaternion(),
): { targetLocal: THREE.Quaternion; totalCharDelta: THREE.Quaternion } {
  const curDir = _tmpVecA.copy(data.restDirChar).applyQuaternion(parentAccumCharDelta).normalize();
  const desired = _tmpVecB.copy(targetDirChar);
  if (desired.lengthSq() < 1e-8) {
    desired.copy(curDir);
  } else {
    desired.normalize();
  }
  if (reachFactor < 0.999) {
    desired.lerp(curDir, 1 - THREE.MathUtils.clamp(reachFactor, 0, 1));
    if (desired.lengthSq() < 1e-8) desired.copy(curDir);
    else desired.normalize();
  }

  const dot = THREE.MathUtils.clamp(curDir.dot(desired), -1, 1);
  const pole = SLOT_POLE_CHAR[data.slot];
  if (dot < -0.995) {
    // Anti-parallel singularity guard: rotate cleanly around pole-derived orthogonal axis
    const refAxis = pole ?? _tmpVecC.set(0, 1, 0);
    _tmpVecD.crossVectors(curDir, refAxis);
    if (_tmpVecD.lengthSq() < 1e-6) {
      _tmpVecD.set(1, 0, 0);
    } else {
      _tmpVecD.normalize();
    }
    _tmpQuatB.setFromAxisAngle(_tmpVecD, Math.PI);
  } else {
    _tmpQuatB.setFromUnitVectors(curDir, desired);
  }

  outTotalCharDelta.copy(_tmpQuatB).multiply(parentAccumCharDelta);

  // Damped twist stabilization against anatomical pole plane to avoid candy-wrapper arm flips
  if (pole && dot > -0.98) {
    const projectedRef = _tmpVecC.copy(pole).addScaledVector(desired, -pole.dot(desired));
    if (projectedRef.lengthSq() > 1e-4) {
      projectedRef.normalize();
      const currentTwistVec = _tmpVecD.copy(pole).applyQuaternion(parentAccumCharDelta);
      currentTwistVec.addScaledVector(desired, -currentTwistVec.dot(desired));
      if (currentTwistVec.lengthSq() > 1e-4) {
        currentTwistVec.normalize();
        const twistAngle = Math.acos(THREE.MathUtils.clamp(currentTwistVec.dot(projectedRef), -1, 1));
        if (twistAngle > 0.04 && twistAngle < 2.8) {
          const cross = _tmpVecA.crossVectors(currentTwistVec, projectedRef);
          const sign = cross.dot(desired) >= 0 ? 1 : -1;
          _tmpQuatD.setFromAxisAngle(desired, sign * Math.min(twistAngle, 1.35) * 0.72);
          outTotalCharDelta.premultiply(_tmpQuatD);
        }
      }
    }
  }

  computeCharDeltaLocalQuat(data, outTotalCharDelta, parentAccumCharDelta, outLocal);
  return { targetLocal: outLocal, totalCharDelta: outTotalCharDelta };
}

/**
 * Anticipation -> explosive snap -> active follow-through -> smooth recovery curve.
 */
export function strikeCurve(pRaw: number): number {
  const p = THREE.MathUtils.clamp(pRaw, 0, 1);
  if (p < 0.22) {
    const u = p / 0.22;
    return -0.35 * Math.sin(u * Math.PI * 0.5);
  }
  if (p < 0.46) {
    const u = (p - 0.22) / 0.24;
    const easeOutQuint = 1 - Math.pow(1 - u, 5);
    return -0.35 + 1.35 * easeOutQuint;
  }
  if (p < 0.68) {
    const u = (p - 0.46) / 0.22;
    return 1.0 - 0.08 * u;
  }
  const u = (p - 0.68) / 0.32;
  const easeInOut = u * u * (3 - 2 * u);
  return 0.92 * (1 - easeInOut);
}

/** Normalized positive intensity for active hit/trail window. */
export function activeWindowWeight(pRaw: number, start = 0.24, end = 0.64): number {
  const p = THREE.MathUtils.clamp(pRaw, 0, 1);
  if (p < start || p > end) return 0;
  return Math.sin(((p - start) / (end - start)) * Math.PI);
}

function charEuler(rx: number, ry: number, rz: number, out = _tmpQuatC): THREE.Quaternion {
  _euler.set(rx, ry, rz, 'YXZ');
  return out.setFromEuler(_euler);
}

function dir(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).normalize();
}

/** Discover standardized combat bones across all 5 rig families. */
export function discoverCombatBones(root: THREE.Object3D): Map<CombatBoneSlot, CombatBoneData> {
  const found = new Map<CombatBoneSlot, { bone: THREE.Object3D; priority: number }>();

  root.traverse((obj) => {
    const slot = matchCombatBoneSlot(obj.name || '');
    if (!slot) return;
    const isBone = (obj as THREE.Bone).isBone === true;
    const basePriority = getBoneRulePriority(obj.name || '') + (isBone ? 10 : 0);
    const existing = found.get(slot);
    if (!existing || basePriority > existing.priority) {
      found.set(slot, { bone: obj, priority: basePriority });
    }
  });

  root.updateMatrixWorld(true);
  const rootWorldQuatInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuatInv).invert();
  const rootWorldMatInv = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const boneWorldPos = new Map<CombatBoneSlot, THREE.Vector3>();
  for (const [slot, entry] of found) {
    const wp = new THREE.Vector3();
    entry.bone.getWorldPosition(wp);
    boneWorldPos.set(slot, wp);
  }

  const result = new Map<CombatBoneSlot, CombatBoneData>();
  for (const [slot, entry] of found) {
    const { bone } = entry;
    const boneWorldQuat = new THREE.Quaternion();
    bone.getWorldQuaternion(boneWorldQuat);
    const restCharQuat = rootWorldQuatInv.clone().multiply(boneWorldQuat);

    const parentWorldQuat = new THREE.Quaternion();
    if (bone.parent) bone.parent.getWorldQuaternion(parentWorldQuat);
    const restParentCharQuat = rootWorldQuatInv.clone().multiply(parentWorldQuat);
    const restParentCharQuatInv = restParentCharQuat.clone().invert();

    let restDirChar = DEFAULT_SLOT_DIR[slot]?.clone() ?? new THREE.Vector3(0, 1, 0);
    const childSlots = CHILD_SLOT_CANDIDATES[slot];
    if (childSlots) {
      const selfPos = boneWorldPos.get(slot);
      for (const cs of childSlots) {
        const childPos = boneWorldPos.get(cs);
        if (selfPos && childPos) {
          const selfChar = selfPos.clone().applyMatrix4(rootWorldMatInv);
          const childChar = childPos.clone().applyMatrix4(rootWorldMatInv);
          const delta = childChar.sub(selfChar);
          if (delta.lengthSq() > 1e-6) {
            restDirChar = delta.normalize();
            break;
          }
        }
      }
    }

    result.set(slot, {
      slot,
      bone,
      restLocalQuat: bone.quaternion.clone(),
      restLocalPos: bone.position.clone(),
      restCharQuat,
      restParentCharQuat,
      restParentCharQuatInv,
      restDirChar,
    });
  }

  return result;
}

/** Discover secondary spring/expression bones (hair, skirt, ears, tail tips, caps, jaw). */
export function discoverSecondaryBones(root: THREE.Object3D): SecondarySpringBone[] {
  const list: SecondarySpringBone[] = [];
  const seen = new Set<string>();

  root.traverse((obj) => {
    const rawName = (obj.name || '').trim();
    if (!rawName) return;
    const lower = rawName.toLowerCase().replace(/^mixamorig:?/, '').replace(/^\d+\s+/, '').replace(/_\d+$/, '');
    let kind: SecondaryBoneKind | null = null;
    let stiffness = 92;
    let damping = 11;
    let gain = 0.24;

    if (lower === 'jaw' || lower === 'face_jaw' || lower === 'lowerjaw') {
      kind = 'jaw';
      stiffness = 140;
      damping = 14;
      gain = 0.36;
    } else if (/^(?:hair\d*|hair)$/.test(lower)) {
      kind = 'hair';
      stiffness = 88;
      damping = 10;
      gain = 0.26;
    } else if (lower === 'skirt') {
      kind = 'skirt';
      stiffness = 105;
      damping = 12;
      gain = 0.24;
    } else if (/^(?:lear[23]|rear[23]|feeler[ab]\d*)$/.test(lower)) {
      kind = 'ear';
      stiffness = 115;
      damping = 11;
      gain = 0.28;
    } else if (/^(?:cap|hat|sprout)$/.test(lower)) {
      kind = 'hat';
      stiffness = 130;
      damping = 13;
      gain = 0.2;
    } else if (/^tail[23]$/.test(lower)) {
      kind = 'tail';
      stiffness = 96;
      damping = 10;
      gain = 0.3;
    }

    if (!kind) return;
    const key = `${kind}:${lower}:${obj.parent?.name ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);

    list.push({
      bone: obj,
      kind,
      restLocalQuat: obj.quaternion.clone(),
      angleX: 0,
      angleZ: 0,
      velX: 0,
      velZ: 0,
      stiffness,
      damping,
      gain,
    });
  });

  return list;
}

/** Discover facial micro-expression & blink bones (Polyfork eyes/lids/mouth, Sakura blink, Mario brows/lids/mustache). */
export function discoverFacialBones(root: THREE.Object3D): FacialMicroBone[] {
  const list: FacialMicroBone[] = [];
  root.traverse((obj) => {
    const raw = (obj.name || '').trim().toLowerCase().replace(/^mixamorig:?/, '').replace(/^\d+\s+/, '').replace(/_\d+$/, '');
    let kind: FacialBoneKind | null = null;
    if (raw === 'blink' || raw === 'face_eyel' || raw === 'face_eyer') {
      kind = 'eye';
    } else if (raw === 'face_lidl' || raw === 'face_lidr' || raw === 'eyelidl' || raw === 'eyelidr') {
      kind = 'lid';
    } else if (
      raw === 'browcenterl' || raw === 'browcenterr' ||
      raw === 'browinl' || raw === 'browinr' ||
      raw === 'face_browl' || raw === 'face_browr'
    ) {
      kind = 'brow';
    } else if (raw === 'face_mouthl' || raw === 'face_mouthr') {
      kind = 'mouth';
    } else if (raw === 'mustachel01' || raw === 'mustacher01') {
      kind = 'mustache';
    }
    if (!kind) return;
    list.push({
      bone: obj,
      kind,
      restLocalQuat: obj.quaternion.clone(),
      restLocalScale: obj.scale.clone(),
    });
  });
  return list;
}

/** Discover articulated finger joints across Mixamo, Doraemon, Nintendo, and Pokemon rigs. */
export function discoverFingerBones(root: THREE.Object3D): FingerBoneEntry[] {
  root.updateMatrixWorld(true);
  const rootWorldQuatInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuatInv).invert();
  const list: FingerBoneEntry[] = [];
  const pSelf = new THREE.Vector3();
  const pChild = new THREE.Vector3();
  const boneWorldQuat = new THREE.Quaternion();

  root.traverse((obj) => {
    const raw = (obj.name || '').trim();
    if (!raw) return;
    const lower = raw.toLowerCase().replace(/^mixamorig:?/, '').replace(/^\d+\s+/, '');
    if (!/(finger|thumb|index|middle|ring|pinky)/.test(lower)) return;
    if (/hand_l|hand_r/.test(lower)) return;

    let side: 'left' | 'right' | null = null;
    if (lower.startsWith('lefthand') || lower.startsWith('lfinger') || lower.startsWith('lthumb') || /finger.*l\d*$/.test(lower) || /thumb.*l\d*$/.test(lower)) {
      side = 'left';
    } else if (lower.startsWith('righthand') || lower.startsWith('rfinger') || lower.startsWith('rthumb') || /finger.*r\d*$/.test(lower) || /thumb.*r\d*$/.test(lower)) {
      side = 'right';
    }
    if (!side) return;

    const isThumb = lower.includes('thumb');
    const isIndex = lower.includes('index') || lower.endsWith('fingera') || lower.includes('fingera');
    const segMatch = lower.match(/(\d)$/);
    const segment = segMatch ? Number(segMatch[1]) : 1;

    // Auto-detect anatomical finger flexion axis in bone-local space so fingers curl
    // inward toward the palm instead of splaying sideways across Mixamo / Nintendo rigs.
    obj.getWorldPosition(pSelf);
    obj.getWorldQuaternion(boneWorldQuat);
    const childBone = obj.children.find((c) => (c as THREE.Bone).isBone) ?? obj.children[0] ?? null;
    const fingerDirChar = new THREE.Vector3(side === 'left' ? 1 : -1, 0, 0);
    if (childBone) {
      childBone.getWorldPosition(pChild);
      const d = pChild.sub(pSelf);
      if (d.lengthSq() > 1e-6) {
        fingerDirChar.copy(d).applyQuaternion(rootWorldQuatInv).normalize();
      }
    }
    const inwardPalmChar = isThumb
      ? new THREE.Vector3(side === 'left' ? -0.5 : 0.5, -0.7, 0.5).normalize()
      : new THREE.Vector3(0, -0.85, 0.52).normalize();
    const axisChar = new THREE.Vector3().crossVectors(fingerDirChar, inwardPalmChar);
    const curlAxisLocal = new THREE.Vector3(0, 0, side === 'left' ? 1 : -1);
    if (axisChar.lengthSq() > 1e-5) {
      axisChar.normalize();
      const boneCharQuatInv = rootWorldQuatInv.clone().multiply(boneWorldQuat).invert();
      curlAxisLocal.copy(axisChar).applyQuaternion(boneCharQuatInv).normalize();
    }

    list.push({
      bone: obj,
      side,
      isThumb,
      isIndex,
      segment,
      restLocalQuat: obj.quaternion.clone(),
      curlAxisLocal,
      curCurl: 0,
    });
  });
  return list;
}

/**
 * Inject virtual tip sockets (`LeftHand`/`RightHand`/`LeftFoot`/`RightFoot`) onto rigs
 * missing wrist or ankle joints (e.g. Sakura 1-bone arms, Chiikawa `hand_L.001` & `toe_L.001`)
 * so props rotate 1:1 with the limb and dual-edge trails trace the true blade/fist arc.
 */
function ensureVirtualTipSockets(root: THREE.Object3D, bones: Map<CombatBoneSlot, CombatBoneData>): boolean {
  let injected = false;
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rootScale = new THREE.Vector3();
  root.getWorldScale(rootScale);
  const invScale = 1 / Math.max(0.001, (Math.abs(rootScale.x) + Math.abs(rootScale.y) + Math.abs(rootScale.z)) / 3);

  const rootWorldQuatInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuatInv).invert();

  const injectSocket = (parentSlot: CombatBoneSlot, socketName: string, defaultWorldDir: THREE.Vector3, defaultDistMeters: number) => {
    const parentData = bones.get(parentSlot);
    if (!parentData) return;
    const parentBone = parentData.bone;

    // Infer limb length & true bind direction from grandparent if it's a limb bone,
    // else inspect single-bone arm's bind-pose Y axis (fixes Sakura's downward Arm1/Arm-1).
    let dist = defaultDistMeters * invScale;
    const dirChar = defaultWorldDir.clone().normalize();
    const gp = parentBone.parent;
    const isLimbChain =
      parentSlot === 'lForeArm' ||
      parentSlot === 'rForeArm' ||
      parentSlot === 'lShin' ||
      parentSlot === 'rShin';
    if (gp && gp !== root && isLimbChain) {
      const pPos = new THREE.Vector3();
      const gpPos = new THREE.Vector3();
      parentBone.getWorldPosition(pPos);
      gp.getWorldPosition(gpPos);
      const segLen = pPos.distanceTo(gpPos);
      if (segLen > 1e-4) {
        dist = segLen * 0.72 * invScale;
        const pChar = pPos.clone().applyMatrix4(rootInv);
        const gpChar = gpPos.clone().applyMatrix4(rootInv);
        const delta = pChar.sub(gpChar);
        if (delta.lengthSq() > 1e-5) {
          dirChar.copy(delta).normalize();
        }
      }
    } else if (!isLimbChain) {
      const bq = new THREE.Quaternion();
      parentBone.getWorldQuaternion(bq);
      const boneYChar = new THREE.Vector3(0, 1, 0)
        .applyQuaternion(rootWorldQuatInv.clone().multiply(bq))
        .normalize();
      if (boneYChar.y < -0.5) {
        dirChar.copy(boneYChar);
      }
    }

    const parentWorldPos = new THREE.Vector3();
    parentBone.getWorldPosition(parentWorldPos);
    const parentCharPos = parentWorldPos.applyMatrix4(rootInv);
    const targetCharPos = parentCharPos.clone().addScaledVector(dirChar, dist);
    const targetWorldPos = targetCharPos.applyMatrix4(root.matrixWorld);

    const parentWorldInv = new THREE.Matrix4().copy(parentBone.matrixWorld).invert();
    const localOffset = targetWorldPos.applyMatrix4(parentWorldInv);

    const tip = new THREE.Bone();
    tip.name = socketName;
    tip.position.copy(localOffset);
    parentBone.add(tip);
    injected = true;
  };

  if (!bones.has('lHand')) {
    const armSlot = bones.has('lForeArm') ? 'lForeArm' : bones.has('lArm') ? 'lArm' : null;
    if (armSlot) injectSocket(armSlot, 'LeftHand', new THREE.Vector3(0.72, -0.65, 0.22).normalize(), 0.22);
  }
  if (!bones.has('rHand')) {
    const armSlot = bones.has('rForeArm') ? 'rForeArm' : bones.has('rArm') ? 'rArm' : null;
    if (armSlot) injectSocket(armSlot, 'RightHand', new THREE.Vector3(-0.72, -0.65, 0.22).normalize(), 0.22);
  }
  if (!bones.has('lFoot')) {
    const legSlot = bones.has('lShin') ? 'lShin' : bones.has('lThigh') ? 'lThigh' : null;
    if (legSlot) injectSocket(legSlot, 'LeftFoot', new THREE.Vector3(0, -0.96, 0.26).normalize(), 0.16);
  }
  if (!bones.has('rFoot')) {
    const legSlot = bones.has('rShin') ? 'rShin' : bones.has('rThigh') ? 'rThigh' : null;
    if (legSlot) injectSocket(legSlot, 'RightFoot', new THREE.Vector3(0, -0.96, 0.26).normalize(), 0.16);
  }

  if (injected) root.updateMatrixWorld(true);
  return injected;
}

function emptyPose(): PoseTarget {
  return {
    bodyOffsetY: 0,
    bodyOffsetZ: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    blendRate: 14,
    rotDeltas: {},
    aimDirs: {},
    kirbyWandAngle: 0,
    kirbyWandTilt: 0,
    kirbyStarScale: 1,
    strikeSlot: null,
    trailActive: false,
    trailWidth: 0.28,
    propKind: null,
    propHand: 'right',
    propScale: 1,
    propSwingPitch: 0,
    propSwingYaw: 0,
    offhandPropKind: null,
    offhandPropHand: 'left',
    offhandPropScale: 1,
    offhandPropSwingPitch: 0,
    offhandPropSwingYaw: 0,
    allowNativeRunClip: false,
    slashCue: null,
    extraSlashCue: null,
    afterimage: false,
    jawOpen: 0,
    snapWindow: undefined,
  };
}

function wrapAngleRad(a: number): number {
  const twoPi = Math.PI * 2;
  let r = a % twoPi;
  if (r > Math.PI) r -= twoPi;
  if (r < -Math.PI) r += twoPi;
  return r;
}

/**
 * Unconditionally stable implicit damped harmonic spring (never explodes at large dt).
 */
function stepImplicitSpring(
  cur: number,
  vel: number,
  target: number,
  omega: number,
  zeta: number,
  dt: number,
): [number, number] {
  const denom = 1 + 2 * zeta * omega * dt + omega * omega * dt * dt;
  const nextVel = (vel + omega * omega * dt * (target - cur)) / denom;
  const nextCur = cur + dt * nextVel;
  return [nextCur, nextVel];
}

// Proximal-to-distal kinetic chain multipliers: core leads, extremities whip last!
const SLOT_CHAIN_SPEED: Record<CombatBoneSlot, number> = {
  hips: 1.24,
  spine: 1.16,
  chest: 1.1,
  head: 0.96,
  lEar: 0.78,
  rEar: 0.78,
  lShoulder: 1.06,
  rShoulder: 1.06,
  lArm: 1.0,
  rArm: 1.0,
  lForeArm: 0.9,
  rForeArm: 0.9,
  lHand: 0.84,
  rHand: 0.84,
  lThigh: 1.04,
  rThigh: 1.04,
  lShin: 0.92,
  rShin: 0.92,
  lFoot: 0.86,
  rFoot: 0.86,
  tail1: 0.84,
  tail2: 0.78,
  tail3: 0.74,
};

const DISTAL_WHIP_SLOTS = new Set<CombatBoneSlot>([
  'lForeArm',
  'rForeArm',
  'lHand',
  'rHand',
  'lShin',
  'rShin',
  'lFoot',
  'rFoot',
  'tail1',
  'tail2',
  'tail3',
]);

function blendPoses(idlePose: PoseTarget, runPose: PoseTarget, w: number, out: PoseTarget): void {
  out.bodyOffsetY = THREE.MathUtils.lerp(idlePose.bodyOffsetY, runPose.bodyOffsetY, w);
  out.bodyOffsetZ = THREE.MathUtils.lerp(idlePose.bodyOffsetZ, runPose.bodyOffsetZ, w);
  out.bodyPitch = THREE.MathUtils.lerp(idlePose.bodyPitch, runPose.bodyPitch, w);
  out.bodyRoll = THREE.MathUtils.lerp(idlePose.bodyRoll, runPose.bodyRoll, w);
  out.bodyYaw = THREE.MathUtils.lerp(idlePose.bodyYaw, runPose.bodyYaw, w);
  out.scaleX = THREE.MathUtils.lerp(idlePose.scaleX, runPose.scaleX, w);
  out.scaleY = THREE.MathUtils.lerp(idlePose.scaleY, runPose.scaleY, w);
  out.scaleZ = THREE.MathUtils.lerp(idlePose.scaleZ, runPose.scaleZ, w);
  out.blendRate = THREE.MathUtils.lerp(idlePose.blendRate, runPose.blendRate, w);
  out.jawOpen = THREE.MathUtils.lerp(idlePose.jawOpen ?? 0, runPose.jawOpen ?? 0, w);
  out.kirbyWandAngle = THREE.MathUtils.lerp(idlePose.kirbyWandAngle, runPose.kirbyWandAngle, w);
  out.kirbyWandTilt = THREE.MathUtils.lerp(idlePose.kirbyWandTilt, runPose.kirbyWandTilt, w);
  out.kirbyStarScale = THREE.MathUtils.lerp(idlePose.kirbyStarScale, runPose.kirbyStarScale, w);

  // Adopt props once running past gentle threshold
  const srcProp = w >= 0.35 ? runPose : idlePose;
  out.propKind = srcProp.propKind;
  out.propHand = srcProp.propHand;
  out.propTint = srcProp.propTint;
  out.propScale = THREE.MathUtils.lerp(idlePose.propScale, runPose.propScale, w);
  out.propSwingPitch = THREE.MathUtils.lerp(idlePose.propSwingPitch, runPose.propSwingPitch, w);
  out.propSwingYaw = THREE.MathUtils.lerp(idlePose.propSwingYaw, runPose.propSwingYaw, w);
  out.offhandPropKind = srcProp.offhandPropKind;
  out.offhandPropHand = srcProp.offhandPropHand;
  out.offhandPropTint = srcProp.offhandPropTint;
  out.offhandPropScale = THREE.MathUtils.lerp(idlePose.offhandPropScale ?? 1, runPose.offhandPropScale ?? 1, w);
  out.offhandPropSwingPitch = THREE.MathUtils.lerp(idlePose.offhandPropSwingPitch ?? 0, runPose.offhandPropSwingPitch ?? 0, w);
  out.offhandPropSwingYaw = THREE.MathUtils.lerp(idlePose.offhandPropSwingYaw ?? 0, runPose.offhandPropSwingYaw ?? 0, w);
  out.lHandPose = srcProp.lHandPose;
  out.rHandPose = srcProp.rHandPose;
  out.allowNativeRunClip = runPose.allowNativeRunClip && w > 0.65;

  const aimKeys = new Set<CombatBoneSlot>([
    ...(Object.keys(idlePose.aimDirs) as CombatBoneSlot[]),
    ...(Object.keys(runPose.aimDirs) as CombatBoneSlot[]),
  ]);
  for (const k of aimKeys) {
    const a = idlePose.aimDirs[k];
    const b = runPose.aimDirs[k];
    if (a && b) {
      out.aimDirs[k] = a.clone().lerp(b, w).normalize();
    } else if (a) {
      out.aimDirs[k] = a.clone();
    } else if (b) {
      out.aimDirs[k] = b.clone();
    }
  }

  const rotKeys = new Set<CombatBoneSlot>([
    ...(Object.keys(idlePose.rotDeltas) as CombatBoneSlot[]),
    ...(Object.keys(runPose.rotDeltas) as CombatBoneSlot[]),
  ]);
  for (const k of rotKeys) {
    const a = idlePose.rotDeltas[k] ?? IDENTITY_QUAT;
    const b = runPose.rotDeltas[k] ?? IDENTITY_QUAT;
    out.rotDeltas[k] = a.clone().slerp(b, w);
  }
}

function estimateActionDurationMs(
  action: string,
  actionTicks: number,
  comboStep: number,
): number {
  if (actionTicks > 0) return Math.max(180, Math.min(1800, actionTicks * 50));
  if (action === 'ATTACK') return comboStep >= 3 ? 420 : 280;
  if (action === 'ULTIMATE') return 900;
  if (action === 'SKILL_1' || action === 'SKILL_2') return 480;
  if (action === 'DASH') return 260;
  if (action === 'STUN') return 320;
  return 360;
}

const V_WIDE_L = dir(0.92, 0.25, -0.28);
const V_WIDE_R = dir(-0.92, 0.25, -0.28);
const V_UP_OUT_L = dir(0.75, 0.66, 0.08);
const V_UP_OUT_R = dir(-0.75, 0.66, 0.08);

export class SoloArenaFighterAnimator {
  readonly rig: CharacterRig;
  readonly fighterCode: string;
  readonly moveset: CharacterMoveset;
  readonly bones: Map<CombatBoneSlot, CombatBoneData>;
  readonly secondaryBones: SecondarySpringBone[];
  readonly facialBones: FacialMicroBone[];
  readonly fingerBones: FingerBoneEntry[];
  readonly isRigged: boolean;
  readonly isAutoRigged: boolean;
  readonly isStubbyMascot: boolean;
  readonly limbReachFactor: number;
  readonly hasReliableRunClip: boolean;
  readonly propController: FighterPropController;

  private boneParents = new Map<CombatBoneSlot, CombatBoneSlot | null>();
  private currentBoneQuats = new Map<CombatBoneSlot, THREE.Quaternion>();
  private materials: CachedMaterial[] = [];
  private kirbyStar: SubmeshRest | null = null;
  private kirbyWand: SubmeshRest | null = null;
  private kirbyEyes: { obj: THREE.Object3D; restScale: THREE.Vector3 } | null = null;
  private kirbyMouth: { obj: THREE.Object3D; restScale: THREE.Vector3 } | null = null;

  private prevAction = 'IDLE';
  private prevComboStep = 0;
  private prevActionTicks = 0;
  private prevActionSeq = -1;
  private prevFacing = 1;
  private turnBankUntilMs = 0;
  private turnDir = 1;
  private prevY = 0;
  private prevVx = 0;
  private prevVy = 0;
  private prevYaw = 0;
  private locoPhase = 0;
  private velTiltPitch = 0;
  private actionStartMs = 0;
  private actionDurationMs = 300;
  private actionSeqId = 0;
  private firedSlashSeqId = -1;
  private pendingSlashCue: SlashArcCue | null = null;
  private pendingExtraSlashCue: SlashArcCue | null = null;
  private landingUntilMs = 0;
  private blockRecoilUntilMs = 0;
  private hitFlashUntilMs = 0;
  private hitFlashColor = new THREE.Color('#ffffff');
  private lastHitTier: HitReactTier = 'light';
  private koStartMs = 0;
  private mixerBlendWeight = 0;

  private curOffsetY = 0;
  private curOffsetZ = 0;
  private curPitch = 0;
  private curRoll = 0;
  private curYaw = 0;
  private curScaleX = 1;
  private curScaleY = 1;
  private curScaleZ = 1;

  private velOffsetY = 0;
  private velOffsetZ = 0;
  private velPitch = 0;
  private velRoll = 0;
  private velYaw = 0;
  private velScaleX = 0;
  private velScaleY = 0;
  private velScaleZ = 0;

  private lastStrikeSlot: PoseTarget['strikeSlot'] = null;
  private lastTrailActive = false;
  private lastTrailWidth = 0.28;
  private lastAccentHex = '#60a5fa';
  private lastSecondaryHex = '#ffffff';
  private lastPropHand: 'right' | 'left' = 'right';
  private lastPropKind: PoseTarget['propKind'] = null;
  private lastOffhandPropKind: PoseTarget['offhandPropKind'] = null;
  private lastHitstopShake = 0;
  private lastAfterimage = false;
  private lastJawOpen = 0;

  constructor(rig: CharacterRig, fighterCode: string) {
    this.rig = rig;
    this.fighterCode = fighterCode;
    this.moveset = getCharacterMoveset(fighterCode);
    this.isStubbyMascot = STUBBY_MASCOT_CODES.has(fighterCode);
    this.limbReachFactor = this.isStubbyMascot ? 0.82 : 1.0;
    this.propController = new FighterPropController(rig.root);

    // Never play Pikachu's 'Impactrueno' clip during Idle/Run/Crouch!
    this.hasReliableRunClip =
      Boolean(rig.mixer && rig.hasDedicatedRunClip && fighterCode !== 'skin_pikachu');

    if (fighterCode === 'skin_pikachu') {
      if (rig.mixer) {
        rig.mixer.stopAllAction();
        rig.activeAction = null;
      }
      const pikachuRoot = rig.model.getObjectByName('Pikachu_46');
      if (pikachuRoot) {
        pikachuRoot.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
      }
      rig.model.updateMatrixWorld(true);
    }

    const savedPos = rig.root.position.clone();
    const savedRot = rig.root.rotation.clone();
    const savedScale = rig.root.scale.clone();
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.root.scale.set(1, 1, 1);

    let initialBones = discoverCombatBones(rig.model);
    let didAutoRig = false;
    if (initialBones.size < 4 && (fighterCode === 'skin_kirby' || fighterCode === 'skin_snorlax')) {
      const ar = autoRigStaticFighter(
        rig.model,
        fighterCode,
        rig.disposeSkeletons,
        rig.ownedGeometries,
      );
      if (ar.rigged) {
        didAutoRig = true;
        if (ar.kirbyEyes) {
          this.kirbyEyes = { obj: ar.kirbyEyes, restScale: ar.kirbyEyes.scale.clone() };
        }
        if (ar.kirbyMouth) {
          this.kirbyMouth = { obj: ar.kirbyMouth, restScale: ar.kirbyMouth.scale.clone() };
        }
        initialBones = discoverCombatBones(rig.model);
      }
    }
    this.isAutoRigged = didAutoRig;

    // Inject virtual hand/foot sockets onto rigs missing wrist or ankle joints (Sakura, Chiikawa)
    if (initialBones.size >= 4 && ensureVirtualTipSockets(rig.model, initialBones)) {
      initialBones = discoverCombatBones(rig.model);
    }

    this.bones = initialBones;
    this.secondaryBones = discoverSecondaryBones(rig.model);
    this.facialBones = discoverFacialBones(rig.model);
    this.fingerBones = discoverFingerBones(rig.model);
    this.isRigged = this.bones.size >= 4;

    const boneObjToSlot = new Map<THREE.Object3D, CombatBoneSlot>();
    for (const [slot, data] of this.bones) {
      boneObjToSlot.set(data.bone, slot);
      this.currentBoneQuats.set(slot, data.restLocalQuat.clone());
    }
    for (const [slot, data] of this.bones) {
      let cur = data.bone.parent;
      let ancestorSlot: CombatBoneSlot | null = null;
      while (cur && cur !== rig.model) {
        const hit = boneObjToSlot.get(cur);
        if (hit) {
          ancestorSlot = hit;
          break;
        }
        cur = cur.parent;
      }
      this.boneParents.set(slot, ancestorSlot);
    }

    if (fighterCode === 'skin_kirby' || !this.isRigged) {
      rig.model.traverse((obj) => {
        if (obj.name === 'Star') {
          this.kirbyStar = {
            obj,
            restPos: obj.position.clone(),
            restQuat: obj.quaternion.clone(),
            restScale: obj.scale.clone(),
          };
        } else if (obj.name === '柱体') {
          this.kirbyWand = {
            obj,
            restPos: obj.position.clone(),
            restQuat: obj.quaternion.clone(),
            restScale: obj.scale.clone(),
          };
        } else if (!this.kirbyEyes && obj.name === 'Object_5') {
          this.kirbyEyes = { obj, restScale: obj.scale.clone() };
        } else if (!this.kirbyMouth && obj.name === 'Object_9') {
          this.kirbyMouth = { obj, restScale: obj.scale.clone() };
        }
      });
    }

    // Hide baked static hand attachments (student, witch, astronaut, cat_kid, santa)
    // so they never clip through sculpted 3D combat props or punching fists.
    // Keep attach-hands-mesh (gloves) and attach-back-mesh (oxygen pack) visible.
    rig.model.traverse((obj) => {
      if (obj.name === 'attach-lefthand-mesh' || obj.name === 'attach-righthand-mesh') {
        obj.visible = false;
      }
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          this.materials.push({
            mat: m,
            baseEmissive: m.emissive.clone(),
            baseEmissiveIntensity: m.emissiveIntensity,
          });
        }
      }
    });

    rig.root.position.copy(savedPos);
    rig.root.rotation.copy(savedRot);
    rig.root.scale.copy(savedScale);
    rig.root.updateMatrixWorld(true);
  }

  get activePropKind() {
    return this.lastPropKind;
  }

  get activeOffhandPropKind() {
    return this.lastOffhandPropKind;
  }

  get vfxSignature(): SignatureVfxFlavor {
    return this.moveset.vfxSignature;
  }

  get heavyFootsteps(): boolean {
    return Boolean(this.moveset.heavyFootsteps);
  }

  triggerHitFlash(colorHex = '#ffffff', durationMs = 115) {
    this.hitFlashUntilMs = performance.now() + durationMs;
    this.hitFlashColor.set(colorHex);
    this.lastHitstopShake = 0.042;
  }

  triggerHitReact(tier: HitReactTier) {
    this.lastHitTier = tier;
    if (tier === 'crit') {
      this.lastHitstopShake = 0.068;
    } else if (tier === 'launch' || tier === 'heavy') {
      this.lastHitstopShake = 0.052;
    }
    // Kick secondary spring bones backward on impact
    const impulse = tier === 'crit' ? 6.5 : tier === 'heavy' || tier === 'launch' ? 4.8 : 2.6;
    for (const sb of this.secondaryBones) {
      if (sb.kind === 'jaw') continue;
      sb.velX -= impulse * sb.gain * 2.5;
    }
  }

  triggerBlockRecoil(durationMs = 150) {
    this.blockRecoilUntilMs = performance.now() + durationMs;
  }

  /** One-shot crescent slash arc cue emitted once per attack/skill action instance. */
  consumeSlashCue(): SlashArcCue | null {
    if (!this.pendingSlashCue) return null;
    const cue = this.pendingSlashCue;
    this.pendingSlashCue = null;
    return cue;
  }

  /** Optional paired extra slash cue (for twin-claw X-slashes & multi-hit finishers). */
  consumeExtraSlashCue(): SlashArcCue | null {
    if (!this.pendingExtraSlashCue) return null;
    const cue = this.pendingExtraSlashCue;
    this.pendingExtraSlashCue = null;
    return cue;
  }

  wantsAfterimage(): boolean {
    return this.lastAfterimage;
  }

  getActiveStrikeWorldPos(out = new THREE.Vector3()): StrikeAnchorResult {
    if (!this.lastTrailActive || !this.lastStrikeSlot) {
      return { worldPos: out, active: false, accentHex: this.lastAccentHex, width: this.lastTrailWidth };
    }

    if (this.lastStrikeSlot === 'prop_tip' && this.propController.getTipWorldPos(out)) {
      return { worldPos: out, active: true, accentHex: this.lastAccentHex, width: this.lastTrailWidth };
    }

    if (this.lastStrikeSlot === 'kirby_star' && this.kirbyStar) {
      this.kirbyStar.obj.getWorldPosition(out);
      return { worldPos: out, active: true, accentHex: this.lastAccentHex, width: this.lastTrailWidth };
    }

    const slotToFetch = this.lastStrikeSlot === 'prop_tip'
      ? (this.lastPropHand === 'left' ? 'lHand' : 'rHand')
      : (this.lastStrikeSlot as CombatBoneSlot);
    const boneData = this.bones.get(slotToFetch);
    if (boneData) {
      boneData.bone.getWorldPosition(out);
      return { worldPos: out, active: true, accentHex: this.lastAccentHex, width: this.lastTrailWidth };
    }

    this.rig.model.getWorldPosition(out);
    out.y += this.rig.boundsHeight * 0.56;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.rig.root.getWorldQuaternion(_tmpQuatA));
    out.addScaledVector(forward, 0.72);
    return { worldPos: out, active: true, accentHex: this.lastAccentHex, width: this.lastTrailWidth };
  }

  /** Paired tip+base world coordinates for true wide weapon/limb smear ribbons. */
  getDualTrailWorldPos(
    tipOut = new THREE.Vector3(),
    baseOut = new THREE.Vector3(),
  ): DualTrailAnchorResult {
    const primary = this.getActiveStrikeWorldPos(tipOut);
    if (!primary.active) {
      return { ...primary, baseWorldPos: baseOut, hasBase: false, secondaryHex: this.lastSecondaryHex };
    }

    if (this.lastStrikeSlot === 'prop_tip' && this.propController.getBaseWorldPos(baseOut)) {
      return { ...primary, baseWorldPos: baseOut, hasBase: true, secondaryHex: this.lastSecondaryHex };
    }

    if (this.lastStrikeSlot === 'kirby_star' && this.kirbyWand) {
      this.kirbyWand.obj.getWorldPosition(baseOut);
      return { ...primary, baseWorldPos: baseOut, hasBase: true, secondaryHex: this.lastSecondaryHex };
    }

    const pairMap: Partial<Record<CombatBoneSlot, CombatBoneSlot>> = {
      lHand: 'lForeArm',
      rHand: 'rForeArm',
      lFoot: 'lShin',
      rFoot: 'rShin',
      tail3: 'tail1',
    };
    const baseSlot = this.lastStrikeSlot && this.lastStrikeSlot !== 'prop_tip' && this.lastStrikeSlot !== 'kirby_star'
      ? pairMap[this.lastStrikeSlot]
      : undefined;
    if (baseSlot) {
      const b = this.bones.get(baseSlot);
      if (b) {
        b.bone.getWorldPosition(baseOut);
        return { ...primary, baseWorldPos: baseOut, hasBase: true, secondaryHex: this.lastSecondaryHex };
      }
    }

    return { ...primary, baseWorldPos: baseOut, hasBase: false, secondaryHex: this.lastSecondaryHex };
  }

  private buildPoseTarget(
    input: FighterAnimatorUpdateInput,
  ): { pose: PoseTarget; useMixerRun: boolean } {
    const { fighter: f, nowMs, elapsedSec, isWinner, isLoser, isIntro, reducedMotion } = input;
    const pose = emptyPose();
    const h = this.rig.boundsHeight;
    const t = reducedMotion ? 0 : elapsedSec;

    const fSeq = f.actionSeq ?? 0;
    const actionChanged = fSeq > 0
      ? fSeq !== this.prevActionSeq || f.action !== this.prevAction
      : (
          f.action !== this.prevAction ||
          (f.action === 'ATTACK' && f.comboStep !== this.prevComboStep) ||
          (f.action !== 'IDLE' && f.actionTicks > this.prevActionTicks + 1)
        );

    if (actionChanged) {
      // Prevent multi-revolution spins (Rollout, Iron Tail, Tornado) from unwinding backward!
      this.curPitch = wrapAngleRad(this.curPitch);
      this.curYaw = wrapAngleRad(this.curYaw);
      this.curRoll = wrapAngleRad(this.curRoll);
      this.actionStartMs = nowMs;
      this.actionSeqId += 1;
      this.pendingSlashCue = null;
      this.pendingExtraSlashCue = null;
      const totalTicks = f.actionTotalTicks && f.actionTotalTicks > 0 ? f.actionTotalTicks : f.actionTicks;
      this.actionDurationMs = estimateActionDurationMs(f.action, totalTicks, f.comboStep);
      if (f.action === 'KO') {
        this.koStartMs = nowMs;
      }
      if (f.action === 'IDLE') {
        this.lastHitTier = 'light';
      }
    }

    if (this.prevY > 0.12 && f.y <= 0.05) {
      this.landingUntilMs = nowMs + 145;
    }

    if (f.facing !== this.prevFacing && !reducedMotion && f.action === 'IDLE' && f.y <= 0.05) {
      this.turnBankUntilMs = nowMs + 190;
      this.turnDir = f.facing > this.prevFacing ? 1 : -1;
    }

    this.prevAction = f.action;
    this.prevComboStep = f.comboStep;
    this.prevActionTicks = f.actionTicks;
    this.prevActionSeq = fSeq;
    this.prevFacing = f.facing;
    this.prevY = f.y;

    const p = THREE.MathUtils.clamp((nowMs - this.actionStartMs) / Math.max(120, this.actionDurationMs), 0, 1);
    const k = strikeCurve(p);
    const isCrouching = f.blocking && f.action === 'IDLE' && f.y <= 0.05;
    const isAirborne = f.y > 0.12;
    const isMoving = Math.abs(f.vx) > 0.04;
    const moveSpeedRatio = THREE.MathUtils.clamp(Math.abs(f.vx) / Math.max(0.14, input.spec.moveSpeed), 0, 1.5);
    const isBackstepping = isMoving && f.vx * f.facing < -0.02;
    if (isMoving && !reducedMotion) {
      const rate = (Math.abs(f.vx) * 2.8 + 0.42) * 14 * (isBackstepping ? -0.82 : 1);
      this.locoPhase += rate * THREE.MathUtils.clamp(input.dt, 0.001, 0.05);
    }
    const blockRecoil = nowMs < this.blockRecoilUntilMs
      ? (this.blockRecoilUntilMs - nowMs) / 150
      : 0;

    const ctx: PoseBuilderContext = {
      p,
      k,
      t,
      h,
      active: activeWindowWeight(p, 0.22, 0.68) > 0,
      isRigged: this.isRigged,
      reducedMotion,
      hasTail: this.bones.has('tail1'),
      hasEars: this.bones.has('lEar') || this.bones.has('rEar'),
      hasHand: (slot) => this.bones.has(slot),
      isAirborne,
      vy: f.vy,
      vx: f.vx,
      moveSpeedRatio,
      isBackstepping,
      locoPhase: reducedMotion ? 0 : this.locoPhase,
      blockRecoil,
      isIntro,
      hasReliableRunClip: this.hasReliableRunClip,
    };

    // 1. 3-Stage KO Knockdown: launch arch -> ground bounce -> relaxed settle
    if (f.action === 'KO' || (isLoser && f.hp <= 0)) {
      const koP = reducedMotion ? 1 : THREE.MathUtils.clamp((nowMs - this.koStartMs) / 620, 0, 1);
      if (koP < 0.46) {
        const u = koP / 0.46;
        const arch = Math.sin(u * Math.PI);
        pose.bodyPitch = -1.46 * (u * u);
        pose.bodyOffsetY = h * 0.24 * arch + h * 0.16 * u;
        pose.bodyOffsetZ = -0.34 * u;
        pose.aimDirs.lArm = V_UP_OUT_L;
        pose.aimDirs.rArm = V_UP_OUT_R;
        pose.aimDirs.lThigh = dir(0.24, -0.58, 0.78);
        pose.aimDirs.rThigh = dir(-0.24, -0.78, 0.58);
      } else if (koP < 0.74) {
        const u = (koP - 0.46) / 0.28;
        const hop = Math.sin(u * Math.PI);
        const sq = Math.max(0, 1 - u * 1.45);
        pose.bodyPitch = -1.46 + hop * 0.16;
        pose.bodyOffsetY = h * 0.16 + h * 0.1 * hop;
        pose.bodyOffsetZ = -0.34 - 0.08 * u;
        pose.scaleY = 1 - 0.14 * sq;
        pose.scaleX = 1 + 0.12 * sq;
        pose.scaleZ = 1 + 0.08 * sq;
        pose.aimDirs.lArm = V_WIDE_L;
        pose.aimDirs.rArm = V_WIDE_R;
        pose.aimDirs.lThigh = dir(0.24, -0.92, 0.28);
        pose.aimDirs.rThigh = dir(-0.24, -0.92, 0.1);
      } else {
        pose.bodyPitch = -1.5;
        pose.bodyOffsetY = h * 0.15;
        pose.bodyOffsetZ = -0.42;
        pose.aimDirs.lArm = V_WIDE_L;
        pose.aimDirs.rArm = V_WIDE_R;
        pose.aimDirs.lForeArm = V_WIDE_L;
        pose.aimDirs.rForeArm = V_WIDE_R;
        pose.aimDirs.lThigh = dir(0.24, -0.95, 0.2);
        pose.aimDirs.rThigh = dir(-0.24, -0.95, -0.1);
      }
      pose.blendRate = 20;
      return { pose, useMixerRun: false };
    }

    // 2. Round Intro battle-ready flourish
    if (isIntro && f.action === 'IDLE' && !isAirborne) {
      if (this.moveset.intro) {
        this.moveset.intro(ctx, pose);
      } else {
        // Equip signature idle prop first so swordsmen/mages flourish with their real weapon
        this.moveset.idle(ctx, pose);
        applyArchetypeIntroFlourish(input.spec.archetype, ctx, pose);
      }
      return { pose, useMixerRun: false };
    }

    // 3. Victory celebration
    if (isWinner && f.action === 'IDLE' && !isAirborne) {
      this.moveset.victory(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 4. Stun / 3-Phase Multi-Tier Hit Recoil (impact snap -> stagger -> recovery brace)
    if (f.action === 'STUN') {
      const flutter = reducedMotion ? 0 : Math.sin(t * 36) * 0.08;
      const tier = isAirborne ? 'launch' : this.lastHitTier;
      const impactW = p < 0.22 ? Math.sin((p / 0.22) * Math.PI * 0.5) : 1;
      const recU = p >= 0.62 ? THREE.MathUtils.smoothstep(p, 0.62, 1.0) : 0;
      const brace = 1 - recU * 0.62;
      if (tier === 'launch' || tier === 'crit') {
        pose.bodyPitch = (-0.84 * impactW + flutter * 0.6) * brace;
        pose.bodyOffsetZ = -0.34 * impactW * brace;
        pose.bodyOffsetY = 0.09 * h * impactW * brace;
        pose.bodyYaw = (Math.sin(t * 22) * 0.24) * brace;
        pose.scaleY = THREE.MathUtils.lerp(1, 0.9, impactW * brace);
        pose.scaleX = THREE.MathUtils.lerp(1, 1.09, impactW * brace);
        pose.scaleZ = THREE.MathUtils.lerp(1, 1.09, impactW * brace);
        pose.jawOpen = 0.85 * brace;
        pose.rotDeltas.spine = charEuler(-0.36 * impactW * brace, 0, 0, new THREE.Quaternion());
        pose.rotDeltas.head = charEuler(-0.48 * impactW * brace, 0, 0, new THREE.Quaternion());
        pose.aimDirs.lArm = V_UP_OUT_L;
        pose.aimDirs.rArm = V_UP_OUT_R;
        pose.aimDirs.lThigh = dir(0.24, -0.45, 0.86);
        pose.aimDirs.rThigh = dir(-0.24, -0.78, 0.58);
      } else if (tier === 'heavy') {
        pose.bodyPitch = (-0.5 * impactW + flutter) * brace;
        pose.bodyOffsetZ = -0.26 * impactW * brace;
        pose.bodyYaw = (-0.18 + Math.sin(t * 28) * 0.1) * brace;
        pose.scaleY = THREE.MathUtils.lerp(1, 0.92, impactW * brace);
        pose.scaleX = THREE.MathUtils.lerp(1, 1.07, impactW * brace);
        pose.scaleZ = THREE.MathUtils.lerp(1, 1.07, impactW * brace);
        pose.jawOpen = 0.62 * brace;
        pose.rotDeltas.spine = charEuler(-0.32 * impactW * brace, 0.12 * brace, 0, new THREE.Quaternion());
        pose.rotDeltas.head = charEuler(-0.42 * impactW * brace, -0.1 * brace, 0, new THREE.Quaternion());
        pose.aimDirs.lArm = V_WIDE_L;
        pose.aimDirs.rArm = V_WIDE_R;
        pose.aimDirs.lForeArm = V_UP_OUT_L;
        pose.aimDirs.rForeArm = V_UP_OUT_R;
        pose.aimDirs.lThigh = dir(0.18, -0.76, 0.62);
        pose.aimDirs.rThigh = dir(-0.18, -0.82, -0.46);
      } else {
        const recoil = (reducedMotion ? 0.78 : 0.74 * impactW + flutter) * brace;
        pose.bodyPitch = -0.28 * recoil;
        pose.bodyOffsetZ = -0.14 * recoil;
        pose.bodyYaw = 0.14 * recoil;
        pose.scaleY = 1 - 0.04 * recoil;
        pose.scaleX = 1 + 0.03 * recoil;
        pose.jawOpen = 0.3 * brace;
        pose.rotDeltas.spine = charEuler(-0.18 * recoil, 0, 0, new THREE.Quaternion());
        pose.rotDeltas.head = charEuler(-0.32 * recoil, 0, 0, new THREE.Quaternion());
        pose.aimDirs.lArm = V_WIDE_L;
        pose.aimDirs.rArm = V_WIDE_R;
        pose.aimDirs.lForeArm = V_UP_OUT_L;
        pose.aimDirs.rForeArm = V_UP_OUT_R;
        pose.aimDirs.lThigh = dir(0.16, -0.86, 0.48);
        pose.aimDirs.rThigh = dir(-0.16, -0.86, -0.34);
      }
      pose.blendRate = 38;
      return { pose, useMixerRun: false };
    }

    // 4. Ultimate
    if (f.action === 'ULTIMATE') {
      this.moveset.ultimate(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 5. Skill 1 / Skill 2
    if (f.action === 'SKILL_1' || f.action === 'SKILL_2') {
      const slot = f.actionSkillSlot ?? f.action;
      if (slot === 'SKILL_2') this.moveset.skill2(ctx, pose);
      else this.moveset.skill1(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 6. Normal 3-hit Combo (with universal Smash-style 3-hit aerial combos!)
    if (f.action === 'ATTACK') {
      const step = f.comboStep >= 3 ? 3 : f.comboStep === 2 ? 2 : 1;
      if (step === 1) this.moveset.combo1(ctx, pose);
      else if (step === 2) this.moveset.combo2(ctx, pose);
      else this.moveset.combo3(ctx, pose);
      if (isAirborne && step >= 2) {
        applyAerialComboPose(ctx, pose, step, input.spec.archetype);
      }
      return { pose, useMixerRun: false };
    }

    // 7. Dash
    if (f.action === 'DASH') {
      this.moveset.dash(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 8. Crouch + Guard
    if (isCrouching) {
      this.moveset.crouch(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 9. Airborne Jump / Fall
    if (isAirborne) {
      this.moveset.jump(ctx, pose);
      return { pose, useMixerRun: false };
    }

    // 10. Continuous IDLE <-> RUN Pose Cross-Blending + Turn-Around Pivot Banking
    const locoWeight = THREE.MathUtils.smoothstep(moveSpeedRatio, 0.02, 0.48);
    let useMixerRun = false;
    if (locoWeight >= 0.999) {
      this.moveset.run(ctx, pose);
      useMixerRun = pose.allowNativeRunClip && this.hasReliableRunClip;
    } else if (locoWeight <= 0.001) {
      this.moveset.idle(ctx, pose);
    } else {
      const idlePose = emptyPose();
      const runPose = emptyPose();
      this.moveset.idle(ctx, idlePose);
      this.moveset.run(ctx, runPose);
      blendPoses(idlePose, runPose, locoWeight, pose);
      useMixerRun = pose.allowNativeRunClip && this.hasReliableRunClip;
    }

    // Direction-flip pivot bank so reversals feel grounded & snappy
    if (nowMs < this.turnBankUntilMs && !reducedMotion) {
      const tp = 1 - (this.turnBankUntilMs - nowMs) / 190;
      const turnSin = Math.sin(tp * Math.PI);
      pose.bodyOffsetY -= 0.035 * h * turnSin;
      pose.bodyRoll += 0.11 * turnSin * this.turnDir;
      pose.bodyYaw += 0.18 * turnSin * this.turnDir;
    }

    // Landing squash overlay
    if (nowMs < this.landingUntilMs && !reducedMotion) {
      const lp = 1 - (this.landingUntilMs - nowMs) / 145;
      const squash = Math.sin(lp * Math.PI);
      pose.scaleY *= 1 - 0.14 * squash;
      pose.scaleX *= 1 + 0.1 * squash;
      pose.scaleZ *= 1 + 0.1 * squash;
      pose.bodyOffsetY -= 0.06 * h * squash;
    }
    return { pose, useMixerRun };
  }

  update(input: FighterAnimatorUpdateInput) {
    const { fighter: f, spec, dt, nowMs, hitstopFrozen, reducedMotion } = input;
    this.lastAccentHex = spec.accentHex;
    this.lastSecondaryHex = spec.secondaryHex;

    if (this.materials.length > 0) {
      if (nowMs < this.hitFlashUntilMs) {
        const flashW = THREE.MathUtils.clamp((this.hitFlashUntilMs - nowMs) / 115, 0, 1);
        for (const m of this.materials) {
          m.mat.emissive.copy(m.baseEmissive).lerp(this.hitFlashColor, flashW * 0.85);
          m.mat.emissiveIntensity = m.baseEmissiveIntensity + flashW * 1.45;
        }
      } else {
        for (const m of this.materials) {
          m.mat.emissive.copy(m.baseEmissive);
          m.mat.emissiveIntensity = m.baseEmissiveIntensity;
        }
      }
    }

    if (hitstopFrozen) {
      if (this.lastHitstopShake > 0.002 && !reducedMotion) {
        this.rig.model.position.z = this.curOffsetZ + Math.sin(nowMs * 1.35) * this.lastHitstopShake;
        this.rig.model.rotation.y = this.rig.baseModelYaw + this.curYaw + Math.cos(nowMs * 1.7) * this.lastHitstopShake * 0.8;
        this.lastHitstopShake *= 0.84;
      }
      return;
    }

    const { pose, useMixerRun } = this.buildPoseTarget(input);
    this.lastStrikeSlot = pose.strikeSlot;
    this.lastTrailActive = pose.trailActive;
    this.lastTrailWidth = pose.trailWidth;
    this.lastPropHand = pose.propHand;
    this.lastPropKind = pose.propKind;
    this.lastOffhandPropKind = pose.offhandPropKind ?? null;
    this.lastAfterimage = Boolean(pose.afterimage) && !reducedMotion;
    this.lastJawOpen = THREE.MathUtils.clamp(pose.jawOpen ?? 0, 0, 1);

    // Emit one-shot crescent slash cue (+ optional extra paired cue) when attack enters strike apex
    const actionP = THREE.MathUtils.clamp(
      (nowMs - this.actionStartMs) / Math.max(120, this.actionDurationMs),
      0,
      1,
    );
    if (
      !reducedMotion &&
      (pose.slashCue || pose.extraSlashCue) &&
      this.firedSlashSeqId !== this.actionSeqId &&
      actionP >= (pose.slashCue?.triggerAt ?? pose.extraSlashCue?.triggerAt ?? 0.2)
    ) {
      this.firedSlashSeqId = this.actionSeqId;
      if (pose.slashCue) {
        this.pendingSlashCue = {
          ...pose.slashCue,
          color: pose.slashCue.color ?? spec.accentHex,
          secondary: pose.slashCue.secondary ?? spec.secondaryHex,
        };
      }
      if (pose.extraSlashCue) {
        this.pendingExtraSlashCue = {
          ...pose.extraSlashCue,
          color: pose.extraSlashCue.color ?? spec.accentHex,
          secondary: pose.extraSlashCue.secondary ?? spec.secondaryHex,
        };
      }
    }

    const clampedDt = THREE.MathUtils.clamp(dt, 0.001, 0.05);
    // Start/stop acceleration lean inertia for grounded movement
    const rawAccel = ((f.vx - this.prevVx) * f.facing) / Math.max(0.016, clampedDt);
    const targetTilt = f.action === 'IDLE' && f.y <= 0.05 && !reducedMotion
      ? THREE.MathUtils.clamp(rawAccel * 0.025, -0.14, 0.14)
      : 0;
    this.velTiltPitch += (targetTilt - this.velTiltPitch) * Math.min(1, 10 * clampedDt);

    // Boost interpolation speed sharply during snap window so punches/slashes snap crisply
    let effectiveBlendRate = pose.blendRate;
    const isStrikeAction =
      f.action === 'ATTACK' ||
      f.action === 'SKILL_1' ||
      f.action === 'SKILL_2' ||
      f.action === 'ULTIMATE';
    const inSnapWindow = Boolean(
      isStrikeAction && pose.snapWindow && actionP >= pose.snapWindow[0] && actionP <= pose.snapWindow[1],
    );
    if (inSnapWindow) {
      effectiveBlendRate = Math.max(effectiveBlendRate * 2.15, 62);
    }
    const alpha = reducedMotion
      ? 0.85
      : THREE.MathUtils.clamp(1 - Math.exp(-effectiveBlendRate * clampedDt), 0.05, 0.88);

    // Prevent standing rigged characters from sinking beneath the arena floor
    const clampedTargetOffsetY =
      this.isRigged && f.action !== 'KO'
        ? Math.max(-0.22 * this.rig.boundsHeight, pose.bodyOffsetY)
        : pose.bodyOffsetY;

    // Unconditionally stable implicit spring-damper body dynamics
    const omega = reducedMotion ? 90 : Math.max(28, effectiveBlendRate * 1.45);
    const zeta = reducedMotion ? 1.0 : (isStrikeAction ? 0.76 : 0.88);
    [this.curOffsetY, this.velOffsetY] = stepImplicitSpring(this.curOffsetY, this.velOffsetY, clampedTargetOffsetY, omega, zeta, clampedDt);
    [this.curOffsetZ, this.velOffsetZ] = stepImplicitSpring(this.curOffsetZ, this.velOffsetZ, pose.bodyOffsetZ, omega, zeta, clampedDt);
    [this.curPitch, this.velPitch] = stepImplicitSpring(this.curPitch, this.velPitch, pose.bodyPitch + this.velTiltPitch, omega, zeta, clampedDt);
    [this.curRoll, this.velRoll] = stepImplicitSpring(this.curRoll, this.velRoll, pose.bodyRoll, omega, zeta, clampedDt);
    [this.curYaw, this.velYaw] = stepImplicitSpring(this.curYaw, this.velYaw, pose.bodyYaw, omega, zeta, clampedDt);
    [this.curScaleX, this.velScaleX] = stepImplicitSpring(this.curScaleX, this.velScaleX, pose.scaleX, omega * 1.08, zeta, clampedDt);
    [this.curScaleY, this.velScaleY] = stepImplicitSpring(this.curScaleY, this.velScaleY, pose.scaleY, omega * 1.08, zeta, clampedDt);
    [this.curScaleZ, this.velScaleZ] = stepImplicitSpring(this.curScaleZ, this.velScaleZ, pose.scaleZ, omega * 1.08, zeta, clampedDt);

    this.rig.model.position.y = this.rig.baseModelY + this.curOffsetY;
    this.rig.model.position.z = this.curOffsetZ;
    this.rig.model.rotation.order = 'YXZ';
    this.rig.model.rotation.set(this.curPitch, this.rig.baseModelYaw + this.curYaw, this.curRoll);

    // Preserve baseline normalized model.scale — apply squash-stretch via rig.root!
    const baseScale = 1.06;
    this.rig.root.scale.set(
      baseScale * this.curScaleX,
      baseScale * this.curScaleY,
      baseScale * this.curScaleZ,
    );

    if (useMixerRun && this.rig.mixer) {
      const clip = this.rig.clips.get('run') ?? this.rig.clips.get('walk') ?? null;
      if (clip) {
        this.mixerBlendWeight = Math.min(1, this.mixerBlendWeight + clampedDt * 8);
        if (this.rig.activeAction !== clip) {
          this.rig.activeAction?.fadeOut(0.14);
          clip.reset().setEffectiveTimeScale(1.28).setEffectiveWeight(this.mixerBlendWeight).fadeIn(0.14).play();
          this.rig.activeAction = clip;
        } else {
          clip.setEffectiveWeight(this.mixerBlendWeight);
        }
        this.rig.mixer.update(reducedMotion ? 0 : clampedDt);
      }
      for (const [slot, data] of this.bones) {
        this.currentBoneQuats.get(slot)?.copy(data.bone.quaternion);
      }
      this.updateSecondarySprings(f.vx, f.vy, clampedDt, reducedMotion);
      this.updateFacialMicro(f.action, input.elapsedSec, reducedMotion);
      this.updateFingerPoses(pose, f.action, clampedDt);
      this.rig.root.updateMatrixWorld(true);
      this.syncProps(pose, clampedDt);
      return;
    }

    if (this.rig.mixer && this.rig.activeAction) {
      this.mixerBlendWeight = Math.max(0, this.mixerBlendWeight - clampedDt * 10);
      if (this.mixerBlendWeight <= 0.05) {
        this.rig.activeAction.stop();
        this.rig.activeAction = null;
        this.mixerBlendWeight = 0;
      } else {
        this.rig.activeAction.setEffectiveWeight(this.mixerBlendWeight);
        this.rig.mixer.update(reducedMotion ? 0 : clampedDt);
      }
    }

    // Pivot Kirby's Star head strictly around the wand shaft base and multiply restScale
    // (fixes the 5.4x-13.2x Star mesh explosion where restScale = 0.1854 was overwritten with 1.0..2.45).
    const qWandSwing = charEuler(pose.kirbyWandAngle, pose.kirbyWandTilt, 0, _tmpQuatA);
    if (this.kirbyWand) {
      this.kirbyWand.obj.quaternion.slerp(
        _tmpQuatB.copy(this.kirbyWand.restQuat).multiply(qWandSwing),
        alpha,
      );
      this.kirbyWand.obj.scale.copy(this.kirbyWand.restScale);
      this.kirbyWand.obj.visible = pose.kirbyStarScale > 0.05;
    }
    if (this.kirbyStar) {
      const starMul = THREE.MathUtils.clamp(pose.kirbyStarScale, 0.001, 1.35);
      const starVisible = pose.kirbyStarScale > 0.05;
      this.kirbyStar.obj.visible = starVisible;
      const targetS = this.kirbyStar.restPos.clone();
      if (this.kirbyWand) {
        const relOffset = _tmpVecA.copy(this.kirbyStar.restPos).sub(this.kirbyWand.restPos);
        relOffset.applyQuaternion(qWandSwing);
        targetS.copy(this.kirbyWand.restPos).add(relOffset);
      }
      this.kirbyStar.obj.position.lerp(targetS, alpha);
      this.kirbyStar.obj.quaternion.slerp(
        _tmpQuatB.copy(this.kirbyStar.restQuat).multiply(qWandSwing),
        alpha,
      );
      _tmpVecB.copy(this.kirbyStar.restScale).multiplyScalar(starMul);
      this.kirbyStar.obj.scale.lerp(_tmpVecB, alpha);
    }

    // Automatic Clavicle (Shoulder), Wrist (Hand), & Ankle (Foot) coupling
    if (this.bones.has('lShoulder') && pose.aimDirs.lArm && !pose.rotDeltas.lShoulder && !pose.aimDirs.lShoulder) {
      const lift = THREE.MathUtils.clamp((pose.aimDirs.lArm.y + 0.25) * 0.22, -0.08, 0.24);
      const protract = THREE.MathUtils.clamp((pose.aimDirs.lArm.z - 0.35) * 0.24, -0.14, 0.22);
      pose.rotDeltas.lShoulder = charEuler(0, -protract, lift, new THREE.Quaternion());
    }
    if (this.bones.has('rShoulder') && pose.aimDirs.rArm && !pose.rotDeltas.rShoulder && !pose.aimDirs.rShoulder) {
      const lift = THREE.MathUtils.clamp((pose.aimDirs.rArm.y + 0.25) * 0.22, -0.08, 0.24);
      const protract = THREE.MathUtils.clamp((pose.aimDirs.rArm.z - 0.35) * 0.24, -0.14, 0.22);
      pose.rotDeltas.rShoulder = charEuler(0, protract, -lift, new THREE.Quaternion());
    }
    if (this.bones.has('lFoot') && !pose.rotDeltas.lFoot && !pose.aimDirs.lFoot && (f.y > 0.12 || isStrikeAction)) {
      pose.rotDeltas.lFoot = charEuler(0.22, 0, 0, new THREE.Quaternion());
    }
    if (this.bones.has('rFoot') && !pose.rotDeltas.rFoot && !pose.aimDirs.rFoot && (f.y > 0.12 || isStrikeAction)) {
      pose.rotDeltas.rFoot = charEuler(0.22, 0, 0, new THREE.Quaternion());
    }
    if (this.bones.has('lHand') && !pose.rotDeltas.lHand && !pose.aimDirs.lHand && pose.aimDirs.lForeArm) {
      pose.rotDeltas.lHand = charEuler(isStrikeAction ? 0.12 : -0.06, 0, 0, new THREE.Quaternion());
    }
    if (this.bones.has('rHand') && !pose.rotDeltas.rHand && !pose.aimDirs.rHand && pose.aimDirs.rForeArm) {
      pose.rotDeltas.rHand = charEuler(isStrikeAction ? 0.12 : -0.06, 0, 0, new THREE.Quaternion());
    }

    const accumCharDeltas = new Map<CombatBoneSlot, THREE.Quaternion>();
    const targetLocal = new THREE.Quaternion();
    const totalCharDelta = new THREE.Quaternion();

    for (const slot of BONE_ORDER) {
      const data = this.bones.get(slot);
      if (!data) continue;
      const parentSlot = this.boneParents.get(slot) ?? null;
      const parentDelta = parentSlot ? (accumCharDeltas.get(parentSlot) ?? IDENTITY_QUAT) : IDENTITY_QUAT;

      const aimTarget = pose.aimDirs[slot];
      const rotDelta = pose.rotDeltas[slot];

      if (aimTarget) {
        computeAimBoneLocalQuat(
          data,
          aimTarget,
          parentDelta,
          this.limbReachFactor,
          targetLocal,
          totalCharDelta,
        );
      } else if (rotDelta) {
        totalCharDelta.copy(rotDelta).multiply(parentDelta);
        computeCharDeltaLocalQuat(data, totalCharDelta, parentDelta, targetLocal);
      } else {
        totalCharDelta.copy(parentDelta);
        targetLocal.copy(data.restLocalQuat);
      }

      accumCharDeltas.set(slot, totalCharDelta.clone());

      // Proximal-to-distal kinetic chain lag (whip-boosted during active snap window!)
      const chainMul = inSnapWindow && DISTAL_WHIP_SLOTS.has(slot)
        ? 1.28
        : SLOT_CHAIN_SPEED[slot];
      const slotAlpha = reducedMotion
        ? 0.85
        : THREE.MathUtils.clamp(1 - Math.exp(-effectiveBlendRate * chainMul * clampedDt), 0.05, 0.94);

      const cur = this.currentBoneQuats.get(slot);
      if (cur) {
        cur.slerp(targetLocal, slotAlpha);
        data.bone.quaternion.copy(cur);
      } else {
        this.currentBoneQuats.set(slot, targetLocal.clone());
        data.bone.quaternion.copy(targetLocal);
      }
    }

    this.updateSecondarySprings(f.vx, f.vy, clampedDt, reducedMotion);
    this.updateFacialMicro(f.action, input.elapsedSec, reducedMotion);
    this.updateFingerPoses(pose, f.action, clampedDt);
    this.rig.root.updateMatrixWorld(true);

    // Update scale-safe held signature props (main + offhand/head/back) after skeleton matrices are solved
    this.syncProps(pose, clampedDt);
  }

  private syncProps(pose: PoseTarget, dt: number) {
    const fallbackY = this.rig.boundsHeight * 0.56;
    const modelQuat = _tmpQuatC.copy(this.rig.model.quaternion);
    this.propController.setDesired(
      pose.propKind,
      pose.propTint,
      pose.propScale,
      pose.propSwingPitch,
      pose.propSwingYaw,
    );
    const handSlot: CombatBoneSlot = pose.propHand === 'left' ? 'lHand' : 'rHand';
    const armSlot: CombatBoneSlot = pose.propHand === 'left' ? 'lArm' : 'rArm';
    const faSlot: CombatBoneSlot = pose.propHand === 'left' ? 'lForeArm' : 'rForeArm';
    const mainAnchor = this.bones.get(handSlot)?.bone ?? this.bones.get(armSlot)?.bone ?? null;
    const mainProx = this.bones.get(faSlot)?.bone ?? this.bones.get(armSlot)?.bone ?? null;
    this.propController.update(
      this.rig.root,
      mainAnchor,
      mainProx,
      fallbackY,
      dt,
      pose.propHand,
      this.rig.boundsHeight,
      modelQuat,
    );

    const offKind = pose.offhandPropKind ?? null;
    const offMount: PropMountTarget = pose.offhandPropHand ?? (pose.propHand === 'left' ? 'right' : 'left');
    this.propController.setOffhandDesired(
      offKind,
      offMount,
      pose.offhandPropTint,
      pose.offhandPropScale ?? 1,
      pose.offhandPropSwingPitch ?? 0,
      pose.offhandPropSwingYaw ?? 0,
    );
    let offAnchor: THREE.Object3D | null = null;
    let offProx: THREE.Object3D | null = null;
    if (offMount === 'head') {
      offAnchor = this.bones.get('head')?.bone ?? null;
    } else if (offMount === 'back') {
      offAnchor = this.bones.get('chest')?.bone ?? this.bones.get('spine')?.bone ?? null;
    } else {
      const oHand: CombatBoneSlot = offMount === 'left' ? 'lHand' : 'rHand';
      const oArm: CombatBoneSlot = offMount === 'left' ? 'lArm' : 'rArm';
      const oFa: CombatBoneSlot = offMount === 'left' ? 'lForeArm' : 'rForeArm';
      offAnchor = this.bones.get(oHand)?.bone ?? this.bones.get(oArm)?.bone ?? null;
      offProx = this.bones.get(oFa)?.bone ?? this.bones.get(oArm)?.bone ?? null;
    }
    this.propController.updateOffhand(
      this.rig.root,
      offAnchor,
      offProx,
      fallbackY,
      dt,
      this.rig.boundsHeight,
      modelQuat,
    );
  }

  private resolveHandPose(pose: PoseTarget, side: 'left' | 'right', action: string): HandPoseMode {
    const explicit = side === 'left' ? pose.lHandPose : pose.rHandPose;
    if (explicit) return explicit;
    if (pose.propKind && pose.propHand === side) return 'grip';
    if (pose.offhandPropKind && pose.offhandPropHand === side) return 'grip';
    if (action === 'ATTACK' || action === 'DASH') return 'fist';
    if (action === 'STUN' || action === 'KO') return 'open';
    return 'relaxed';
  }

  private updateFingerPoses(pose: PoseTarget, action: string, dt: number) {
    if (this.fingerBones.length === 0) return;
    const leftMode = this.resolveHandPose(pose, 'left', action);
    const rightMode = this.resolveHandPose(pose, 'right', action);
    const blend = Math.min(1, 18 * dt);

    for (const fb of this.fingerBones) {
      const mode = fb.side === 'left' ? leftMode : rightMode;
      let target = 0.2;
      switch (mode) {
        case 'fist':
          target = fb.isThumb ? 0.65 : 1.05;
          break;
        case 'grip':
          target = fb.isThumb ? 0.48 : 0.86;
          break;
        case 'claw':
          target = fb.segment === 1 ? 0.25 : 0.92;
          break;
        case 'point':
          target = fb.isIndex ? 0.04 : fb.isThumb ? 0.55 : 1.02;
          break;
        case 'open':
          target = -0.14;
          break;
        case 'relaxed':
        default:
          target = 0.22;
          break;
      }
      fb.curCurl += (target - fb.curCurl) * blend;
      _tmpQuatA.setFromAxisAngle(fb.curlAxisLocal, fb.curCurl * 0.68);
      fb.bone.quaternion.copy(fb.restLocalQuat).multiply(_tmpQuatA);
    }
  }

  private updateFacialMicro(action: string, elapsedSec: number, reducedMotion: boolean) {
    const blinkCycle = elapsedSec % 3.6;
    const isBlinking = !reducedMotion && action === 'IDLE' && blinkCycle > 3.46;
    const isFierce =
      action === 'ATTACK' || action === 'SKILL_1' || action === 'SKILL_2' || action === 'ULTIMATE';
    const isHurt = action === 'STUN' || action === 'KO';

    // Drive Kirby's dedicated eye/mouth submeshes for blinks & wide-mouth inhales
    if (this.kirbyEyes) {
      const ey = isBlinking ? 0.16 : isHurt ? 0.35 : isFierce ? 0.82 : 1.0;
      this.kirbyEyes.obj.scale.set(
        this.kirbyEyes.restScale.x,
        this.kirbyEyes.restScale.y * ey,
        this.kirbyEyes.restScale.z,
      );
    }
    if (this.kirbyMouth && this.lastJawOpen > 0.02) {
      const openScale = 1 + this.lastJawOpen * 0.9;
      this.kirbyMouth.obj.scale.set(
        this.kirbyMouth.restScale.x * (1 + this.lastJawOpen * 0.45),
        this.kirbyMouth.restScale.y * openScale,
        this.kirbyMouth.restScale.z,
      );
    } else if (this.kirbyMouth) {
      this.kirbyMouth.obj.scale.copy(this.kirbyMouth.restScale);
    }

    if (this.facialBones.length === 0) return;
    for (const fb of this.facialBones) {
      if (fb.kind === 'eye' || fb.kind === 'lid') {
        const squashY = isBlinking ? 0.14 : isHurt ? 0.25 : isFierce ? 0.78 : 1.0;
        fb.bone.scale.set(
          fb.restLocalScale.x,
          fb.restLocalScale.y * squashY,
          fb.restLocalScale.z,
        );
      } else if (fb.kind === 'mouth') {
        const mouthScale = 1 + this.lastJawOpen * 0.55;
        fb.bone.scale.set(
          fb.restLocalScale.x,
          fb.restLocalScale.y * mouthScale,
          fb.restLocalScale.z,
        );
      } else if (fb.kind === 'mustache') {
        const bounce = isFierce ? -0.14 : isHurt ? 0.2 : 0;
        _euler.set(bounce, 0, 0, 'YXZ');
        fb.bone.quaternion.copy(fb.restLocalQuat).multiply(_tmpQuatA.setFromEuler(_euler));
      } else {
        const tilt = isHurt ? 0.24 : isFierce ? -0.22 : 0;
        _euler.set(tilt, 0, 0, 'YXZ');
        fb.bone.quaternion.copy(fb.restLocalQuat).multiply(_tmpQuatA.setFromEuler(_euler));
      }
    }
  }

  private updateSecondarySprings(vx: number, vy: number, dt: number, reducedMotion: boolean) {
    if (this.secondaryBones.length === 0) return;
    const accX = (vx - this.prevVx) / Math.max(0.008, dt);
    const accY = (vy - this.prevVy) / Math.max(0.008, dt);
    const dYaw = wrapAngleRad(this.curYaw - this.prevYaw) / Math.max(0.008, dt);
    this.prevVx = vx;
    this.prevVy = vy;
    this.prevYaw = this.curYaw;

    for (const sb of this.secondaryBones) {
      if (sb.kind === 'jaw') {
        const target = this.lastJawOpen * sb.gain;
        sb.angleX += (target - sb.angleX) * Math.min(1, 22 * dt);
        _euler.set(sb.angleX, 0, 0, 'YXZ');
        sb.bone.quaternion.copy(sb.restLocalQuat).multiply(_tmpQuatA.setFromEuler(_euler));
        continue;
      }

      if (reducedMotion) {
        sb.bone.quaternion.copy(sb.restLocalQuat);
        continue;
      }

      // Compute gentle drag target from velocity + acceleration + spin inertia
      const targetX = THREE.MathUtils.clamp((-vx * 0.72 - accX * 0.04 + vy * 0.55 - accY * 0.02) * sb.gain, -0.42, 0.42);
      const targetZ = THREE.MathUtils.clamp((dYaw * 0.055) * sb.gain, -0.36, 0.36);

      const fx = (targetX - sb.angleX) * sb.stiffness;
      const fz = (targetZ - sb.angleZ) * sb.stiffness;
      sb.velX = (sb.velX + fx * dt) * Math.exp(-sb.damping * dt);
      sb.velZ = (sb.velZ + fz * dt) * Math.exp(-sb.damping * dt);
      sb.angleX = THREE.MathUtils.clamp(sb.angleX + sb.velX * dt, -0.48, 0.48);
      sb.angleZ = THREE.MathUtils.clamp(sb.angleZ + sb.velZ * dt, -0.44, 0.44);

      _euler.set(sb.angleX, 0, sb.angleZ, 'YXZ');
      sb.bone.quaternion.copy(sb.restLocalQuat).multiply(_tmpQuatA.setFromEuler(_euler));
    }
  }

  dispose() {
    this.propController.dispose();
  }
}
