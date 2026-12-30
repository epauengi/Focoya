import {
  applyGatlingFlurryPose,
  applyGuardCrouch,
  applyStandardJump,
  buildLowSweepKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO2_SLIP_KICK = buildLowSweepKickTrack(0.28);

const COMBO3_DIZZY: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0 },
  { t: 0.36, ease: 'linear', bodyYaw: Math.PI * 1.4, bodyRoll: 0.24, jawOpen: 0.6, aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 1.0, ease: 'easeOutQuad', bodyYaw: Math.PI * 2.0, bodyRoll: 0, jawOpen: 0 },
];

const SKILL2_HEADACHE_BURST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyOffsetY: 0 },
  { t: 0.22, ease: 'easeInBack', bodyPitch: 0.28, bodyOffsetY: -0.06, jawOpen: 0.75, aim: { lArm: [0.22, 0.78, 0.58], rArm: [-0.22, 0.78, 0.58] } },
  { t: 0.4, ease: 'easeOutQuint', bodyPitch: -0.34, bodyOffsetY: 0.3, jawOpen: 0.98, scale: [1.16, 1.08, 1.14], aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0, bodyOffsetY: 0, jawOpen: 0, scale: [1, 1, 1] },
];

const ULTIMATE_PSYCHIC_STORM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0 },
  { t: 0.24, ease: 'easeOutBack', bodyOffsetY: 0.56, jawOpen: 0.85, aim: { lArm: [0.24, 0.76, 0.6], rArm: [-0.24, 0.76, 0.6], lThigh: [0.42, -0.25, 0.87], rThigh: [-0.42, -0.25, 0.87], lShin: [-0.55, -0.82, 0.12], rShin: [0.55, -0.82, 0.12] } },
  { t: 0.58, ease: 'easeInOutCubic', bodyOffsetY: 0.64, jawOpen: 1.0, scale: [1.14, 1.08, 1.14], aim: { lArm: [0.92, 0.35, 0.1], rArm: [-0.92, 0.35, 0.1], lThigh: [0.45, -0.22, 0.86], rThigh: [-0.45, -0.22, 0.86], lShin: [-0.58, -0.8, 0.12], rShin: [0.58, -0.8, 0.12] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, jawOpen: 0, scale: [1, 1, 1] },
];

export const psyduckMoveset: CharacterMoveset = {
  sourceRef: 'Pokémon UNITE / Anime',
  styleSummary: 'Vừa chạy vừa vẫy tay hoảng loạn, cào Fury Swipes, ôm đầu Confusion & Psychic Storm',
  vfxSignature: 'psychic',
  idle(ctx, pose) {
    pose.bodyRoll = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.8) * 0.12;
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 3.8)) * 0.03;
    pose.jawOpen = 0.25;
    pose.aimDirs.lArm = v(0.28, 0.55, 0.78);
    pose.aimDirs.lForeArm = v(-0.45, 0.85, 0.25);
    pose.aimDirs.rArm = v(-0.28, 0.55, 0.78);
    pose.aimDirs.rForeArm = v(0.45, 0.85, 0.25);
    setHands(pose, 'open', 'open');
    pose.blendRate = 12;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.15 : ctx.t * 17;
    const s = Math.sin(phase);
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.28;
    pose.bodyRoll = s * 0.2;
    pose.jawOpen = 0.45;
    pose.bodyOffsetY = Math.abs(Math.cos(phase)) * 0.065 * ctx.h;
    pose.aimDirs.lArm = v(0.75, 0.35 + s * 0.45, 0.35);
    pose.aimDirs.rArm = v(-0.75, 0.35 - s * 0.45, 0.35);
    pose.aimDirs.lThigh = v(0.18, -0.78, s * 0.62);
    pose.aimDirs.rThigh = v(-0.18, -0.78, -s * 0.62);
    pose.blendRate = 24;
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.14);
    pose.aimDirs.lArm = v(0.3, 0.65, 0.68);
    pose.aimDirs.rArm = v(-0.3, 0.65, 0.68);
  },
  dash(ctx, pose) {
    // Tripping belly-slide dash!
    pose.bodyPitch = 0.92;
    pose.bodyOffsetY = -0.12 * ctx.h;
    pose.aimDirs.lArm = v(0.94, 0.2, -0.25);
    pose.aimDirs.rArm = v(-0.94, 0.2, -0.25);
    pose.afterimage = true;
    pose.blendRate = 30;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    // Panicked Fury-Swipes scratch flurry!
    applyGatlingFlurryPose(ctx, pose, 44, 0.22);
    setHands(pose, 'claw', 'claw');
    setSlash(pose, 'claw_x', { radius: 1.28, yOffset: 0.88, triggerAt: 0.18 });
    setTrailing(pose, ctx, 'lHand', 0.32);
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_SLIP_KICK, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.4, yOffset: 0.55, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.34);
    pose.blendRate = 38;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_DIZZY, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.6, yOffset: 0.9, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.38);
    pose.blendRate = 36;
  },
  skill1(ctx, pose) {
    const vibe = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 50) * 0.07;
    pose.bodyRoll = vibe;
    pose.bodyPitch = 0.16;
    pose.jawOpen = 0.65;
    pose.aimDirs.lArm = v(0.24, 0.72, 0.65);
    pose.aimDirs.rArm = v(-0.24, 0.72, 0.65);
    setTrailing(pose, ctx, 'head', 0.36);
    pose.blendRate = 30;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_HEADACHE_BURST, ctx.p, pose);
    if (ctx.p < 0.26) pose.bodyRoll = Math.sin(ctx.t * 52) * 0.1;
    setSlash(pose, 'spin', { radius: 1.92, yOffset: 0.95, secondary: '#38bdf8', triggerAt: 0.26 });
    setTrailing(pose, ctx, 'head', 0.46);
    pose.blendRate = 36;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_PSYCHIC_STORM, ctx.p, pose);
    if (!ctx.reducedMotion) pose.bodyRoll = Math.sin(ctx.t * 36) * 0.08;
    setSlash(pose, 'spin', { radius: 2.25, yOffset: 1.1, secondary: '#38bdf8', triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 1.95, yOffset: 1.1, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'head', 0.54);
    pose.blendRate = 30;
  },
  victory(ctx, pose) {
    pose.bodyRoll = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 5) * 0.18;
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    pose.blendRate = 14;
  },
};
