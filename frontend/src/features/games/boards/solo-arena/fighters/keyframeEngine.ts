import * as THREE from 'three';
import type { CombatPropKind, PropMountTarget } from '../soloArenaProps';
import type {
  CombatBoneSlot,
  EasingName,
  HandPoseMode,
  PoseBuilderContext,
  PoseKeyframe,
  PoseTarget,
  SlashArcCue,
  SlashArcStyle,
} from './types';

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qArc = new THREE.Quaternion();
const _qIdent = new THREE.Quaternion();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();

export function qe(rx: number, ry: number, rz: number): THREE.Quaternion {
  _euler.set(rx, ry, rz, 'YXZ');
  return new THREE.Quaternion().setFromEuler(_euler);
}

export function v(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z).normalize();
}

export function evalEasing(ease: EasingName | undefined, uRaw: number): number {
  const u = THREE.MathUtils.clamp(uRaw, 0, 1);
  switch (ease) {
    case 'linear':
      return u;
    case 'easeOutQuad':
      return 1 - (1 - u) * (1 - u);
    case 'easeInQuad':
      return u * u;
    case 'easeOutQuint':
      return 1 - Math.pow(1 - u, 5);
    case 'easeInBack': {
      const c1 = 1.70158;
      return (c1 + 1) * u * u * u - c1 * u * u;
    }
    case 'easeOutBack': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
    }
    case 'easeInOutCubic':
    default:
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  }
}

/**
 * Spherical-arc interpolation between two unit vectors on the sphere.
 * Avoids linear shortcuts cutting through the fighter's torso during wide slashes & kicks.
 */
export function slerpVec3(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  t: number,
  out = new THREE.Vector3(),
): THREE.Vector3 {
  _va.set(from[0], from[1], from[2]);
  _vb.set(to[0], to[1], to[2]);
  if (_va.lengthSq() < 1e-6) _va.set(0, 1, 0);
  else _va.normalize();
  if (_vb.lengthSq() < 1e-6) _vb.set(0, 1, 0);
  else _vb.normalize();

  _qArc.setFromUnitVectors(_va, _vb);
  _qa.copy(_qIdent).slerp(_qArc, THREE.MathUtils.clamp(t, 0, 1));
  return out.copy(_va).applyQuaternion(_qa).normalize();
}

const STANCE_AIM_FALLBACK: Partial<Record<CombatBoneSlot, readonly [number, number, number]>> = {
  lArm: [0.45, -0.45, 0.77],
  lForeArm: [-0.18, 0.72, 0.67],
  rArm: [-0.52, -0.35, 0.78],
  rForeArm: [0.22, 0.68, 0.7],
  lThigh: [0.18, -0.88, 0.44],
  lShin: [0.06, -0.94, -0.33],
  rThigh: [-0.18, -0.88, -0.44],
  rShin: [-0.06, -0.92, -0.38],
};

function sampleScalarChannel(
  frames: readonly PoseKeyframe[],
  p: number,
  curSegIdx: number,
  getter: (f: PoseKeyframe) => number | undefined,
  fallback: number,
): number {
  let prevIdx = -1;
  for (let i = curSegIdx; i >= 0; i--) {
    if (getter(frames[i]) !== undefined) {
      prevIdx = i;
      break;
    }
  }
  let nextIdx = -1;
  for (let i = curSegIdx + 1; i < frames.length; i++) {
    if (getter(frames[i]) !== undefined) {
      nextIdx = i;
      break;
    }
  }
  if (prevIdx === -1 && nextIdx === -1) return fallback;
  if (prevIdx === -1) return getter(frames[nextIdx])!;
  if (nextIdx === -1) return getter(frames[prevIdx])!;
  const a = frames[prevIdx];
  const b = frames[nextIdx];
  const span = Math.max(1e-5, b.t - a.t);
  const localU = THREE.MathUtils.clamp((p - a.t) / span, 0, 1);
  const u = evalEasing(b.ease ?? 'easeInOutCubic', localU);
  const av = getter(a)!;
  const bv = getter(b)!;
  return av + (bv - av) * u;
}

/**
 * Multi-keyframe curved-arc pose sampler with per-channel bracketing.
 * Eliminates mid-animation T-pose collapse when sparse keyframes omit `aim`/`rot`
 * during wind-up or recovery phases, while preserving exact multi-revolution spins.
 */
