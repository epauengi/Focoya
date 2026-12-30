import {
  applyGuardCrouch,
  applyIdleBase,
  applyStandardJump,
  qe,
  sampleKeyframeTrack,
  setExtraSlash,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_NUZZLE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0.1, aim: { lArm: [0.45, -0.45, 0.77], rArm: [-0.52, -0.35, 0.78] } },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.1, bodyOffsetY: -0.06, bodyPitch: -0.16, rot: { head: [-0.25, 0, 0] }, scale: [1.08, 0.9, 1.06], aim: { lArm: [0.45, -0.25, -0.82], rArm: [-0.45, -0.25, -0.82] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.38, bodyOffsetY: 0.06, bodyPitch: 0.66, rot: { head: [0.36, 0, 0] }, scale: [0.92, 0.95, 1.2], aim: { lArm: [0.55, -0.2, -0.8], rArm: [-0.55, -0.2, -0.8] } },
  { t: 0.66, ease: 'easeOutQuad', bodyOffsetZ: 0.2, bodyPitch: 0.3, rot: { head: [0.16, 0, 0] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyOffsetY: 0, bodyPitch: 0.08, scale: [1, 1, 1] },
];

const COMBO2_TAIL_SWEEP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetZ: 0, rot: { tail1: [0, 0, 0] } },
  { t: 0.14, ease: 'easeInBack', bodyYaw: -0.75, bodyOffsetZ: -0.06, rot: { tail1: [0, -0.85, 0.18], tail2: [0, -0.45, 0] }, aim: { rArm: [-0.88, 0.15, -0.35] } },
  { t: 0.36, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.15, bodyOffsetZ: 0.32, bodyOffsetY: 0.12, rot: { tail1: [0, 1.15, 0.25], tail2: [0, 0.75, 0] }, aim: { lArm: [0.92, 0.2, -0.2], rArm: [-0.92, 0.2, -0.2] } },
  { t: 0.72, ease: 'easeOutQuad', bodyYaw: Math.PI * 1.78, bodyOffsetZ: 0.14, rot: { tail1: [0, 0.45, 0.1] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetZ: 0, rot: { tail1: [0, 0, 0], tail2: [0, 0, 0] } },
];

const COMBO3_IRON_TAIL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetY: 0, bodyOffsetZ: 0, rot: { tail1: [0, 0, 0] } },
  { t: 0.14, ease: 'easeInBack', bodyPitch: -0.45, bodyOffsetY: -0.08, scale: [1.14, 0.84, 1.08], rot: { tail1: [-0.4, 0, 0] } },
  { t: 0.36, ease: 'easeOutQuint', bodyPitch: Math.PI * 1.18, bodyOffsetY: 0.56, bodyOffsetZ: 0.28, scale: [0.92, 1.12, 0.96], rot: { tail1: [-0.65, 0, 0.25], tail2: [-0.5, 0, 0] } },
  { t: 0.68, ease: 'easeInQuad', bodyPitch: Math.PI * 2.08, bodyOffsetY: 0.02, bodyOffsetZ: 0.34, scale: [1.12, 0.86, 1.12], rot: { tail1: [0.35, 0, 0.1] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: Math.PI * 2.0, bodyOffsetY: 0, bodyOffsetZ: 0, scale: [1, 1, 1], rot: { tail1: [0, 0, 0] } },
];

