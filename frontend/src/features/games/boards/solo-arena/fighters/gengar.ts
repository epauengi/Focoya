import {
  applyStandardJump,
  buildBackflipKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_CLAW_R: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyOffsetY: 0.12 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.06, bodyYaw: 0.6, aim: { rArm: [-0.75, 0.65, 0.1] } },
  { t: 0.32, ease: 'easeOutQuint', bodyOffsetZ: 0.34, bodyYaw: -0.64, jawOpen: 0.6, aim: { rArm: [0.15, -0.42, 0.89], rForeArm: [0.22, -0.1, 0.96] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyOffsetY: 0.12, bodyYaw: 0, jawOpen: 0 },
];

const COMBO2_MULE_BACKHAND = buildBackflipKickTrack(0.36, 0.28);

const COMBO3_X_CLAW: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.12, bodyOffsetZ: 0 },
  { t: 0.16, ease: 'easeInBack', bodyPitch: -0.22, bodyOffsetY: 0.24, aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.4, bodyOffsetZ: 0.44, bodyOffsetY: 0.06, jawOpen: 0.95, aim: { lArm: [-0.28, 0.1, 0.95], rArm: [0.28, 0.1, 0.95] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0, bodyOffsetZ: 0, bodyOffsetY: 0.12, jawOpen: 0 },
];

const SKILL1_SHADOW_BALL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.12 },
  { t: 0.2, ease: 'easeInBack', bodyOffsetY: 0.28, bodyPitch: -0.2, aim: { lArm: [0.28, 0.95, 0.14], rArm: [-0.28, 0.95, 0.14] } },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.1, bodyOffsetZ: 0.3, bodyPitch: 0.28, jawOpen: 0.8, aim: { lArm: [0.1, 0.08, 0.99], rArm: [-0.1, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.12, bodyOffsetZ: 0, bodyPitch: 0, jawOpen: 0 },
];

const SKILL2_SHADOW_STEALTH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.12, scale: [1, 1, 1] },
  { t: 0.22, ease: 'easeInQuad', bodyOffsetY: -0.28, scale: [1.34, 0.5, 1.3] },
  { t: 0.42, ease: 'easeOutQuint', bodyOffsetY: 0.46, bodyOffsetZ: 0.34, jawOpen: 0.88, scale: [0.92, 1.18, 0.94], aim: { lArm: [0.75, 0.65, 0.1], rArm: [-0.75, 0.65, 0.1] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.12, bodyOffsetZ: 0, jawOpen: 0, scale: [1, 1, 1] },
];

const ULTIMATE_SHADOW_DROP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.12, bodyPitch: 0 },
  { t: 0.24, ease: 'easeOutBack', bodyOffsetY: 0.5, bodyPitch: -0.34, jawOpen: 1.0, scale: [1.16, 1.12, 1.14], aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 0.48, ease: 'easeOutQuint', bodyOffsetY: 0.3, bodyPitch: 0.26, jawOpen: 1.0, scale: [1.26, 0.94, 1.26], aim: { lArm: [0.15, -0.35, 0.92], rArm: [-0.15, -0.35, 0.92] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.12, bodyPitch: 0, jawOpen: 0, scale: [1, 1, 1] },
];

export const gengarMoveset: CharacterMoveset = {
  sourceRef: 'Pokkén Tournament / Pokémon UNITE',
  styleSummary: 'Lơ lửng ma quái, vuốt claw sắc lẹm, lẩn sàn Shadow Sneak & cào chữ X',
  vfxSignature: 'shadow',
  idle(ctx, pose) {
    pose.bodyOffsetY = 0.12 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.5) * 0.06);
    pose.bodyRoll = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.2) * 0.08;
    pose.jawOpen = ctx.reducedMotion ? 0 : 0.2 + Math.abs(Math.sin(ctx.t * 2.8)) * 0.25;
    pose.aimDirs.lArm = v(0.62, -0.12, 0.78);
    pose.aimDirs.lForeArm = v(0.2, 0.35, 0.92);
    pose.aimDirs.rArm = v(-0.62, -0.12, 0.78);
    pose.aimDirs.rForeArm = v(-0.2, 0.35, 0.92);
    setHands(pose, 'claw', 'claw');
    pose.blendRate = 12;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 0.7 : ctx.t * 8.5;
    pose.bodyOffsetY = 0.16 + Math.sin(phase) * 0.07;
    pose.bodyPitch = ctx.isBackstepping ? -0.18 : 0.4;
    pose.bodyRoll = Math.sin(phase * 0.5) * 0.14;
    pose.aimDirs.lArm = v(0.55, -0.15, -0.82);
    pose.aimDirs.rArm = v(-0.55, -0.15, -0.82);
    pose.aimDirs.lThigh = v(0.18, -0.68, -0.71);
    pose.aimDirs.rThigh = v(-0.18, -0.68, -0.71);
    setHands(pose, 'claw', 'claw');
    pose.blendRate = 22;
  },
  crouch(ctx, pose) {
    pose.bodyOffsetY = -0.2 * ctx.h;
    pose.scaleY = 0.66;
    pose.scaleX = 1.26;
    pose.scaleZ = 1.24;
    pose.blendRate = 24;
  },
  dash(ctx, pose) {
    pose.bodyOffsetY = -0.16 * ctx.h;
    pose.bodyPitch = 0.48;
    pose.scaleY = 0.76;
    pose.scaleZ = 1.26;
    pose.aimDirs.lArm = v(0.42, -0.25, -0.87);
    pose.aimDirs.rArm = v(-0.42, -0.25, -0.87);
    setHands(pose, 'claw', 'claw');
    pose.afterimage = true;
    pose.blendRate = 32;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    sampleKeyframeTrack(COMBO1_CLAW_R, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    setSlash(pose, 'diag_down', { radius: 1.5, yOffset: 0.96, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'rHand', 0.4);
    pose.blendRate = 42;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_MULE_BACKHAND, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    setSlash(pose, 'diag_up', { radius: 1.56, yOffset: 0.98, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_X_CLAW, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    setSlash(pose, 'claw_x', { radius: 1.82, yOffset: 1.0, secondary: '#f87171', triggerAt: 0.22 });
    setExtraSlash(pose, 'spin', { radius: 1.65, yOffset: 0.9, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rHand', 0.48);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_SHADOW_BALL, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    setTrailing(pose, ctx, 'rHand', 0.42);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_SHADOW_STEALTH, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.6;
    setSlash(pose, 'claw_x', { radius: 1.68, yOffset: 1.0, secondary: '#f87171', triggerAt: 0.28 });
    setTrailing(pose, ctx, 'rHand', 0.46);
    pose.blendRate = 38;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_SHADOW_DROP, ctx.p, pose);
    setHands(pose, 'claw', 'claw');
    setSlash(pose, 'claw_x', { radius: 2.3, yOffset: 1.05, secondary: '#f87171', triggerAt: 0.28 });
    setExtraSlash(pose, 'spin', { radius: 2.1, yOffset: 1.0, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'rHand', 0.54);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    pose.bodyOffsetY = 0.16 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 6) * 0.1);
    pose.bodyPitch = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 4) * 0.25;
    pose.jawOpen = 0.7;
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    pose.blendRate = 16;
  },
};