export function sampleKeyframeTrack(
  frames: readonly PoseKeyframe[],
  pRaw: number,
  pose: PoseTarget,
): void {
  if (frames.length === 0) return;
  const p = THREE.MathUtils.clamp(pRaw, 0, 1);

  // Locate segment index where frames[seg] <= p <= frames[seg + 1]
  let seg = 0;
  if (p >= frames[frames.length - 1].t) {
    seg = frames.length - 1;
  } else {
    for (let i = 0; i < frames.length - 1; i++) {
      if (p >= frames[i].t && p <= frames[i + 1].t) {
        seg = i;
        break;
      }
    }
  }

  // Always seed natural stance legs/arms so unreferenced limbs never snap to bind T-pose
  if (!pose.aimDirs.lThigh) pose.aimDirs.lThigh = D.STANCE_L_THIGH;
  if (!pose.aimDirs.lShin) pose.aimDirs.lShin = D.STANCE_L_SHIN;
  if (!pose.aimDirs.rThigh) pose.aimDirs.rThigh = D.STANCE_R_THIGH;
  if (!pose.aimDirs.rShin) pose.aimDirs.rShin = D.STANCE_R_SHIN;
  if (!pose.aimDirs.lArm) pose.aimDirs.lArm = D.STANCE_L_ARM;
  if (!pose.aimDirs.lForeArm) pose.aimDirs.lForeArm = D.STANCE_L_FA;
  if (!pose.aimDirs.rArm) pose.aimDirs.rArm = D.STANCE_R_ARM;
  if (!pose.aimDirs.rForeArm) pose.aimDirs.rForeArm = D.STANCE_R_FA;

  pose.bodyOffsetY = sampleScalarChannel(frames, p, seg, (f) => f.bodyOffsetY, pose.bodyOffsetY);
  pose.bodyOffsetZ = sampleScalarChannel(frames, p, seg, (f) => f.bodyOffsetZ, pose.bodyOffsetZ);
  pose.bodyPitch = sampleScalarChannel(frames, p, seg, (f) => f.bodyPitch, pose.bodyPitch);
  pose.bodyYaw = sampleScalarChannel(frames, p, seg, (f) => f.bodyYaw, pose.bodyYaw);
  pose.bodyRoll = sampleScalarChannel(frames, p, seg, (f) => f.bodyRoll, pose.bodyRoll);

  if (frames.some((f) => f.scale !== undefined)) {
    pose.scaleX = sampleScalarChannel(frames, p, seg, (f) => f.scale?.[0], pose.scaleX);
    pose.scaleY = sampleScalarChannel(frames, p, seg, (f) => f.scale?.[1], pose.scaleY);
    pose.scaleZ = sampleScalarChannel(frames, p, seg, (f) => f.scale?.[2], pose.scaleZ);
  }

  if (frames.some((f) => f.propSwingPitch !== undefined)) {
    pose.propSwingPitch = sampleScalarChannel(frames, p, seg, (f) => f.propSwingPitch, pose.propSwingPitch);
  }
  if (frames.some((f) => f.propSwingYaw !== undefined)) {
    pose.propSwingYaw = sampleScalarChannel(frames, p, seg, (f) => f.propSwingYaw, pose.propSwingYaw);
  }
  if (frames.some((f) => f.propScale !== undefined)) {
    pose.propScale = sampleScalarChannel(frames, p, seg, (f) => f.propScale, pose.propScale);
  }
  if (frames.some((f) => f.offhandPropSwingPitch !== undefined)) {
    pose.offhandPropSwingPitch = sampleScalarChannel(
      frames,
      p,
      seg,
      (f) => f.offhandPropSwingPitch,
      pose.offhandPropSwingPitch ?? 0,
    );
  }
  if (frames.some((f) => f.offhandPropSwingYaw !== undefined)) {
    pose.offhandPropSwingYaw = sampleScalarChannel(
      frames,
      p,
      seg,
      (f) => f.offhandPropSwingYaw,
      pose.offhandPropSwingYaw ?? 0,
    );
  }
  if (frames.some((f) => f.offhandPropScale !== undefined)) {
    pose.offhandPropScale = sampleScalarChannel(
      frames,
      p,
      seg,
      (f) => f.offhandPropScale,
      pose.offhandPropScale ?? 1,
    );
  }
  if (frames.some((f) => f.kirbyWandAngle !== undefined)) {
    pose.kirbyWandAngle = sampleScalarChannel(frames, p, seg, (f) => f.kirbyWandAngle, pose.kirbyWandAngle);
  }
  if (frames.some((f) => f.kirbyWandTilt !== undefined)) {
    pose.kirbyWandTilt = sampleScalarChannel(frames, p, seg, (f) => f.kirbyWandTilt, pose.kirbyWandTilt);
  }
  if (frames.some((f) => f.kirbyStarScale !== undefined)) {
    pose.kirbyStarScale = sampleScalarChannel(frames, p, seg, (f) => f.kirbyStarScale, pose.kirbyStarScale);
  }
  if (frames.some((f) => f.jawOpen !== undefined)) {
    pose.jawOpen = sampleScalarChannel(frames, p, seg, (f) => f.jawOpen, pose.jawOpen ?? 0);
  }

  // Per-slot bracketing for aim bone vectors along curved spherical arcs
  const aimSlots = new Set<CombatBoneSlot>();
  for (const f of frames) {
    if (!f.aim) continue;
    for (const k of Object.keys(f.aim) as CombatBoneSlot[]) {
      aimSlots.add(k);
    }
  }
  for (const slot of aimSlots) {
    let prevIdx = -1;
    for (let i = seg; i >= 0; i--) {
      if (frames[i].aim?.[slot] !== undefined) {
        prevIdx = i;
        break;
      }
    }
    let nextIdx = -1;
    for (let i = seg + 1; i < frames.length; i++) {
      if (frames[i].aim?.[slot] !== undefined) {
        nextIdx = i;
        break;
      }
    }
    const fallback = STANCE_AIM_FALLBACK[slot];
    if (prevIdx !== -1 && nextIdx !== -1) {
      const a = frames[prevIdx];
      const b = frames[nextIdx];
      const span = Math.max(1e-5, b.t - a.t);
      const localU = THREE.MathUtils.clamp((p - a.t) / span, 0, 1);
      const u = evalEasing(b.ease ?? 'easeInOutCubic', localU);
      pose.aimDirs[slot] = slerpVec3(a.aim![slot]!, b.aim![slot]!, u);
    } else if (prevIdx === -1 && nextIdx !== -1) {
      const b = frames[nextIdx];
      const startVec = fallback ?? b.aim![slot]!;
      const startT = frames[0].t;
      const span = Math.max(1e-5, b.t - startT);
      const localU = THREE.MathUtils.clamp((p - startT) / span, 0, 1);
      const u = evalEasing(b.ease ?? 'easeInOutCubic', localU);
      pose.aimDirs[slot] = slerpVec3(startVec, b.aim![slot]!, u);
    } else if (prevIdx !== -1 && nextIdx === -1) {
      const a = frames[prevIdx];
      const endVec = fallback ?? a.aim![slot]!;
      const endT = frames[frames.length - 1].t;
      const span = Math.max(1e-5, endT - a.t);
      const localU = THREE.MathUtils.clamp((p - a.t) / span, 0, 1);
      const u = evalEasing(frames[frames.length - 1].ease ?? 'easeInOutCubic', localU);
      pose.aimDirs[slot] = slerpVec3(a.aim![slot]!, endVec, u);
    }
  }

  // Per-slot bracketing for rot Euler deltas via quaternion slerp
  const rotSlots = new Set<CombatBoneSlot>();
  for (const f of frames) {
    if (!f.rot) continue;
    for (const k of Object.keys(f.rot) as CombatBoneSlot[]) {
      rotSlots.add(k);
    }
  }
  const zeroRot: readonly [number, number, number] = [0, 0, 0];
  for (const slot of rotSlots) {
    let prevIdx = -1;
    for (let i = seg; i >= 0; i--) {
      if (frames[i].rot?.[slot] !== undefined) {
        prevIdx = i;
        break;
      }
    }
    let nextIdx = -1;
    for (let i = seg + 1; i < frames.length; i++) {
      if (frames[i].rot?.[slot] !== undefined) {
        nextIdx = i;
        break;
      }
    }
    let ar: readonly [number, number, number];
    let br: readonly [number, number, number];
    let u = 0;
    if (prevIdx !== -1 && nextIdx !== -1) {
      const a = frames[prevIdx];
      const b = frames[nextIdx];
      ar = a.rot![slot]!;
      br = b.rot![slot]!;
      const span = Math.max(1e-5, b.t - a.t);
      const localU = THREE.MathUtils.clamp((p - a.t) / span, 0, 1);
      u = evalEasing(b.ease ?? 'easeInOutCubic', localU);
    } else if (prevIdx === -1 && nextIdx !== -1) {
      const b = frames[nextIdx];
      ar = zeroRot;
      br = b.rot![slot]!;
      const startT = frames[0].t;
      const span = Math.max(1e-5, b.t - startT);
      const localU = THREE.MathUtils.clamp((p - startT) / span, 0, 1);
      u = evalEasing(b.ease ?? 'easeInOutCubic', localU);
    } else if (prevIdx !== -1 && nextIdx === -1) {
      const a = frames[prevIdx];
      ar = a.rot![slot]!;
      br = zeroRot;
      const endT = frames[frames.length - 1].t;
      const span = Math.max(1e-5, endT - a.t);
      const localU = THREE.MathUtils.clamp((p - a.t) / span, 0, 1);
      u = evalEasing(frames[frames.length - 1].ease ?? 'easeInOutCubic', localU);
    } else {
      continue;
    }
    _euler.set(ar[0], ar[1], ar[2], 'YXZ');
    _qa.setFromEuler(_euler);
    _euler.set(br[0], br[1], br[2], 'YXZ');
    _qb.setFromEuler(_euler);
    _qa.slerp(_qb, u);
    pose.rotDeltas[slot] = _qa.clone();
  }
}

// Reusable stance vectors
export const D = {
  FWD: v(0, 0.08, 0.99),
  FWD_UP: v(0, 0.48, 0.88),
  FWD_HIGH: v(0, 0.82, 0.57),
  FWD_LOW: v(0, -0.42, 0.91),
  SKY_L: v(0.28, 0.95, 0.14),
  SKY_R: v(-0.28, 0.95, 0.14),
  UP_OUT_L: v(0.75, 0.65, 0.1),
  UP_OUT_R: v(-0.75, 0.65, 0.1),
  WIDE_L: v(0.94, 0.2, -0.25),
  WIDE_R: v(-0.94, 0.2, -0.25),
  BACK_L: v(0.42, -0.25, -0.87),
  BACK_R: v(-0.42, -0.25, -0.87),
  STANCE_L_ARM: v(0.45, -0.45, 0.77),
  STANCE_L_FA: v(-0.18, 0.72, 0.67),
  STANCE_R_ARM: v(-0.52, -0.35, 0.78),
  STANCE_R_FA: v(0.22, 0.68, 0.7),
  STANCE_L_THIGH: v(0.18, -0.88, 0.44),
  STANCE_L_SHIN: v(0.06, -0.94, -0.33),
  STANCE_R_THIGH: v(-0.18, -0.88, -0.44),
  STANCE_R_SHIN: v(-0.06, -0.92, -0.38),
  GUARD_L_ARM: v(0.32, -0.15, 0.94),
  GUARD_L_FA: v(-0.62, 0.65, 0.44),
  GUARD_R_ARM: v(-0.32, -0.12, 0.94),
  GUARD_R_FA: v(0.62, 0.68, 0.4),
  CROUCH_L_THIGH: v(0.22, -0.42, 0.88),
  CROUCH_L_SHIN: v(0.06, -0.88, -0.47),
  CROUCH_R_THIGH: v(-0.22, -0.42, 0.88),
  CROUCH_R_SHIN: v(-0.06, -0.88, -0.47),
};

export function applyStanceLegs(pose: PoseTarget) {
  pose.aimDirs.lThigh = D.STANCE_L_THIGH;
  pose.aimDirs.lShin = D.STANCE_L_SHIN;
  pose.aimDirs.rThigh = D.STANCE_R_THIGH;
  pose.aimDirs.rShin = D.STANCE_R_SHIN;
}

export function applyIdleBase(
  ctx: PoseBuilderContext,
  pose: PoseTarget,
  freq = 4.2,
  amp = 0.028,
  yaw = 0.28,
) {
  const pulseFreq = ctx.isIntro ? freq * 1.45 : freq;
  const phase = ctx.t * pulseFreq;
  const bounce = ctx.reducedMotion ? 0 : Math.abs(Math.sin(phase)) * amp * ctx.h;
  const breath = ctx.reducedMotion ? 0 : Math.sin(phase * 0.65);
  const sway = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.4) * 0.055;
  pose.bodyOffsetY = bounce - 0.015 * ctx.h;
  pose.bodyPitch = 0.09 + sway * 0.28;
  pose.bodyYaw = yaw + sway;
  pose.rotDeltas.spine = qe(0.04 + breath * 0.035, -0.06 - sway * 0.4, 0);
  pose.rotDeltas.chest = qe(0.05 - breath * 0.045, -0.14 - sway * 0.35, sway * 0.2);
  pose.rotDeltas.head = qe(-0.08 + breath * 0.02, -0.12 - sway * 0.2, 0);
  pose.aimDirs.lArm = v(0.46, -0.36 + breath * 0.05, 0.8);
  pose.aimDirs.lForeArm = v(-0.14, 0.62, 0.77);
  pose.aimDirs.rArm = v(-0.5, -0.32 + breath * 0.04, 0.8);
  pose.aimDirs.rForeArm = v(0.16, 0.58, 0.8);
  applyStanceLegs(pose);
  pose.blendRate = 12;
}

