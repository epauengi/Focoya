import * as THREE from 'three';
import {
  applyGuardCrouch,
  applyIdleBase,
  applyStandardVictory,
  buildCorkscrewCrossTrack,
  buildRoundhouseKickTrack,
  buildSnapJabTrack,
  buildUppercutTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  slerpVec3,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_JAB = buildSnapJabTrack(0.28);
const COMBO2_CROSS = buildCorkscrewCrossTrack(0.34);
const COMBO3_ROUNDHOUSE = buildRoundhouseKickTrack(0.26, 0.36);
const SKILL2_SUPER_JUMP_PUNCH = buildUppercutTrack(0.66, 0.32);

const SKILL1_FIREBALL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, rot: { chest: [0, 0, 0] } },
  { t: 0.16, ease: 'easeInBack', bodyOffsetZ: -0.1, bodyPitch: 0.14, rot: { chest: [0.1, 0.58, 0] }, aim: { rArm: [-0.52, -0.32, -0.79], rForeArm: [-0.2, 0.12, 0.97], lArm: [0.44, -0.22, 0.87] } },
  { t: 0.34, ease: 'easeOutQuint', bodyOffsetZ: 0.28, bodyPitch: 0.22, jawOpen: 0.48, rot: { chest: [0.15, -0.6, 0] }, aim: { rArm: [0.08, -0.18, 0.97], rForeArm: [0, -0.06, 0.99], lArm: [0.52, -0.2, -0.83] } },
  { t: 0.72, ease: 'easeOutQuad', bodyOffsetZ: 0.12, bodyPitch: 0.12, jawOpen: 0 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, rot: { chest: [0, 0, 0] } },
];

const ULTIMATE_FINALE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: -0.12, bodyOffsetZ: -0.14, bodyPitch: 0.2, scale: [1.14, 0.86, 1.12], aim: { lArm: [0.28, -0.45, 0.84], rArm: [-0.28, -0.45, 0.84] } },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetY: 0.12, bodyOffsetZ: 0.34, bodyPitch: 0.24, jawOpen: 0.96, scale: [0.94, 1.06, 1.14], aim: { lArm: [0.18, 0.08, 0.98], rArm: [-0.18, 0.08, 0.98], lForeArm: [0.05, 0.08, 0.99], rForeArm: [-0.05, 0.08, 0.99] } },
  { t: 0.78, ease: 'easeOutQuad', bodyOffsetY: 0.04, bodyOffsetZ: 0.2, bodyPitch: 0.14, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, jawOpen: 0, scale: [1, 1, 1] },
];

export const marioMoveset: CharacterMoveset = {
  sourceRef: 'Super Smash Bros. Ultimate',
  styleSummary: 'Chạy dang tay airplane, đá xoay Smash, cầu lửa Fireball & Super Jump Punch',
  vfxSignature: 'fire_coin',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 5.2, 0.036, 0.2);
    setHands(pose, 'fist', 'fist');
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase : ctx.t * 15;
    const s = Math.sin(phase);
    const hop = Math.abs(Math.cos(phase));
    pose.bodyPitch = ctx.isBackstepping ? -0.1 : 0.3;
    pose.bodyOffsetY = hop * 0.095 * ctx.h;
    pose.bodyRoll = s * 0.075;
    pose.aimDirs.lArm = v(0.92, 0.16, -0.35);
    pose.aimDirs.lForeArm = v(0.88, 0.25, -0.4);
    pose.aimDirs.rArm = v(-0.92, 0.16, -0.35);
    pose.aimDirs.rForeArm = v(-0.88, 0.25, -0.4);
    pose.aimDirs.lThigh = v(0.12, -0.78, s * 0.68);
    pose.aimDirs.lShin = v(0, -0.88, Math.max(-0.7, -s * 0.45 - 0.25));
    pose.aimDirs.rThigh = v(-0.12, -0.78, -s * 0.68);
    pose.aimDirs.rShin = v(0, -0.88, Math.max(-0.7, s * 0.45 - 0.25));
    setHands(pose, 'fist', 'fist');
    pose.blendRate = 24;
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.14);
    setHands(pose, 'fist', 'fist');
  },
  dash(ctx, pose) {
    // Slide-kick dash!
    pose.bodyPitch = -0.32;
    pose.bodyOffsetY = -0.16 * ctx.h;
    pose.aimDirs.rThigh = v(0, -0.1, 0.99);
    pose.aimDirs.rShin = v(0, -0.05, 0.99);
    pose.aimDirs.lThigh = v(0.18, -0.45, -0.87);
    pose.afterimage = true;
    pose.blendRate = 32;
  },
  jump(ctx, pose) {
    const vyNorm = THREE.MathUtils.clamp(ctx.vy * 2.5, -1, 1);
    const u = (vyNorm + 1) * 0.5;
    pose.aimDirs.rArm = v(-0.22, 0.96, 0.16);
    pose.aimDirs.rForeArm = v(-0.1, 0.99, 0.1);
    pose.aimDirs.lArm = v(0.55, -0.3, -0.78);
    pose.aimDirs.lThigh = slerpVec3([0.18, -0.74, 0.65], [0.18, -0.26, 0.95], u);
    pose.aimDirs.lShin = slerpVec3([0.05, -0.9, -0.43], [0.05, -0.64, -0.76], u);
    pose.aimDirs.rThigh = slerpVec3([-0.18, -0.88, -0.44], [-0.18, -0.78, -0.6], u);
    pose.bodyPitch = THREE.MathUtils.lerp(0.16, -0.08, u);
    setHands(pose, 'fist', 'fist');
    pose.blendRate = 22;
  },
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      // Iconic Mario Forward-Air meteor dunk!
      pose.bodyPitch = 0.42 * ctx.k;
      pose.aimDirs.rArm = v(-0.08, -0.72, 0.69);
      pose.aimDirs.rForeArm = v(0, -0.78, 0.62);
      setSlash(pose, 'vert', { radius: 1.48, yOffset: 0.9, triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rHand', 0.36);
      pose.blendRate = 42;
      return;
    }
    sampleKeyframeTrack(COMBO1_JAB, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'thrust', { radius: 1.26, yOffset: 1.0, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'lHand', 0.32);
    pose.blendRate = 44;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_CROSS, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'horiz', { radius: 1.38, yOffset: 1.02, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.36);
    pose.blendRate = 44;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_ROUNDHOUSE, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'diag_up', { radius: 1.6, yOffset: 1.08, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rFoot', 0.44);
    pose.blendRate = 44;
  },
  skill1(ctx, pose) {
    setProp(pose, 'fire_orb', 'right', { scale: 1.15 });
    setHands(pose, 'open', 'open');
    sampleKeyframeTrack(SKILL1_FIREBALL, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 38;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_SUPER_JUMP_PUNCH, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.56;
    setSlash(pose, 'uppercut', { radius: 1.76, yOffset: 1.18, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rHand', 0.48);
    pose.blendRate = 44;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'fire_orb', 'right', { scale: 1.48 });
    setOffhandProp(pose, 'fire_orb', 'left', { scale: 1.48 });
    setHands(pose, 'open', 'open');
    sampleKeyframeTrack(ULTIMATE_FINALE, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 2.15, yOffset: 1.08, triggerAt: 0.26 });
    setExtraSlash(pose, 'spin', { radius: 1.9, yOffset: 1.0, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.54);
    pose.blendRate = 36;
  },
  victory(ctx, pose) {
    setHands(pose, 'open', 'fist');
    applyStandardVictory(ctx, pose);
    pose.bodyYaw = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.5) * 0.4;
  },
};