const SKILL1_ELECTRO_BALL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyOffsetY: 0, scale: [1, 1, 1], rot: { tail1: [0, 0, 0] } },
  { t: 0.16, ease: 'easeInBack', bodyPitch: -0.36, bodyOffsetY: 0.28, scale: [1.12, 0.88, 1.08], rot: { tail1: [-0.65, 0, 0.22], tail2: [-0.45, 0, 0], lEar: [0.4, 0, 0.3], rEar: [0.4, 0, -0.3] }, aim: { lArm: [0.35, 0.42, 0.84], rArm: [-0.35, 0.42, 0.84] } },
  { t: 0.38, ease: 'easeOutQuint', bodyPitch: Math.PI * 1.85, bodyOffsetY: 0.36, bodyOffsetZ: 0.24, scale: [0.94, 1.08, 1.14], rot: { tail1: [0.75, 0, 0], tail2: [0.5, 0, 0], lEar: [-0.35, 0, 0.22], rEar: [-0.35, 0, -0.22] }, aim: { lArm: [0.15, 0.08, 0.98], rArm: [-0.15, 0.08, 0.98] } },
  { t: 0.72, ease: 'easeOutQuad', bodyPitch: Math.PI * 2.04, bodyOffsetY: 0.06, bodyOffsetZ: 0.12, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: Math.PI * 2.0, bodyOffsetY: 0, bodyOffsetZ: 0, rot: { tail1: [0, 0, 0], tail2: [0, 0, 0] } },
];

const SKILL2_VOLT_TACKLE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.15, bodyOffsetY: 0, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.65, bodyOffsetY: -0.1, bodyOffsetZ: -0.16, scale: [1.14, 0.82, 1.06], aim: { lArm: [0.4, -0.3, -0.86], rArm: [-0.4, -0.3, -0.86] } },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 1.06, bodyOffsetY: 0.24, bodyOffsetZ: 0.48, scale: [0.88, 0.86, 1.32], aim: { lArm: [0.35, -0.2, -0.9], rArm: [-0.35, -0.2, -0.9], lThigh: [0.2, -0.35, -0.91], rThigh: [-0.2, -0.35, -0.91] } },
  { t: 0.74, ease: 'easeOutQuad', bodyPitch: 0.78, bodyOffsetY: 0.05, bodyOffsetZ: 0.24, scale: [0.96, 0.96, 1.1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetY: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
];

const ULTIMATE_THUNDER: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.1, scale: [1, 1, 1] },
  { t: 0.18, ease: 'easeInQuad', bodyOffsetY: -0.16, bodyPitch: 0.42, scale: [1.22, 0.78, 1.18], aim: { lArm: [0.32, -0.15, 0.94], rArm: [-0.32, -0.15, 0.94] }, rot: { lEar: [-0.6, 0, 0.3], rEar: [-0.6, 0, -0.3] } },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetY: 0.62, bodyPitch: -0.34, scale: [0.9, 1.18, 0.92], aim: { lArm: [0.32, 0.94, 0.1], rArm: [-0.32, 0.94, 0.1] }, rot: { lEar: [0.25, 0, 0.15], rEar: [0.25, 0, -0.15], tail1: [-0.85, 0, 0] } },
  { t: 0.78, ease: 'easeOutQuad', bodyOffsetY: 0.34, bodyPitch: -0.18, aim: { lArm: [0.42, 0.88, 0.2], rArm: [-0.42, 0.88, 0.2] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, scale: [1, 1, 1] },
];