export function applyRunCycle(
  ctx: PoseBuilderContext,
  pose: PoseTarget,
  opts: {
    freq?: number;
    lean?: number;
    bounce?: number;
    stride?: number;
    armPump?: number;
    roll?: number;
    useNative?: boolean;
  } = {},
) {
  if (opts.useNative && ctx.hasReliableRunClip) {
    pose.allowNativeRunClip = true;
    pose.bodyPitch = opts.lean ?? 0.16;
    pose.blendRate = 18;
    return;
  }
  const freq = opts.freq ?? 14.5;
  const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * (freq / 14.5) : ctx.t * freq;
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const s2 = Math.sin(phase * 2);
  const lift = Math.abs(c);
  const back = ctx.isBackstepping;
  const stride = (opts.stride ?? 0.8) * (back ? 0.72 : 1);
  const pump = opts.armPump ?? 0.86;
  // Asymmetric two-harmonic gait: higher forward knee-chamber & crisp push-off plantarflexion
  const lKneeChamber = Math.max(0, s) * 0.28 + Math.max(0, s2) * 0.08;
  const rKneeChamber = Math.max(0, -s) * 0.28 + Math.max(0, -s2) * 0.08;
  const lShinBend = Math.max(-0.88, -s * 0.56 - 0.24 - Math.max(0, c) * 0.18);
  const rShinBend = Math.max(-0.88, s * 0.56 - 0.24 - Math.max(0, -c) * 0.18);

  pose.bodyOffsetY = lift * (opts.bounce ?? 0.08) * ctx.h;
  pose.bodyPitch = back ? -0.06 : (opts.lean ?? 0.26) + Math.abs(s) * 0.04;
  pose.bodyRoll = c * (opts.roll ?? 0.075);
  pose.bodyYaw = back ? 0.34 - s * 0.14 : -s * 0.12;
  pose.rotDeltas.hips = qe(0.04 * Math.abs(s), s * 0.18, -c * 0.07);
  pose.rotDeltas.spine = qe(0.08, s * 0.16, c * 0.03);
  pose.rotDeltas.chest = qe(0.06, -s * 0.24, -c * 0.06);
  pose.rotDeltas.lShoulder = qe(0, -s * 0.16, Math.max(0, -s) * 0.08);
  pose.rotDeltas.rShoulder = qe(0, -s * 0.16, -Math.max(0, s) * 0.08);
  pose.rotDeltas.head = qe(back ? 0.06 : -0.16 - Math.abs(c) * 0.04, s * 0.18, 0);
  pose.aimDirs.lThigh = v(0.12, -0.78 + lKneeChamber, s * stride);
  pose.aimDirs.lShin = v(0.04, -0.88, lShinBend);
  pose.aimDirs.rThigh = v(-0.12, -0.78 + rKneeChamber, -s * stride);
  pose.aimDirs.rShin = v(-0.04, -0.88, rShinBend);
  pose.rotDeltas.lFoot = qe(s * 0.44 + Math.max(0, -c) * 0.18, 0, 0);
  pose.rotDeltas.rFoot = qe(-s * 0.44 + Math.max(0, c) * 0.18, 0, 0);
  if (back) {
    // Guarded retreat footwork keeps upper guard facing opponent
    pose.aimDirs.lArm = D.GUARD_L_ARM;
    pose.aimDirs.lForeArm = D.GUARD_L_FA;
    pose.aimDirs.rArm = D.GUARD_R_ARM;
    pose.aimDirs.rForeArm = D.GUARD_R_FA;
  } else {
    pose.aimDirs.lArm = v(0.36, -0.34 + Math.max(0, -s) * 0.08, -s * pump);
    pose.aimDirs.lForeArm = v(-0.08, 0.56, Math.max(0.26, -s * 0.48 + 0.6));
    pose.aimDirs.rArm = v(-0.36, -0.34 + Math.max(0, s) * 0.08, s * pump);
    pose.aimDirs.rForeArm = v(0.08, 0.56, Math.max(0.26, s * 0.48 + 0.6));
  }
  pose.blendRate = 24;
}

export function applyGuardCrouch(ctx: PoseBuilderContext, pose: PoseTarget, dropRatio = 0.12) {
  const rec = ctx.blockRecoil * 0.22;
  pose.bodyOffsetY = ctx.isRigged ? -Math.min(dropRatio, 0.14) * ctx.h : -0.07 * ctx.h;
  pose.bodyOffsetZ = -rec;
  pose.bodyPitch = 0.22 - rec * 1.15;
  pose.bodyYaw = 0.24;
  if (!ctx.isRigged) {
    pose.scaleY = 0.72;
    pose.scaleX = 1.14;
    pose.scaleZ = 1.14;
  } else if (rec > 0.01) {
    pose.scaleY = 1 - rec * 0.22;
    pose.scaleX = 1 + rec * 0.14;
  }
  pose.rotDeltas.spine = qe(0.2 + rec * 0.45, 0.08, 0);
  pose.rotDeltas.chest = qe(0.16, 0.18, 0);
  pose.rotDeltas.head = qe(-0.34, -0.18, 0);
  pose.aimDirs.lArm = v(0.36, -0.06, 0.93);
  pose.aimDirs.lForeArm = v(-0.56, 0.68, 0.48);
  pose.aimDirs.rArm = v(-0.34, -0.04, 0.94);
  pose.aimDirs.rForeArm = v(0.56, 0.72, 0.42);
  pose.aimDirs.lThigh = D.CROUCH_L_THIGH;
  pose.aimDirs.lShin = D.CROUCH_L_SHIN;
  pose.aimDirs.rThigh = D.CROUCH_R_THIGH;
  pose.aimDirs.rShin = D.CROUCH_R_SHIN;
  pose.blendRate = 28;
}

export function applyStandardJump(ctx: PoseBuilderContext, pose: PoseTarget) {
  // Continuous vy-driven pose interpolation — zero mid-air limb popping at apex!
  const vyNorm = THREE.MathUtils.clamp(ctx.vy * 2.5, -1, 1);
  if (vyNorm >= 0) {
    const u = vyNorm;
    pose.bodyPitch = THREE.MathUtils.lerp(0.04, -0.1, u);
    pose.scaleY = THREE.MathUtils.lerp(1.02, 1.09, u);
    pose.scaleX = THREE.MathUtils.lerp(0.99, 0.95, u);
    pose.scaleZ = THREE.MathUtils.lerp(0.99, 0.95, u);
    pose.rotDeltas.chest = qe(THREE.MathUtils.lerp(0.02, -0.12, u), 0.12, 0);
    pose.aimDirs.lArm = slerpVec3([0.84, 0.28, 0.46], [0.46, 0.74, 0.48], u);
    pose.aimDirs.lForeArm = slerpVec3([0.32, 0.68, 0.66], [0.2, 0.94, 0.26], u);
    pose.aimDirs.rArm = slerpVec3([-0.84, 0.28, 0.46], [-0.52, 0.56, 0.64], u);
    pose.aimDirs.rForeArm = slerpVec3([-0.32, 0.68, 0.66], [-0.18, 0.9, 0.38], u);
    pose.aimDirs.lThigh = slerpVec3([0.18, -0.45, 0.87], [0.16, -0.22, 0.96], u);
    pose.aimDirs.lShin = slerpVec3([0.05, -0.9, -0.43], [0.04, -0.58, -0.81], u);
    pose.aimDirs.rThigh = slerpVec3([-0.18, -0.58, -0.79], [-0.16, -0.74, -0.65], u);
    pose.aimDirs.rShin = slerpVec3([-0.05, -0.9, -0.43], [-0.04, -0.6, -0.8], u);
  } else {
    const u = -vyNorm;
    pose.bodyPitch = THREE.MathUtils.lerp(0.04, 0.2, u);
    pose.scaleY = THREE.MathUtils.lerp(1.02, 0.96, u);
    pose.scaleX = THREE.MathUtils.lerp(0.99, 1.03, u);
    pose.scaleZ = THREE.MathUtils.lerp(0.99, 1.03, u);
    pose.rotDeltas.chest = qe(THREE.MathUtils.lerp(0.02, 0.14, u), 0.12, 0);
    pose.aimDirs.lArm = slerpVec3([0.84, 0.28, 0.46], [0.76, 0.06, 0.65], u);
    pose.aimDirs.lForeArm = slerpVec3([0.32, 0.68, 0.66], [0.32, 0.68, 0.66], u);
    pose.aimDirs.rArm = slerpVec3([-0.84, 0.28, 0.46], [-0.76, 0.06, 0.65], u);
    pose.aimDirs.rForeArm = slerpVec3([-0.32, 0.68, 0.66], [-0.32, 0.68, 0.66], u);
    pose.aimDirs.lThigh = slerpVec3([0.18, -0.45, 0.87], [0.18, -0.78, 0.6], u);
    pose.aimDirs.lShin = slerpVec3([0.05, -0.9, -0.43], [0.05, -0.9, -0.43], u);
    pose.aimDirs.rThigh = slerpVec3([-0.18, -0.58, -0.79], [-0.18, -0.86, -0.48], u);
    pose.aimDirs.rShin = slerpVec3([-0.05, -0.9, -0.43], [-0.05, -0.9, -0.43], u);
  }
  pose.blendRate = 22;
}

