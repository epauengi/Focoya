import * as THREE from 'three';
import {
  buildDropkickTrack,
  buildFrontSnapKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_SLASH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0, kirbyWandAngle: 0, kirbyStarScale: 1 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.08, bodyPitch: -0.2, kirbyWandAngle: -0.85, kirbyStarScale: 1.08, scale: [1.12, 0.88, 1.06], aim: { rArm: [-0.7, 0.6, -0.3] } },
  { t: 0.32, ease: 'easeOutQuint', bodyOffsetZ: 0.34, bodyPitch: 0.3, kirbyWandAngle: 1.15, kirbyStarScale: 1.18, scale: [0.92, 0.94, 1.2], aim: { rArm: [0, 0.1, 0.99] } },
  { t: 0.68, ease: 'easeOutQuad', bodyOffsetZ: 0.14, kirbyWandAngle: 0.72, kirbyStarScale: 1.08 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0, kirbyWandAngle: 0, kirbyStarScale: 1, scale: [1, 1, 1] },
];

const COMBO2_FOOT_KICK = buildFrontSnapKickTrack(0.28);
const AERIAL_DROPKICK = buildDropkickTrack(0.18, 0.38);

const COMBO3_SPIN_SLAM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0, kirbyWandAngle: 0, kirbyStarScale: 1 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetY: -0.08, scale: [1.2, 0.8, 1.12], kirbyWandAngle: -0.9, kirbyStarScale: 1.12 },
  { t: 0.38, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.4, bodyOffsetY: 0.4, scale: [0.9, 1.18, 0.94], kirbyWandAngle: 1.2, kirbyStarScale: 1.25 },
  { t: 0.72, ease: 'easeInQuad', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0, scale: [1.24, 0.76, 1.18], kirbyWandAngle: 0.9, kirbyStarScale: 1.16 },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0, scale: [1, 1, 1], kirbyWandAngle: 0, kirbyStarScale: 1 },
];

const SKILL1_STAR_SPIT: readonly PoseKeyframe[] = [
  { t: 0.0, scale: [1, 1, 1], bodyOffsetZ: 0, jawOpen: 0, kirbyStarScale: 1 },
  { t: 0.24, ease: 'easeOutBack', scale: [1.34, 1.24, 1.32], bodyOffsetZ: -0.1, jawOpen: 1.0, kirbyStarScale: 0, aim: { lArm: [0.88, 0.2, 0.4], rArm: [-0.88, 0.2, 0.4] } },
  { t: 0.38, ease: 'easeOutQuint', scale: [0.92, 0.94, 1.24], bodyOffsetZ: 0.28, jawOpen: 0.45, kirbyStarScale: 1.24, aim: { lArm: [0.2, 0.1, 0.97], rArm: [-0.2, 0.1, 0.97] } },
  { t: 1.0, ease: 'easeInOutCubic', scale: [1, 1, 1], bodyOffsetZ: 0, jawOpen: 0, kirbyStarScale: 1 },
];

const SKILL2_TORNADO: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0, kirbyWandAngle: 0, kirbyStarScale: 1 },
  { t: 0.2, ease: 'easeOutQuad', kirbyStarScale: 0 },
  { t: 0.5, ease: 'linear', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0.32, scale: [1.2, 0.86, 1.2], kirbyWandAngle: 1.0, kirbyStarScale: 0, aim: { lArm: [0.96, 0.1, 0], rArm: [-0.96, 0.1, 0] } },
  { t: 0.82, ease: 'linear', kirbyStarScale: 0 },
  { t: 1.0, ease: 'easeOutQuad', bodyYaw: Math.PI * 4.0, bodyOffsetY: 0, scale: [1, 1, 1], kirbyWandAngle: 0, kirbyStarScale: 1 },
];

const ULTIMATE_STAR_STORM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0, kirbyWandAngle: 0, kirbyStarScale: 1 },
  { t: 0.28, ease: 'easeInOutCubic', bodyOffsetY: 0.52, bodyYaw: Math.PI * 1.5, jawOpen: 0.8, kirbyWandAngle: -1.1, kirbyStarScale: 1.25 },
  { t: 0.48, ease: 'easeOutQuint', bodyOffsetY: 0.6, bodyYaw: Math.PI * 2.0, jawOpen: 1.0, kirbyWandAngle: 1.2, kirbyStarScale: 1.32 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyYaw: Math.PI * 2.0, jawOpen: 0, kirbyWandAngle: 0, kirbyStarScale: 1 },
];

