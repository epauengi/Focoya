import {
  applyStandardJump,
  sampleKeyframeTrack,
  setExtraSlash,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_BIG_SLAP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
  { t: 0.14, ease: 'easeInBack', bodyYaw: 0.48, bodyOffsetZ: -0.08, scale: [1.08, 0.94, 0.96], aim: { rArm: [-0.88, 0.2, -0.4], lArm: [0.55, -0.1, 0.82] } },
  { t: 0.34, ease: 'easeOutQuint', bodyYaw: -0.68, bodyOffsetZ: 0.36, scale: [1.14, 0.96, 1.18], aim: { rArm: [0.22, 0.1, 0.97], lArm: [0.65, -0.22, -0.72] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
];

const COMBO2_BELLY_BUMP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0, scale: [1, 1, 1] },
  { t: 0.16, ease: 'easeInBack', bodyOffsetZ: -0.1, bodyPitch: 0.14, scale: [1.12, 0.9, 0.92], aim: { lArm: [0.7, 0.1, -0.7], rArm: [-0.7, 0.1, -0.7] } },
  { t: 0.34, ease: 'easeOutQuint', bodyOffsetZ: 0.44, bodyPitch: -0.22, scale: [1.22, 0.95, 1.38], aim: { lArm: [0.85, 0.12, -0.5], rArm: [-0.85, 0.12, -0.5] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0, scale: [1, 1, 1] },
];

const COMBO3_HEAD_CRUSH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
  { t: 0.16, ease: 'easeInBack', bodyPitch: -0.28, bodyOffsetZ: -0.1, scale: [1.12, 1.08, 0.95], aim: { lArm: [0.32, 0.94, 0.1], rArm: [-0.32, 0.94, 0.1] } },
  { t: 0.36, ease: 'easeOutQuint', bodyPitch: 0.64, bodyOffsetZ: 0.42, scale: [1.22, 0.78, 1.24], aim: { lArm: [0.18, -0.5, 0.84], rArm: [-0.18, -0.5, 0.84] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
];

const SKILL1_BODY_SLAM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, scale: [1, 1, 1] },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: -0.1, scale: [1.2, 0.8, 1.2] },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.8, bodyPitch: -0.14, scale: [0.92, 1.18, 0.94], aim: { lArm: [0.85, 0.25, 0.45], rArm: [-0.85, 0.25, 0.45] } },
  { t: 0.6, ease: 'easeInQuad', bodyOffsetY: -0.1, bodyPitch: 0.2, scale: [1.44, 0.56, 1.42] },
  { t: 1.0, ease: 'easeOutBack', bodyOffsetY: 0, bodyPitch: 0, scale: [1, 1, 1] },
];

const SKILL2_REST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetY: 0, scale: [1, 1, 1] },
  { t: 0.22, ease: 'easeOutQuint', bodyPitch: -1.36, bodyOffsetY: 0.24, scale: [1.08, 1.0, 1.08] },
  { t: 0.78, ease: 'linear', bodyPitch: -1.36, bodyOffsetY: 0.24, scale: [1.18, 1.0, 1.18] },
  { t: 1.0, ease: 'easeOutBack', bodyPitch: 0, bodyOffsetY: 0, scale: [1, 1, 1] },
];

const ULTIMATE_GIGA_IMPACT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0, scale: [1, 1, 1] },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetY: 1.05, bodyPitch: -0.24, scale: [0.94, 1.18, 0.94] },
  { t: 0.58, ease: 'easeInQuad', bodyOffsetY: -0.12, bodyPitch: 0.24, scale: [1.48, 0.52, 1.46] },
  { t: 1.0, ease: 'easeOutBack', bodyOffsetY: 0, bodyPitch: 0, scale: [1, 1, 1] },
];

export const snorlaxMoveset: CharacterMoveset = {
  sourceRef: 'Pokémon UNITE / Super Smash Bros.',
  styleSummary: 'Tay chân auto-rig Yokozuna, bước giậm Shiko, tát Harite, húc bụng & địa chấn Giga Impact',
  vfxSignature: 'seismic_earth',
  heavyFootsteps: true,
  idle(ctx, pose) {
    const breath = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 1.9) * 0.045;
    pose.scaleX = 1 + breath;
    pose.scaleZ = 1 + breath;
    pose.scaleY = 1 - breath * 0.4;
    pose.aimDirs.lArm = v(0.68, -0.45 + breath, 0.54);
    pose.aimDirs.rArm = v(-0.68, -0.45 + breath, 0.54);
    pose.blendRate = 8;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 0.55 : ctx.t * 7.8;
    const s = Math.sin(phase);
    const stomp = Math.abs(Math.cos(phase));
    pose.bodyRoll = s * 0.14;
    pose.bodyPitch = ctx.isBackstepping ? -0.1 : 0.22;
    pose.bodyOffsetY = stomp * 0.08 * ctx.h;
    pose.scaleY = 1 - (1 - stomp) * 0.1;
    pose.scaleX = 1 + (1 - stomp) * 0.08;
    pose.aimDirs.lThigh = v(0.24, -0.74, s * 0.72);
    pose.aimDirs.rThigh = v(-0.24, -0.74, -s * 0.72);
    pose.aimDirs.lArm = v(0.75, -0.25, -s * 0.65);
    pose.aimDirs.rArm = v(-0.75, -0.25, s * 0.65);
    pose.blendRate = 18;
  },
  crouch(ctx, pose) {
    pose.bodyOffsetY = -0.1 * ctx.h;
    pose.scaleY = 0.68;
    pose.scaleX = 1.24;
    pose.scaleZ = 1.24;
    pose.aimDirs.lArm = v(0.45, -0.1, 0.88);
    pose.aimDirs.rArm = v(-0.45, -0.1, 0.88);
    pose.blendRate = 18;
  },
  dash(ctx, pose) {
    // Rolling Belly-Avalanche dash!
    pose.bodyPitch = ctx.p * Math.PI * 2;
    pose.bodyOffsetY = 0.08;
    pose.scaleZ = 1.18;
    pose.afterimage = true;
    pose.blendRate = 28;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    sampleKeyframeTrack(COMBO1_BIG_SLAP, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.6, yOffset: 1.0, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.42);
    pose.blendRate = 34;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_BELLY_BUMP, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.66, yOffset: 0.9, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'hips', 0.48);
    pose.blendRate = 34;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_HEAD_CRUSH, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.82, yOffset: 1.05, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.8, yOffset: 0.45, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'head', 0.5);
    pose.blendRate = 36;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_BODY_SLAM, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.1, yOffset: 0.4, triggerAt: 0.5 });
    setTrailing(pose, ctx, 'hips', 0.54);
    pose.blendRate = 34;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_REST, ctx.p, pose);
    pose.blendRate = 22;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_GIGA_IMPACT, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.45, yOffset: 0.45, triggerAt: 0.48 });
    setExtraSlash(pose, 'vert', { radius: 2.15, yOffset: 1.0, triggerAt: 0.48 });
    setTrailing(pose, ctx, 'hips', 0.62);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    pose.bodyPitch = -0.25;
    pose.scaleX = 1 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3) * 0.06);
    pose.aimDirs.lArm = v(0.45, -0.35 + Math.sin(ctx.t * 6) * 0.14, 0.82);
    pose.aimDirs.rArm = v(-0.45, -0.35 + Math.sin(ctx.t * 6) * 0.14, 0.82);
    pose.blendRate = 10;
  },
};