/**
 * Distinct 1.6s battle-ready intro flourish per archetype during ROUND_INTRO.
 */
export function applyArchetypeIntroFlourish(
  archetype: string,
  ctx: PoseBuilderContext,
  pose: PoseTarget,
) {
  const wave = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 4.4);
  const pulse = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 5.2));
  pose.bodyYaw = 0.28 + wave * 0.14;

  switch (archetype) {
    case 'SWORDSMAN':
      pose.bodyOffsetY = -0.04 * ctx.h;
      pose.bodyPitch = 0.14;
      pose.rotDeltas.chest = qe(0.06, -0.28 + wave * 0.16, 0);
      pose.aimDirs.rArm = slerpVec3([-0.48, -0.28, -0.83], [-0.24, 0.56, 0.79], pulse);
      pose.aimDirs.rForeArm = v(0.18, 0.78, 0.59);
      pose.aimDirs.lArm = v(0.56, -0.26, 0.78);
      pose.propSwingPitch = -0.25 + wave * 0.38;
      applyStanceLegs(pose);
      break;
    case 'MAGE':
      pose.bodyOffsetY = 0.12 + wave * 0.055;
      pose.bodyPitch = -0.04;
      pose.rotDeltas.chest = qe(-0.06, wave * 0.18, 0);
      pose.aimDirs.lArm = v(0.32, 0.58 + wave * 0.16, 0.74);
      pose.aimDirs.rArm = v(-0.32, 0.58 - wave * 0.16, 0.74);
      applyStanceLegs(pose);
      break;
    case 'RANGER':
      pose.bodyOffsetY = -0.02 * ctx.h;
      pose.bodyPitch = 0.1;
      pose.rotDeltas.chest = qe(0.06, 0.22, 0);
      pose.aimDirs.rArm = v(-0.08, 0.16 + wave * 0.05, 0.98);
      pose.aimDirs.rForeArm = v(0, 0.18, 0.98);
      pose.aimDirs.lArm = v(0.38, -0.06, 0.92);
      pose.aimDirs.lForeArm = v(-0.42, 0.52, 0.74);
      applyStanceLegs(pose);
      break;
    case 'TANK': {
      // Heavy Shiko stomp warm-up
      const stomp = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.8);
      pose.bodyOffsetY = Math.abs(stomp) * 0.04 * ctx.h - 0.05 * ctx.h;
      pose.bodyPitch = 0.16;
      pose.scaleX = 1.06;
      pose.scaleY = 0.95;
      pose.aimDirs.lArm = v(0.76, -0.18, 0.62);
      pose.aimDirs.rArm = v(-0.76, -0.18, 0.62);
      pose.aimDirs.lThigh = v(0.28, -0.58 + Math.max(0, stomp) * 0.34, 0.76);
      pose.aimDirs.rThigh = v(-0.28, -0.58 + Math.max(0, -stomp) * 0.34, 0.76);
      pose.jawOpen = 0.35 + pulse * 0.35;
      break;
    }
    case 'ASSASSIN':
      pose.bodyOffsetY = -0.12 * ctx.h;
      pose.bodyPitch = 0.32;
      pose.rotDeltas.chest = qe(0.14, -0.24, 0);
      pose.aimDirs.lArm = v(0.24, 0.08, 0.96);
      pose.aimDirs.lForeArm = v(-0.54, 0.38, 0.75);
      pose.aimDirs.rArm = v(-0.24, 0.08, 0.96);
      pose.aimDirs.rForeArm = v(0.54, 0.38, 0.75);
      pose.aimDirs.lThigh = D.CROUCH_L_THIGH;
      pose.aimDirs.lShin = D.CROUCH_L_SHIN;
      pose.aimDirs.rThigh = D.CROUCH_R_THIGH;
      pose.aimDirs.rShin = D.CROUCH_R_SHIN;
      break;
    case 'MELEE':
    default:
      // Rhythmic boxer bounce & guard tap
      pose.bodyOffsetY = pulse * 0.06 * ctx.h - 0.02 * ctx.h;
      pose.bodyPitch = 0.14;
      pose.rotDeltas.chest = qe(0.08, -0.18 + wave * 0.12, 0);
      pose.aimDirs.lArm = v(0.32, -0.12, 0.94);
      pose.aimDirs.lForeArm = v(-0.36 + pulse * 0.18, 0.62, 0.68);
      pose.aimDirs.rArm = v(-0.32, -0.12, 0.94);
      pose.aimDirs.rForeArm = v(0.36 - pulse * 0.18, 0.62, 0.68);
      applyStanceLegs(pose);
      break;
  }
  pose.blendRate = 18;
}

const AIR_STEP1_FAIR: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.04, bodyYaw: 0.1 },
  { t: 0.16, ease: 'easeInBack', bodyPitch: -0.16, bodyYaw: 0.56, propSwingPitch: -0.58, aim: { rArm: [-0.62, 0.24, -0.74], rThigh: [-0.12, -0.22, 0.96], rShin: [0, -0.9, -0.43] } },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.22, bodyYaw: -0.52, bodyOffsetZ: 0.2, propSwingPitch: 0.68, scale: [0.95, 0.96, 1.14], aim: { rArm: [0.1, 0.12, 0.98], rForeArm: [0, 0.08, 0.99], rThigh: [-0.08, 0.36, 0.92], rShin: [0, 0.34, 0.94], lThigh: [0.18, -0.68, -0.7] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.06, bodyYaw: 0.18, bodyOffsetZ: 0, propSwingPitch: 0, scale: [1, 1, 1] },
];

const AIR_STEP2_UAIR: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.04, bodyYaw: 0 },
  { t: 0.16, ease: 'easeInBack', bodyPitch: 0.28, bodyYaw: -0.65, propSwingYaw: -0.65, scale: [1.08, 0.9, 1.06] },
  { t: 0.38, ease: 'easeOutQuint', bodyPitch: -0.42, bodyYaw: 1.25, bodyOffsetZ: 0.24, propSwingYaw: 0.85, scale: [0.94, 1.12, 1.04], aim: { rArm: [-0.22, 0.92, 0.32], rForeArm: [0, 0.96, 0.28], lArm: [0.68, 0.22, -0.68], lThigh: [0.14, 0.42, 0.9], lShin: [0, 0.56, 0.82] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.06, bodyYaw: 0.2, bodyOffsetZ: 0, propSwingYaw: 0, scale: [1, 1, 1] },
];

const AIR_STEP3_DAIR: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetZ: 0, propSwingPitch: 0 },
  { t: 0.18, ease: 'easeInBack', bodyPitch: -0.48, propSwingPitch: -0.78, scale: [0.95, 1.12, 0.95], aim: { rArm: [-0.24, 0.96, 0.14], lArm: [0.24, 0.96, 0.14] } },
  { t: 0.4, ease: 'easeOutQuint', bodyPitch: Math.PI * 1.12, bodyOffsetZ: 0.32, propSwingPitch: 0.72, jawOpen: 0.82, scale: [1.12, 0.88, 1.12], aim: { rArm: [0, -0.62, 0.78], rForeArm: [0, -0.68, 0.73], lArm: [0.46, -0.28, -0.84] } },
  { t: 0.74, ease: 'easeOutQuad', bodyPitch: Math.PI * 1.94, bodyOffsetZ: 0.12, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: Math.PI * 2.0, bodyOffsetZ: 0, propSwingPitch: 0, jawOpen: 0, scale: [1, 1, 1] },
];

/**
 * Universal 3-hit mid-air Smash-style combo preserving whatever prop the fighter already equipped.
 */