export const kirbyMoveset: CharacterMoveset = {
  sourceRef: 'Super Smash Bros. Ultimate / Kirby',
  styleSummary: 'Chân tay auto-rig linh hoạt, múa đũa Star Rod, đá bay, há miệng hút sao & Tornado',
  vfxSignature: 'stars',
  idle(ctx, pose) {
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 3.8)) * 0.06;
    pose.bodyRoll = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.6) * 0.09;
    pose.aimDirs.lArm = v(0.86, 0.18 + Math.sin(ctx.t * 3.8) * 0.15, 0.22);
    pose.aimDirs.rArm = v(-0.86, 0.18 + Math.sin(ctx.t * 3.8) * 0.15, 0.22);
    pose.kirbyWandAngle = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.2) * 0.18;
    pose.blendRate = 12;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase : ctx.t * 14.5;
    const s = Math.sin(phase);
    const hop = Math.abs(Math.cos(phase));
    pose.bodyOffsetY = hop * 0.11 * ctx.h;
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.26;
    pose.bodyRoll = Math.sin(phase * 0.5) * 0.14;
    pose.scaleY = 0.92 + hop * 0.16;
    pose.scaleX = 1.06 - hop * 0.08;
    pose.aimDirs.lThigh = v(0.22, -0.76, s * 0.78);
    pose.aimDirs.rThigh = v(-0.22, -0.76, -s * 0.78);
    pose.aimDirs.lArm = v(0.92, 0.22, -s * 0.35);
    pose.aimDirs.rArm = v(-0.92, 0.22, s * 0.35);
    pose.kirbyWandAngle = s * 0.48;
    pose.blendRate = 24;
  },
  crouch(ctx, pose) {
    pose.bodyOffsetY = -0.1 * ctx.h;
    pose.scaleY = 0.56;
    pose.scaleX = 1.3;
    pose.scaleZ = 1.24;
    pose.blendRate = 24;
  },
  dash(ctx, pose) {
    pose.bodyPitch = 0.56;
    pose.scaleZ = 1.22;
    pose.scaleY = 0.84;
    pose.bodyOffsetY = 0.08;
    pose.aimDirs.lArm = v(0.75, 0.1, -0.64);
    pose.aimDirs.rArm = v(-0.75, 0.1, -0.64);
    pose.afterimage = true;
    pose.blendRate = 32;
  },
  jump(ctx, pose) {
    // Smooth puff-flap float jump!
    const u = (THREE.MathUtils.clamp(ctx.vy * 2.5, -1, 1) + 1) * 0.5;
    const flap = Math.sin(ctx.t * 14);
    pose.scaleX = THREE.MathUtils.lerp(0.94, 1.2, u);
    pose.scaleY = THREE.MathUtils.lerp(1.08, 0.88, u);
    pose.scaleZ = THREE.MathUtils.lerp(0.94, 1.16, u);
    pose.aimDirs.lArm = v(0.88, flap * 0.48, 0.15);
    pose.aimDirs.rArm = v(-0.88, flap * 0.48, 0.15);
    pose.blendRate = 22;
  },
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      sampleKeyframeTrack(AERIAL_DROPKICK, ctx.p, pose);
      setSlash(pose, 'thrust', { radius: 1.4, yOffset: 0.78, secondary: '#fde047', triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rFoot', 0.38);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_SLASH, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.5, yOffset: 0.78, secondary: '#fde047', triggerAt: 0.2 });
    setTrailing(pose, ctx, 'kirby_star', 0.4);
    pose.blendRate = 42;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_FOOT_KICK, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.56, yOffset: 0.8, secondary: '#fde047', triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_SPIN_SLAM, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.84, yOffset: 0.88, secondary: '#fde047', triggerAt: 0.24 });
    setExtraSlash(pose, 'vert', { radius: 1.68, yOffset: 0.92, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'kirby_star', 0.5);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_STAR_SPIT, ctx.p, pose);
    setTrailing(pose, ctx, 'kirby_star', 0.38);
    pose.blendRate = 34;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_TORNADO, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.78;
    setSlash(pose, 'spin', { radius: 1.94, yOffset: 0.86, secondary: '#fde047', triggerAt: 0.22 });
    setTrailing(pose, ctx, 'kirby_star', 0.5);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_STAR_STORM, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.28, yOffset: 1.0, secondary: '#fde047', triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 2.0, yOffset: 1.05, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'kirby_star', 0.58);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    // Classic Kirby Victory Dance hop & foot kick!
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 6.5)) * 0.22;
    pose.bodyYaw = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 4) * 1.1;
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    pose.aimDirs.rThigh = v(-0.22, -0.45, Math.max(0, Math.sin(ctx.t * 6.5)) * 0.82);
    pose.kirbyWandAngle = Math.sin(ctx.t * 8) * 0.65;
    pose.kirbyStarScale = 1.2;
    pose.blendRate = 18;
  },
};