export const pikachuMoveset: CharacterMoveset = {
  sourceRef: 'Pokémon Anime (Ash\'s Pikachu) / Super Smash Bros. Ultimate',
  styleSummary: 'Chạy 4 chân Điện Quang Nhất Thiểm, lộn dọc Đuôi Sắt, quật đuôi phóng Quả Cầu Điện & Điện 10 Vạn Volt',
  vfxSignature: 'lightning',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 6.4, 0.045, 0.16);
    if (ctx.hasEars && !ctx.reducedMotion) {
      const twitch = Math.sin(ctx.t * 11) > 0.78 ? 0.28 : 0;
      pose.rotDeltas.lEar = qe(0, 0, twitch);
      pose.rotDeltas.rEar = qe(0, 0, -twitch * 0.75);
    }
    if (ctx.hasTail && !ctx.reducedMotion) {
      pose.rotDeltas.tail1 = qe(0, Math.sin(ctx.t * 9) * 0.44, 0.1);
    }
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.25 : ctx.t * 18.5;
    const s = Math.sin(phase);
    const hop = Math.abs(Math.cos(phase));
    pose.bodyPitch = ctx.isBackstepping ? -0.18 : 0.78 + s * 0.08;
    pose.bodyOffsetY = hop * 0.1 * ctx.h - 0.05 * ctx.h;
    pose.scaleZ = 1.12;
    pose.scaleY = 0.9;
    pose.aimDirs.lArm = v(0.28, -0.55, s * 0.78);
    pose.aimDirs.rArm = v(-0.28, -0.55, s * 0.78);
    pose.aimDirs.lThigh = v(0.2, -0.6, -s * 0.78);
    pose.aimDirs.rThigh = v(-0.2, -0.6, -s * 0.78);
    if (ctx.hasEars) {
      pose.rotDeltas.lEar = qe(-0.55, 0, 0.22);
      pose.rotDeltas.rEar = qe(-0.55, 0, -0.22);
    }
    if (ctx.hasTail) pose.rotDeltas.tail1 = qe(-0.45, Math.sin(phase) * 0.35, 0);
    pose.blendRate = 28;
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.2);
    pose.bodyPitch = 0.45;
    if (ctx.hasEars) {
      pose.rotDeltas.lEar = qe(-0.55, 0, 0.25);
      pose.rotDeltas.rEar = qe(-0.55, 0, -0.25);
    }
  },
  dash(ctx, pose) {
    pose.bodyPitch = 0.86;
    pose.bodyOffsetY = -0.09 * ctx.h;
    pose.scaleZ = 1.24;
    pose.scaleY = 0.8;
    pose.aimDirs.lArm = v(0.3, -0.4, -0.86);
    pose.aimDirs.rArm = v(-0.3, -0.4, -0.86);
    pose.aimDirs.lThigh = v(0.2, -0.35, -0.9);
    pose.aimDirs.rThigh = v(-0.2, -0.35, -0.9);
    if (ctx.hasTail) pose.rotDeltas.tail1 = qe(-0.45, 0, 0);
    pose.afterimage = true;
    pose.blendRate = 34;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      // Corkscrew Thunder-Drill aerial spin!
      pose.bodyPitch = 0.65;
      pose.bodyYaw = ctx.t * 24;
      setSlash(pose, 'spin', { radius: 1.4, yOffset: 0.9, triggerAt: 0.16 });
      setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rArm', 0.38);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_NUZZLE, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.2, yOffset: 0.78, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'head', 0.3);
    pose.blendRate = 42;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_TAIL_SWEEP, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.48, yOffset: 0.82, triggerAt: 0.22 });
    setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rArm', 0.36);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_IRON_TAIL, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.56;
    setSlash(pose, 'vert', { radius: 1.72, yOffset: 0.96, secondary: '#f8fafc', triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.5, yOffset: 0.9, triggerAt: 0.26 });
    setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rArm', 0.48);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_ELECTRO_BALL, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.48, yOffset: 0.88, triggerAt: 0.26 });
    setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rHand', 0.44);
    pose.blendRate = 38;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_VOLT_TACKLE, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.6;
    setSlash(pose, 'thrust', { radius: 1.65, yOffset: 0.84, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'head', 0.46);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_THUNDER, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.15, yOffset: 1.0, triggerAt: 0.28 });
    setExtraSlash(pose, 'vert', { radius: 2.0, yOffset: 1.15, secondary: '#ffffff', triggerAt: 0.28 });
    setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rArm', 0.56);
    pose.blendRate = 36;
  },
  victory(ctx, pose) {
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 8.5)) * 0.22;
    pose.bodyYaw = Math.sin(ctx.t * 5) * 0.35;
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    if (ctx.hasTail) pose.rotDeltas.tail1 = qe(0, Math.sin(ctx.t * 14) * 0.6, 0);
    pose.blendRate = 18;
  },
};