export function applyAerialComboPose(
  ctx: PoseBuilderContext,
  pose: PoseTarget,
  step: 1 | 2 | 3,
  archetype = 'MELEE',
) {
  const hasWeapon = Boolean(pose.propKind);
  const trailSlot: PoseTarget['strikeSlot'] = hasWeapon
    ? 'prop_tip'
    : (archetype === 'MELEE' || archetype === 'ASSASSIN' ? 'rFoot' : 'rHand');
  if (step === 1) {
    sampleKeyframeTrack(AIR_STEP1_FAIR, ctx.p, pose);
    setSlash(pose, hasWeapon ? 'horiz' : 'thrust', { radius: 1.44, yOffset: 0.92, triggerAt: 0.2 });
    setTrailing(pose, ctx, trailSlot, hasWeapon ? 0.4 : 0.34);
  } else if (step === 2) {
    sampleKeyframeTrack(AIR_STEP2_UAIR, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.56, yOffset: 1.04, triggerAt: 0.22 });
    setTrailing(pose, ctx, trailSlot, hasWeapon ? 0.44 : 0.38);
  } else {
    sampleKeyframeTrack(AIR_STEP3_DAIR, ctx.p, pose);
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.62;
    setSlash(pose, 'vert', { radius: 1.72, yOffset: 0.88, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.6, yOffset: 0.82, triggerAt: 0.26 });
    setTrailing(pose, ctx, trailSlot, hasWeapon ? 0.5 : 0.44);
  }
  pose.blendRate = 44;
}

export function applyStandardDash(ctx: PoseBuilderContext, pose: PoseTarget) {
  pose.bodyPitch = 0.48;
  pose.bodyOffsetY = -0.05 * ctx.h;
  pose.scaleZ = 1.14;
  pose.scaleY = 0.9;
  pose.scaleX = 0.94;
  pose.rotDeltas.head = qe(-0.34, 0, 0);
  pose.aimDirs.lArm = D.BACK_L;
  pose.aimDirs.lForeArm = v(0.32, 0.14, -0.94);
  pose.aimDirs.rArm = D.BACK_R;
  pose.aimDirs.rForeArm = v(-0.32, 0.14, -0.94);
  pose.aimDirs.lThigh = v(0.1, -0.48, 0.87);
  pose.aimDirs.lShin = v(0, -0.88, -0.47);
  pose.aimDirs.rThigh = v(-0.1, -0.64, -0.76);
  pose.aimDirs.rShin = v(0, -0.86, -0.51);
  pose.afterimage = true;
  pose.blendRate = 32;
}

export function applyStandardVictory(ctx: PoseBuilderContext, pose: PoseTarget) {
  const hop = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 5.2)) * 0.12;
  pose.bodyOffsetY = hop;
  pose.bodyYaw = Math.sin(ctx.t * 2.2) * 0.22;
  pose.aimDirs.rArm = v(-0.35, 0.92, 0.18);
  pose.aimDirs.rForeArm = v(-0.15, 0.98, 0.12);
  pose.aimDirs.lArm = v(0.55, 0.45, 0.35);
  pose.aimDirs.lForeArm = v(0.32, 0.85, 0.3);
  pose.rotDeltas.chest = qe(-0.12, 0, 0);
  pose.blendRate = 14;
}

export function setProp(
  pose: PoseTarget,
  kind: CombatPropKind | null,
  hand: 'right' | 'left' = 'right',
  opts: { tint?: string; scale?: number; swingPitch?: number; swingYaw?: number } = {},
) {
  pose.propKind = kind;
  pose.propHand = hand;
  pose.propTint = opts.tint;
  pose.propScale = opts.scale ?? 1;
  pose.propSwingPitch = opts.swingPitch ?? 0;
  pose.propSwingYaw = opts.swingYaw ?? 0;
}

export function setOffhandProp(
  pose: PoseTarget,
  kind: CombatPropKind | null,
  hand: PropMountTarget = 'left',
  opts: { tint?: string; scale?: number; swingPitch?: number; swingYaw?: number } = {},
) {
  pose.offhandPropKind = kind;
  pose.offhandPropHand = hand;
  pose.offhandPropTint = opts.tint;
  pose.offhandPropScale = opts.scale ?? 1;
  pose.offhandPropSwingPitch = opts.swingPitch ?? 0;
  pose.offhandPropSwingYaw = opts.swingYaw ?? 0;
}

export function setHands(pose: PoseTarget, left: HandPoseMode, right: HandPoseMode = left) {
  pose.lHandPose = left;
  pose.rHandPose = right;
}

export function setExtraSlash(
  pose: PoseTarget,
  style: SlashArcStyle,
  opts: Omit<SlashArcCue, 'style'> = {},
) {
  pose.extraSlashCue = {
    style,
    triggerAt: opts.triggerAt ?? 0.22,
    radius: opts.radius,
    yOffset: opts.yOffset,
    color: opts.color,
    secondary: opts.secondary,
  };
}

export function setTrailing(
  pose: PoseTarget,
  ctx: PoseBuilderContext,
  slot: PoseTarget['strikeSlot'],
  width = 0.3,
) {
  pose.strikeSlot = slot;
  pose.trailActive = ctx.active && !ctx.reducedMotion;
  pose.trailWidth = width;
  if (!pose.snapWindow) pose.snapWindow = [0.16, 0.42];
}

export function setSlash(
  pose: PoseTarget,
  style: SlashArcStyle,
  opts: Omit<SlashArcCue, 'style'> = {},
) {
  pose.slashCue = {
    style,
    triggerAt: opts.triggerAt ?? 0.2,
    radius: opts.radius,
    yOffset: opts.yOffset,
    color: opts.color,
    secondary: opts.secondary,
  };
}

/**
 * Reusable full-body 5-keyframe fighting pose builders.
 * Apex strike frames land at t = 0.28..0.34 to match backend 20Hz startup (50-100ms).
 */
export function buildJabTrack(lunge = 0.28): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyYaw: 0.22, rot: { chest: [0.05, -0.1, 0] } },
    {
      t: 0.14,
      ease: 'easeInBack',
      bodyOffsetZ: -0.06,
      bodyYaw: 0.56,
      bodyPitch: 0.06,
      rot: { spine: [0.06, 0.16, 0], chest: [0.04, 0.34, 0], head: [-0.04, -0.4, 0] },
      aim: { lArm: [0.58, -0.12, -0.8], lForeArm: [0.15, 0.32, 0.93], rArm: [-0.36, -0.08, 0.93], rForeArm: [0.52, 0.68, 0.52], lThigh: [0.18, -0.84, 0.52], rThigh: [-0.18, -0.88, -0.44] },
    },
    {
      // Whip-chamber: elbow drives forward while wrist stays cocked back
      t: 0.21,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.34,
      bodyYaw: -0.08,
      rot: { spine: [0.09, -0.06, 0], chest: [0.1, -0.22, 0] },
      aim: { lArm: [0.18, 0.04, 0.98], lForeArm: [-0.16, 0.52, 0.84] },
    },
    {
      t: 0.3,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.2,
      bodyYaw: -0.48,
      scale: [0.95, 0.97, 1.12],
      rot: { spine: [0.12, -0.22, 0], chest: [0.14, -0.58, 0], head: [-0.16, 0.56, 0] },
      aim: { lArm: [-0.06, 0.1, 0.99], lForeArm: [-0.02, 0.08, 0.99], rArm: [-0.46, -0.26, -0.85], rForeArm: [0.22, 0.68, 0.7], lThigh: [0.16, -0.64, 0.75], rThigh: [-0.18, -0.86, -0.48] },
    },
    {
      // Follow-through recoil settle
      t: 0.44,
      ease: 'easeOutQuad',
      bodyOffsetZ: lunge * 0.92,
      bodyYaw: -0.42,
      scale: [0.98, 0.99, 1.04],
    },
    {
      t: 0.58,
      ease: 'easeOutQuad',
      bodyOffsetZ: lunge * 0.62,
      bodyPitch: 0.14,
      bodyYaw: -0.28,
      scale: [1, 1, 1],
      rot: { spine: [0.06, -0.12, 0], chest: [0.08, -0.32, 0] },
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, scale: [1, 1, 1], rot: { spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0] } },
  ];
}

