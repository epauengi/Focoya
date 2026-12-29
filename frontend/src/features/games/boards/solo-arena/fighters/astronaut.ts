import {
  applyGuardCrouch,
  applyStanceLegs,
  applyStandardJump,
  applyStandardVictory,
  buildCorkscrewCrossTrack,
  buildDropkickTrack,
  buildSnapJabTrack,
  qe,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_JAB = buildSnapJabTrack(0.3);
const COMBO2_CROSS = buildCorkscrewCrossTrack(0.36);
const AERIAL_JET_DROP = buildDropkickTrack(0.2, 0.42);

const COMBO3_THRUSTER_HOOK: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0 },
  {
    t: 0.16,
    ease: 'easeInBack',
    bodyOffsetY: -0.1,
    bodyOffsetZ: -0.08,
    bodyPitch: 0.24,
    bodyYaw: -0.82,
    scale: [1.1, 0.88, 1.08],
    aim: { rArm: [-0.72, -0.18, -0.66], lArm: [0.46, -0.18, 0.86] },
  },
  {
    t: 0.34,
    ease: 'easeOutQuint',
    bodyOffsetY: 0.26,
    bodyOffsetZ: 0.44,
    bodyPitch: 0.34,
    bodyYaw: 0.72,
    scale: [0.92, 0.96, 1.18],
    rot: { chest: [0.16, 0.65, 0], head: [-0.22, -0.58, 0] },
    aim: { rArm: [0.06, 0.1, 0.99], rForeArm: [0, 0.08, 0.99], lArm: [0.56, -0.24, -0.79] },
  },
  { t: 0.66, ease: 'easeOutQuad', bodyOffsetY: 0.08, bodyOffsetZ: 0.22, bodyPitch: 0.18, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.2, scale: [1, 1, 1] },
];

const SKILL1_PLASMA_SHOT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.15 },
  {
    t: 0.18,
    ease: 'easeInBack',
    bodyOffsetZ: 0.1,
    bodyPitch: 0.14,
    aim: { rArm: [-0.08, 0.08, 0.99], rForeArm: [0, 0.08, 0.99], lArm: [0.24, -0.02, 0.97], lForeArm: [0, 0.08, 0.99] },
  },
  {
    t: 0.34,
    ease: 'easeOutQuint',
    bodyOffsetZ: -0.24,
    bodyPitch: -0.24,
    scale: [1.06, 0.95, 1.06],
    rot: { chest: [-0.14, -0.18, 0] },
    aim: { rArm: [0, 0.18, 0.98], lArm: [0.26, 0.08, 0.96] },
  },
  { t: 0.7, ease: 'easeOutQuad', bodyOffsetZ: -0.08, bodyPitch: -0.06, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.2 },
];

const SKILL2_GRAVITY_PULSE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.06, bodyPitch: 0.08 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: -0.1, bodyPitch: 0.32, scale: [1.14, 0.84, 1.12], aim: { lArm: [0.34, -0.14, 0.93], rArm: [-0.34, -0.14, 0.93] } },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetY: 0.38, bodyPitch: -0.22, scale: [0.94, 1.12, 0.96], aim: { lArm: [0.94, 0.22, -0.24], rArm: [-0.94, 0.22, -0.24] } },
  { t: 0.72, ease: 'easeOutQuad', bodyOffsetY: 0.18, bodyPitch: -0.08, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.06, bodyPitch: 0.08 },
];

const ULTIMATE_ORBITAL_CANNON: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.06, propScale: 1.28 },
  { t: 0.2, ease: 'easeInBack', bodyOffsetY: 0.34, bodyPitch: -0.12, propScale: 1.58, jawOpen: 0.5, aim: { rArm: [0, 0.08, 0.99], lArm: [0.24, 0.02, 0.97] } },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.26, bodyOffsetZ: -0.28, bodyPitch: -0.28, propScale: 1.72, jawOpen: 0.92, scale: [1.1, 0.94, 1.1], aim: { rArm: [0, 0.12, 0.99], lArm: [0.22, 0.04, 0.97] } },
  { t: 0.78, ease: 'easeOutQuad', bodyOffsetY: 0.16, bodyOffsetZ: -0.12, bodyPitch: -0.1, propScale: 1.48, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.06, bodyOffsetZ: 0, bodyPitch: 0.08, propScale: 1.2, jawOpen: 0, scale: [1, 1, 1] },
];