export function buildCrossTrack(lunge = 0.34): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyYaw: -0.12, rot: { chest: [0.05, 0.1, 0] } },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetZ: -0.08,
      bodyYaw: -0.68,
      bodyPitch: 0.08,
      scale: [1.06, 0.94, 0.96],
      rot: { spine: [0.08, -0.24, 0], chest: [0.08, -0.44, 0], head: [-0.06, 0.52, 0] },
      aim: { rArm: [-0.62, -0.14, -0.77], rForeArm: [-0.12, 0.34, 0.93], lArm: [0.36, -0.08, 0.93], lForeArm: [-0.46, 0.68, 0.56], rThigh: [-0.18, -0.82, -0.54], lThigh: [0.18, -0.8, 0.58] },
    },
    {
      t: 0.22,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.35,
      bodyYaw: 0.08,
      rot: { spine: [0.11, 0.06, 0], chest: [0.12, 0.24, 0] },
      aim: { rArm: [-0.18, 0.04, 0.98], rForeArm: [0.18, 0.48, 0.86] },
    },
    {
      t: 0.32,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.26,
      bodyYaw: 0.62,
      scale: [0.94, 0.96, 1.15],
      rot: { spine: [0.14, 0.28, 0], chest: [0.16, 0.68, 0], head: [-0.2, -0.66, 0] },
      aim: { rArm: [0.08, 0.1, 0.99], rForeArm: [0.02, 0.08, 0.99], lArm: [0.52, -0.26, -0.81], lForeArm: [-0.18, 0.56, 0.8], lThigh: [0.16, -0.58, 0.8], rThigh: [-0.18, -0.84, -0.52] },
    },
    {
      t: 0.45,
      ease: 'easeOutQuad',
      bodyOffsetZ: lunge * 0.9,
      bodyYaw: 0.54,
      scale: [0.98, 0.99, 1.05],
    },
    {
      t: 0.6,
      ease: 'easeOutQuad',
      bodyOffsetZ: lunge * 0.58,
      bodyPitch: 0.16,
      bodyYaw: 0.36,
      scale: [1, 1, 1],
      rot: { spine: [0.08, 0.14, 0], chest: [0.08, 0.36, 0] },
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, scale: [1, 1, 1], rot: { spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0] } },
  ];
}

export function buildSpinKickTrack(jumpH = 0.22, lunge = 0.34): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyRoll: 0, bodyYaw: 0 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetY: -0.07,
      bodyPitch: 0.24,
      bodyYaw: -0.85,
      scale: [1.1, 0.88, 1.06],
      aim: { rThigh: [-0.22, -0.68, -0.7], rShin: [-0.08, -0.84, -0.54], lArm: [0.68, 0.1, 0.72], rArm: [-0.68, 0.1, -0.72] },
    },
    {
      t: 0.34,
      ease: 'easeOutQuint',
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      bodyPitch: -0.34,
      bodyRoll: 0.28,
      bodyYaw: 1.15,
      scale: [0.95, 1.08, 1.06],
      rot: { chest: [-0.14, -0.45, 0.12], head: [0.16, 0.42, 0] },
      aim: { rThigh: [0.08, 0.56, 0.82], rShin: [0.04, 0.64, 0.76], lThigh: [0.12, -0.96, 0.22], lShin: [0.04, -0.88, -0.46], lArm: [0.92, 0.22, -0.25], rArm: [-0.52, -0.22, -0.82] },
    },
    {
      t: 0.66,
      ease: 'easeOutQuad',
      bodyOffsetY: jumpH * 0.32,
      bodyOffsetZ: lunge * 0.45,
      bodyPitch: -0.1,
      bodyRoll: 0.1,
      bodyYaw: 0.42,
      scale: [1, 1, 1],
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyRoll: 0, bodyYaw: 0.22, scale: [1, 1, 1] },
  ];
}

export function buildUppercutTrack(jumpH = 0.52, lunge = 0.26): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetY: -0.13,
      bodyOffsetZ: -0.06,
      bodyPitch: 0.36,
      bodyYaw: -0.5,
      scale: [1.14, 0.84, 1.1],
      aim: { rArm: [-0.36, -0.56, -0.74], rForeArm: [0.12, 0.16, 0.98], lArm: [0.46, -0.12, 0.88] },
    },
    {
      t: 0.34,
      ease: 'easeOutQuint',
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      bodyPitch: -0.18,
      bodyYaw: 0.64,
      scale: [0.92, 1.16, 0.94],
      jawOpen: 0.75,
      rot: { chest: [-0.22, 0.42, 0], head: [-0.14, -0.32, 0] },
      aim: { rArm: [-0.16, 0.98, 0.14], rForeArm: [-0.08, 0.99, 0.1], lArm: [0.48, -0.32, -0.82], rThigh: [-0.14, -0.2, 0.97], rShin: [0, -0.62, -0.78], lThigh: [0.14, -0.94, -0.32] },
    },
    { t: 0.68, ease: 'easeOutQuad', bodyOffsetY: jumpH * 0.55, bodyYaw: 0.24, jawOpen: 0.2, scale: [0.98, 1.04, 0.98] },
    { t: 1.0, ease: 'easeInQuad', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, jawOpen: 0, scale: [1, 1, 1] },
  ];
}

export function buildOverheadSlamTrack(jumpH = 0.2, lunge = 0.32): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08, propSwingPitch: 0 },
    {
      t: 0.18,
      ease: 'easeInBack',
      bodyOffsetY: jumpH,
      bodyPitch: -0.28,
      propSwingPitch: -0.75,
      scale: [0.96, 1.1, 0.96],
      jawOpen: 0.4,
      rot: { chest: [-0.24, 0.18, 0], head: [0.16, -0.14, 0] },
      aim: { rArm: [-0.26, 0.95, 0.16], lArm: [0.28, 0.94, 0.18] },
    },
    {
      t: 0.24,
      ease: 'easeInQuad',
      bodyOffsetY: jumpH * 0.55,
      bodyPitch: 0.04,
      propSwingPitch: -0.24,
      aim: { rArm: [-0.08, 0.62, 0.78], lArm: [0.18, 0.56, 0.8] },
    },
    {
      t: 0.34,
      ease: 'easeOutQuint',
      bodyOffsetY: -0.06,
      bodyOffsetZ: lunge,
      bodyPitch: 0.4,
      propSwingPitch: 0.62,
      scale: [1.14, 0.86, 1.12],
      jawOpen: 0.9,
      rot: { spine: [0.18, 0, 0], chest: [0.28, -0.18, 0], head: [-0.22, 0.14, 0] },
      aim: { rArm: [0.06, -0.44, 0.9], rForeArm: [0, -0.42, 0.91], lArm: [0.36, -0.32, -0.88] },
    },
    { t: 0.46, ease: 'easeOutBack', bodyOffsetY: -0.04, bodyOffsetZ: lunge * 0.88, bodyPitch: 0.34, propSwingPitch: 0.5, scale: [1.06, 0.93, 1.05] },
    { t: 0.65, ease: 'easeOutQuad', bodyOffsetY: -0.02, bodyOffsetZ: lunge * 0.55, bodyPitch: 0.22, propSwingPitch: 0.34, jawOpen: 0.15, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, propSwingPitch: 0, jawOpen: 0, scale: [1, 1, 1] },
  ];
}

export function buildHorizSlashTrack(dirSign: 1 | -1 = 1, lunge = 0.32): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyYaw: dirSign * 0.3, propSwingYaw: 0 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetZ: -0.08,
      bodyYaw: dirSign * 0.78,
      propSwingYaw: dirSign * 0.85,
      rot: { chest: [0.06, dirSign * 0.58, 0], head: [-0.08, -dirSign * 0.52, 0] },
      aim: { rArm: [-0.92 * dirSign, 0.14, -0.35], lArm: [0.46, -0.22, -0.86] },
    },
    {
      t: 0.23,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.38,
      bodyYaw: dirSign * 0.12,
      propSwingYaw: dirSign * 0.18,
      rot: { chest: [0.09, dirSign * 0.08, 0] },
    },
    {
      t: 0.33,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.2,
      bodyYaw: -dirSign * 0.72,
      propSwingYaw: -dirSign * 0.95,
      scale: [0.96, 0.98, 1.12],
      rot: { chest: [0.12, -dirSign * 0.78, 0], head: [-0.14, dirSign * 0.68, 0] },
      aim: { rArm: [0.18 * dirSign, 0.08, 0.98], rForeArm: [0.12 * dirSign, 0.08, 0.99], lArm: [0.5, -0.24, -0.83] },
    },
    { t: 0.45, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.88, bodyYaw: -dirSign * 0.64, propSwingYaw: -dirSign * 0.84, scale: [0.99, 0.99, 1.04] },
    { t: 0.66, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.52, bodyYaw: -dirSign * 0.36, propSwingYaw: -dirSign * 0.45, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, propSwingYaw: 0, scale: [1, 1, 1] },
  ];
}

// =====================================================================
// Full-Body 18-Bone Martial Arts & Kick Choreography Builders
// =====================================================================

export function buildSnapJabTrack(lunge = 0.3): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyYaw: 0.24, rot: { hips: [0, 0, 0], lShoulder: [0, 0, 0] } },
    {
      t: 0.12,
      ease: 'easeInBack',
      bodyOffsetZ: -0.06,
      bodyYaw: 0.48,
      rot: { hips: [0, 0.22, 0], spine: [0.06, 0.14, 0], chest: [0.05, 0.3, 0], head: [-0.04, -0.34, 0], lShoulder: [0, 0.24, 0] },
      aim: { lArm: [0.46, -0.1, -0.88], lForeArm: [0.1, 0.48, 0.87], rArm: [-0.3, -0.12, 0.95], rForeArm: [0.56, 0.68, 0.48] },
    },
    {
      t: 0.2,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.34,
      bodyYaw: -0.08,
      rot: { hips: [0.03, -0.06, 0], lShoulder: [0, -0.12, 0] },
      aim: { lArm: [0.16, 0.06, 0.98], lForeArm: [-0.14, 0.54, 0.83] },
    },
    {
      t: 0.28,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.2,
      bodyYaw: -0.52,
      scale: [0.94, 0.97, 1.13],
      rot: { hips: [0.08, -0.24, 0], spine: [0.1, -0.22, 0], chest: [0.12, -0.56, 0], head: [-0.16, 0.56, 0], lShoulder: [0, -0.36, 0], rFoot: [-0.32, 0, 0] },
      aim: { lArm: [-0.08, 0.1, 0.99], lForeArm: [0, 0.08, 0.99], rArm: [-0.46, -0.24, -0.85], rForeArm: [0.24, 0.64, 0.73], lThigh: [0.16, -0.62, 0.76], lShin: [0.04, -0.94, -0.34], rThigh: [-0.18, -0.84, -0.52] },
    },
    { t: 0.42, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.9, bodyYaw: -0.45, scale: [0.98, 0.99, 1.04] },
    { t: 0.56, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.55, bodyYaw: -0.24, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, rot: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], lShoulder: [0, 0, 0], rFoot: [0, 0, 0] } },
  ];
}

export function buildCorkscrewCrossTrack(lunge = 0.38): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyYaw: -0.18, rot: { hips: [0, 0, 0], rShoulder: [0, 0, 0] } },
    {
      t: 0.15,
      ease: 'easeInBack',
      bodyOffsetZ: -0.1,
      bodyYaw: -0.78,
      bodyPitch: 0.1,
      scale: [1.08, 0.92, 0.96],
      rot: { hips: [0, -0.36, 0], spine: [0.08, -0.26, 0], chest: [0.1, -0.48, 0], head: [-0.08, 0.56, 0], rShoulder: [0, -0.32, 0] },
      aim: { rArm: [-0.66, -0.14, -0.74], rForeArm: [-0.18, 0.28, 0.94], lArm: [0.32, -0.06, 0.94], lForeArm: [-0.52, 0.66, 0.54] },
    },
    {
      t: 0.22,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.34,
      bodyYaw: 0.04,
      rot: { hips: [0.05, 0.06, 0], rShoulder: [0, 0.14, 0] },
      aim: { rArm: [-0.18, 0.06, 0.98], rForeArm: [0.18, 0.48, 0.86] },
    },
    {
      t: 0.31,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.28,
      bodyYaw: 0.72,
      scale: [0.92, 0.95, 1.17],
      rot: { hips: [0.12, 0.38, 0], spine: [0.14, 0.28, 0], chest: [0.18, 0.7, 0], head: [-0.22, -0.72, 0], rShoulder: [0, 0.44, 0], rFoot: [-0.45, 0.2, 0] },
      aim: { rArm: [0.1, 0.12, 0.99], rForeArm: [0, 0.08, 0.99], lArm: [0.54, -0.28, -0.79], lForeArm: [-0.16, 0.54, 0.82], lThigh: [0.16, -0.54, 0.82], rThigh: [-0.18, -0.82, -0.55] },
    },
    { t: 0.44, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.88, bodyYaw: 0.62, scale: [0.97, 0.99, 1.06] },
    { t: 0.62, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.52, bodyYaw: 0.34, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, rot: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], rShoulder: [0, 0, 0], rFoot: [0, 0, 0] } },
  ];
}

export function buildHookPunchTrack(side: 1 | -1 = 1, lunge = 0.34): readonly PoseKeyframe[] {
  const s = side;
  return [
    { t: 0.0, bodyYaw: -s * 0.32, bodyOffsetZ: 0 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetZ: -0.08,
      bodyYaw: -s * 0.88,
      scale: [1.1, 0.92, 1.02],
      rot: { hips: [0, -s * 0.4, 0], chest: [0.06, -s * 0.52, 0], head: [-0.08, s * 0.5, 0] },
      aim: s > 0
        ? { rArm: [-0.94, 0.16, -0.3], rForeArm: [0.22, 0.14, 0.96], lArm: [0.34, -0.1, 0.93] }
        : { lArm: [0.94, 0.16, -0.3], lForeArm: [-0.22, 0.14, 0.96], rArm: [-0.34, -0.1, 0.93] },
    },
    {
      t: 0.23,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.36,
      bodyYaw: 0.06,
      rot: { hips: [0.02, 0.04, 0], chest: [0.08, 0.14, 0] },
    },
    {
      t: 0.32,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: 0.22,
      bodyYaw: s * 0.82,
      scale: [0.96, 0.96, 1.14],
      rot: { hips: [0.06, s * 0.36, 0], chest: [0.12, s * 0.68, 0], head: [-0.14, -s * 0.62, 0] },
      aim: s > 0
        ? { rArm: [0.46, 0.16, 0.87], rForeArm: [0.76, 0.12, 0.64], lArm: [0.5, -0.26, -0.82] }
        : { lArm: [-0.46, 0.16, 0.87], lForeArm: [-0.76, 0.12, 0.64], rArm: [-0.5, -0.26, -0.82] },
    },
    { t: 0.46, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.84, bodyYaw: s * 0.72, scale: [0.99, 0.99, 1.04] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, scale: [1, 1, 1], rot: { hips: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0] } },
  ];
}

export function applyGatlingFlurryPose(ctx: PoseBuilderContext, pose: PoseTarget, speed = 42, lunge = 0.24) {
  const osc = Math.sin(ctx.t * speed);
  const punchActive = ctx.p > 0.12 && ctx.p < 0.84;
  pose.bodyOffsetZ = punchActive ? lunge : lunge * 0.2;
  pose.bodyPitch = punchActive ? 0.24 : 0.08;
  pose.bodyYaw = punchActive ? osc * 0.36 : 0.2;
  pose.rotDeltas.hips = qe(0, punchActive ? osc * 0.18 : 0, 0);
  pose.rotDeltas.chest = qe(0.1, punchActive ? osc * 0.38 : 0, 0);
  pose.aimDirs.lArm = osc > 0
    ? v(-0.08, 0.12, 0.99)
    : v(0.45, -0.1, -0.88);
  pose.aimDirs.lForeArm = osc > 0 ? v(0, 0.08, 0.99) : v(0.12, 0.45, 0.88);
  pose.aimDirs.rArm = osc <= 0
    ? v(0.08, 0.12, 0.99)
    : v(-0.45, -0.1, -0.88);
  pose.aimDirs.rForeArm = osc <= 0 ? v(0, 0.08, 0.99) : v(-0.12, 0.45, 0.88);
  applyStanceLegs(pose);
  pose.blendRate = 48;
}

export function buildFrontSnapKickTrack(lunge = 0.32): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0.06 },
    {
      // Chamber knee high!
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetZ: -0.06,
      bodyPitch: -0.08,
      aim: { rThigh: [-0.08, 0.25, 0.96], rShin: [0, -0.92, -0.38], lThigh: [0.1, -0.94, 0.32], lArm: [0.4, -0.1, 0.91], rArm: [-0.4, -0.1, 0.91] },
    },
    {
      // Whip-chamber: knee snaps ahead while shin stays tucked
      t: 0.23,
      ease: 'easeInQuad',
      bodyOffsetZ: lunge * 0.32,
      bodyPitch: -0.18,
      aim: { rThigh: [-0.06, 0.36, 0.93], rShin: [0, -0.62, -0.78] },
    },
    {
      // Explosive snap extension!
      t: 0.32,
      ease: 'easeOutQuint',
      bodyOffsetZ: lunge,
      bodyPitch: -0.32,
      bodyOffsetY: 0.06,
      scale: [0.95, 1.05, 1.08],
      rot: { hips: [-0.18, 0.14, 0], chest: [-0.16, -0.18, 0], rFoot: [0.55, 0, 0] },
      aim: { rThigh: [-0.04, 0.34, 0.94], rShin: [0, 0.3, 0.95], lThigh: [0.12, -0.96, 0.18], lShin: [0.02, -0.92, -0.38], lArm: [0.68, -0.18, -0.7], rArm: [-0.36, -0.22, -0.9] },
    },
    { t: 0.44, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.86, bodyPitch: -0.24, scale: [0.99, 1.02, 1.03] },
    { t: 0.56, ease: 'easeOutQuad', bodyOffsetZ: lunge * 0.45, bodyPitch: -0.1, scale: [1, 1, 1], aim: { rThigh: [-0.08, 0.12, 0.99], rShin: [0, -0.9, -0.42] } },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyOffsetY: 0, rot: { hips: [0, 0, 0], chest: [0, 0, 0], rFoot: [0, 0, 0] } },
  ];
}