export const astronautMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Orbital Ranger Lore',
  styleSummary: 'Bước nhảy trọng lực thấp, đấm phản lực thruster, súng Plasma & Pháo Vệ Tinh Mặt Trời',
  vfxSignature: 'solar_plasma',
  idle(ctx, pose) {
    const float = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.4) * 0.05;
    pose.bodyOffsetY = 0.08 + float;
    pose.bodyYaw = 0.24 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 1.8) * 0.05);
    pose.rotDeltas.chest = qe(0.04, -0.12, 0);
    pose.aimDirs.lArm = v(0.46, -0.35 + float * 0.8, 0.8);
    pose.aimDirs.lForeArm = v(-0.14, 0.62, 0.77);
    pose.aimDirs.rArm = v(-0.5, -0.3 + float * 0.8, 0.8);
    pose.aimDirs.rForeArm = v(0.16, 0.58, 0.8);
    applyStanceLegs(pose);
    setHands(pose, 'fist', 'fist');
    pose.blendRate = 10;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 0.72 : ctx.t * 9.8;
    const hop = Math.abs(Math.sin(phase));
    const s = Math.sin(phase);
    pose.bodyOffsetY = hop * 0.18 * ctx.h;
    pose.bodyPitch = ctx.isBackstepping ? -0.12 : 0.28;
    pose.rotDeltas.chest = qe(0.06, s * 0.2, 0);
    pose.aimDirs.lThigh = v(0.12, -0.74, s * 0.68);
    pose.aimDirs.lShin = v(0.04, -0.88, Math.max(-0.72, -s * 0.45 - 0.25));
    pose.aimDirs.rThigh = v(-0.12, -0.74, -s * 0.68);
    pose.aimDirs.rShin = v(-0.04, -0.88, Math.max(-0.72, s * 0.45 - 0.25));
    pose.aimDirs.lArm = v(0.48, -0.22, -s * 0.62);
    pose.aimDirs.lForeArm = v(-0.06, 0.56, 0.82);
    pose.aimDirs.rArm = v(-0.48, -0.22, s * 0.62);
    pose.aimDirs.rForeArm = v(0.06, 0.56, 0.82);
    pose.blendRate = 18;
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    pose.bodyPitch = 0.76;
    pose.bodyOffsetY = 0.2;
    pose.scaleZ = 1.18;
    pose.aimDirs.lArm = v(0.42, -0.25, -0.87);
    pose.aimDirs.rArm = v(-0.42, -0.25, -0.87);
    pose.afterimage = true;
    pose.blendRate = 28;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      sampleKeyframeTrack(AERIAL_JET_DROP, ctx.p, pose);
      setSlash(pose, 'thrust', { radius: 1.5, yOffset: 0.96, triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rFoot', 0.38);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_JAB, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.24, yOffset: 1.1, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'lHand', 0.32);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_CROSS, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.36, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.34);
    pose.blendRate = 40;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_THRUSTER_HOOK, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.6, yOffset: 1.12, triggerAt: 0.24 });
    pose.afterimage = ctx.p > 0.18 && ctx.p < 0.5;
    setTrailing(pose, ctx, 'rHand', 0.46);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    setProp(pose, 'plasma_gun', 'right', { tint: '#fb923c', scale: 1.3 });
    sampleKeyframeTrack(SKILL1_PLASMA_SHOT, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.4, yOffset: 1.12, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.42);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_GRAVITY_PULSE, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.9, yOffset: 0.9, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'rHand', 0.46);
    pose.blendRate = 34;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'plasma_gun', 'right', { tint: '#facc15', scale: 1.6 });
    sampleKeyframeTrack(ULTIMATE_ORBITAL_CANNON, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 2.15, yOffset: 1.15, triggerAt: 0.28 });
    setExtraSlash(pose, 'spin', { radius: 1.95, yOffset: 1.0, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    pose.bodyPitch = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.2) * 0.2;
    applyStandardVictory(ctx, pose);
  },
};