export function buildRoundhouseKickTrack(jumpH = 0.24, lunge = 0.38): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetY: -0.06,
      bodyYaw: -0.82,
      bodyRoll: -0.12,
      scale: [1.08, 0.9, 1.04],
      rot: { hips: [0, -0.42, 0] },
      aim: { rThigh: [-0.28, -0.1, 0.95], rShin: [-0.1, -0.92, -0.38], lArm: [0.55, 0.18, 0.81], rArm: [-0.55, 0.18, -0.81] },
    },
    {
      t: 0.24,
      ease: 'easeInQuad',
      bodyOffsetY: jumpH * 0.45,
      bodyOffsetZ: lunge * 0.32,
      bodyRoll: 0.18,
      bodyYaw: 0.18,
      aim: { rThigh: [-0.32, 0.22, 0.92], rShin: [-0.18, -0.56, -0.8] },
    },
    {
      t: 0.34,
      ease: 'easeOutQuint',
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      bodyPitch: -0.28,
      bodyRoll: 0.48,
      bodyYaw: 1.24,
      scale: [0.95, 1.08, 1.08],
      rot: { hips: [0, 0.56, 0.3], chest: [-0.12, -0.48, 0.16], rFoot: [0.72, 0, 0] },
      aim: { rThigh: [-0.42, 0.52, 0.74], rShin: [-0.36, 0.58, 0.72], lThigh: [0.16, -0.95, 0.2], lArm: [0.92, 0.22, -0.25], rArm: [-0.52, -0.22, -0.82] },
    },
    { t: 0.46, ease: 'easeOutQuad', bodyOffsetY: jumpH * 0.8, bodyOffsetZ: lunge * 0.86, bodyRoll: 0.38, bodyYaw: 1.05, scale: [0.98, 1.03, 1.03] },
    { t: 0.64, ease: 'easeOutQuad', bodyOffsetY: jumpH * 0.28, bodyOffsetZ: lunge * 0.45, bodyRoll: 0.14, bodyYaw: 0.45, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyRoll: 0, bodyYaw: 0.22, rot: { hips: [0, 0, 0], chest: [0, 0, 0], rFoot: [0, 0, 0] } },
  ];
}

export function buildLowSweepKickTrack(lunge = 0.34): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
    {
      t: 0.16,
      ease: 'easeInBack',
      bodyOffsetY: -0.22,
      bodyPitch: 0.24,
      bodyYaw: -0.9,
      scale: [1.14, 0.82, 1.12],
      aim: { lThigh: [0.3, -0.32, 0.9], lShin: [0.1, -0.94, -0.32], rThigh: [-0.32, -0.42, 0.85], rArm: [-0.5, -0.5, -0.7], lArm: [0.5, -0.5, 0.7] },
    },
    {
      t: 0.38,
      ease: 'easeOutQuint',
      bodyOffsetY: -0.24,
      bodyOffsetZ: lunge,
      bodyPitch: 0.28,
      bodyYaw: Math.PI * 1.45,
      scale: [1.1, 0.84, 1.1],
      aim: { rThigh: [-0.45, -0.52, 0.72], rShin: [-0.28, -0.38, 0.88], lThigh: [0.22, -0.36, 0.9], lShin: [0.05, -0.94, -0.32] },
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: Math.PI * 2.0, scale: [1, 1, 1] },
  ];
}

export function buildAxeKickTrack(jumpH = 0.32, lunge = 0.32): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
    {
      // Sky-high crescent raise
      t: 0.2,
      ease: 'easeInBack',
      bodyOffsetY: jumpH,
      bodyPitch: -0.38,
      scale: [0.94, 1.12, 0.94],
      aim: { rThigh: [-0.08, 0.92, 0.38], rShin: [0, 0.94, 0.34], lArm: [0.85, 0.22, -0.46], rArm: [-0.85, 0.22, -0.46] },
    },
    {
      // Whip-down heel smash!
      t: 0.38,
      ease: 'easeOutQuint',
      bodyOffsetY: -0.06,
      bodyOffsetZ: lunge,
      bodyPitch: 0.34,
      scale: [1.14, 0.86, 1.12],
      rot: { rFoot: [-0.48, 0, 0] },
      aim: { rThigh: [-0.04, -0.34, 0.94], rShin: [0, -0.38, 0.92], lThigh: [0.16, -0.94, -0.3], lArm: [0.55, -0.25, -0.78] },
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, scale: [1, 1, 1], rot: { rFoot: [0, 0, 0] } },
  ];
}

export function buildTornadoKickTrack(jumpH = 0.44, lunge = 0.38): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
    {
      t: 0.14,
      ease: 'easeInBack',
      bodyOffsetY: -0.1,
      bodyPitch: 0.28,
      bodyYaw: -0.65,
      scale: [1.12, 0.86, 1.08],
    },
    {
      t: 0.38,
      ease: 'easeOutQuint',
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      bodyPitch: -0.22,
      bodyRoll: 0.42,
      bodyYaw: Math.PI * 1.4,
      scale: [0.94, 1.1, 1.04],
      rot: { rFoot: [0.7, 0, 0] },
      aim: { rThigh: [-0.36, 0.56, 0.74], rShin: [-0.28, 0.62, 0.73], lThigh: [0.18, -0.38, 0.9], lShin: [0.04, -0.84, -0.52], lArm: [0.92, 0.2, -0.3], rArm: [-0.92, 0.2, -0.3] },
    },
    { t: 0.76, ease: 'easeOutQuad', bodyOffsetY: jumpH * 0.24, bodyYaw: Math.PI * 1.9, bodyRoll: 0.08, scale: [1, 1, 1] },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyRoll: 0, bodyYaw: Math.PI * 2.0, rot: { rFoot: [0, 0, 0] } },
  ];
}

export function buildBackflipKickTrack(jumpH = 0.52, lunge = 0.28): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyPitch: 0.08, bodyOffsetY: 0, bodyOffsetZ: 0 },
    {
      t: 0.14,
      ease: 'easeInBack',
      bodyPitch: 0.38,
      bodyOffsetY: -0.1,
      scale: [1.14, 0.84, 1.08],
    },
    {
      t: 0.38,
      ease: 'easeOutQuint',
      bodyPitch: -Math.PI,
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      rot: { rFoot: [0.75, 0, 0] },
      aim: { rThigh: [0.06, 0.56, 0.82], rShin: [0, 0.62, 0.78], lThigh: [0.12, -0.9, -0.4] },
    },
    { t: 0.74, ease: 'easeInQuad', bodyPitch: -Math.PI * 1.9, bodyOffsetY: jumpH * 0.2 },
    { t: 1.0, ease: 'easeInOutCubic', bodyPitch: -Math.PI * 2.0, bodyOffsetY: 0, bodyOffsetZ: 0, scale: [1, 1, 1], rot: { rFoot: [0, 0, 0] } },
  ];
}

export function buildDropkickTrack(jumpH = 0.36, lunge = 0.44): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
    { t: 0.14, ease: 'easeInBack', bodyOffsetY: -0.08, bodyPitch: 0.28, scale: [1.1, 0.88, 1.08] },
    {
      t: 0.34,
      ease: 'easeOutQuint',
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      bodyPitch: -1.18,
      scale: [0.94, 0.96, 1.18],
      rot: { lFoot: [0.65, 0, 0], rFoot: [0.65, 0, 0] },
      aim: { lThigh: [0.1, 0.1, 0.99], lShin: [0, 0.08, 0.99], rThigh: [-0.1, 0.1, 0.99], rShin: [0, 0.08, 0.99], lArm: [0.75, 0.22, -0.62], rArm: [-0.75, 0.22, -0.62] },
    },
    { t: 0.72, ease: 'easeOutQuad', bodyOffsetY: 0.08, bodyPitch: -0.35, bodyOffsetZ: lunge * 0.4 },
    { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, scale: [1, 1, 1], rot: { lFoot: [0, 0, 0], rFoot: [0, 0, 0] } },
  ];
}

export function buildCapoeiraCartwheelKickTrack(jumpH = 0.38, lunge = 0.36): readonly PoseKeyframe[] {
  return [
    { t: 0.0, bodyRoll: 0, bodyOffsetY: 0, bodyOffsetZ: 0 },
    { t: 0.16, ease: 'easeInBack', bodyRoll: 0.65, bodyOffsetY: -0.08, aim: { lArm: [0.35, -0.9, 0.25], rArm: [-0.75, 0.45, 0.45] } },
    {
      t: 0.42,
      ease: 'easeOutQuint',
      bodyRoll: Math.PI * 1.15,
      bodyOffsetY: jumpH,
      bodyOffsetZ: lunge,
      rot: { rFoot: [0.68, 0, 0] },
      aim: { rThigh: [-0.4, 0.45, 0.8], rShin: [-0.35, 0.48, 0.8], lThigh: [0.22, -0.82, 0.52] },
    },
    { t: 1.0, ease: 'easeInOutCubic', bodyRoll: Math.PI * 2.0, bodyOffsetY: 0, bodyOffsetZ: 0, rot: { rFoot: [0, 0, 0] } },
  ];
}
