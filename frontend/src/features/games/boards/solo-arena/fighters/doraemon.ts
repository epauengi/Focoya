import * as THREE from 'three';
import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStanceLegs,
  applyStandardJump,
  applyStandardVictory,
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

const COMBO1_HAMMER: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: -0.26, propSwingPitch: -0.68, aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.42, -0.25, -0.87] } },
  { t: 0.32, ease: 'easeOutQuint', bodyPitch: 0.36, bodyOffsetZ: 0.3, propSwingPitch: 0.62, scale: [1.1, 0.9, 1.1], aim: { rArm: [0, -0.44, 0.9], rForeArm: [0, -0.42, 0.91] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, propSwingPitch: 0, scale: [1, 1, 1] },
];

const COMBO2_SWIPE: readonly PoseKeyframe[] = [
  { t: 0.0, propSwingPitch: 0.15, propSwingYaw: 0 },
  { t: 0.14, ease: 'easeInBack', propSwingYaw: 0.85, rot: { hips: [0, 0.24, 0], chest: [0.06, 0.6, 0] }, aim: { rArm: [-0.94, 0.2, -0.25] } },
  { t: 0.32, ease: 'easeOutQuint', propSwingYaw: -0.95, bodyOffsetZ: 0.34, rot: { hips: [0, -0.3, 0], chest: [0.12, -0.8, 0] }, aim: { rArm: [0, 0.08, 0.99], rForeArm: [0, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', propSwingYaw: 0, bodyOffsetZ: 0, rot: { hips: [0, 0, 0], chest: [0, 0, 0] } },
];

const COMBO3_SPIN_BONK: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: -0.08, propSwingPitch: -0.65, scale: [1.12, 0.88, 1.08] },
  { t: 0.38, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.5, bodyOffsetY: 0.34, propSwingPitch: 0.68, aim: { rArm: [0, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0, propSwingPitch: 0, scale: [1, 1, 1] },
];

const SKILL1_AIR_CANNON: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetZ: 0 },
  { t: 0.18, ease: 'easeInBack', bodyPitch: 0.16, bodyOffsetZ: 0.16, aim: { rArm: [0, 0.08, 0.99], rForeArm: [0, 0.08, 0.99], lArm: [0.28, -0.05, 0.96], lForeArm: [0, 0.08, 0.99] } },
  { t: 0.36, ease: 'easeOutQuint', bodyPitch: -0.34, bodyOffsetZ: -0.28, jawOpen: 0.6, aim: { rArm: [0, 0.16, 0.99], lArm: [0.26, 0.04, 0.96] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, jawOpen: 0 },
];

const ULTIMATE_FUTURE_BEAM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08, propScale: 1.25 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: 0.32, propScale: 1.58, aim: { rArm: [-0.25, -0.5, 0.8], lArm: [0.25, -0.35, 0.9] } },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.42, bodyOffsetZ: -0.26, bodyPitch: -0.22, propScale: 1.72, jawOpen: 0.88, aim: { rArm: [0, 0.08, 0.99], rForeArm: [0, 0.08, 0.99], lArm: [0.24, -0.02, 0.97], lForeArm: [0, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, propScale: 1.2, jawOpen: 0 },
];

export const doraemonMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime / Manga',
  styleSummary: 'Búa Piko đồ chơi, chong chóng tre bay lướt, Đại Bác Không Khí & Mưa Bánh Rán',
  vfxSignature: 'tech_air',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.6, 0.032, 0.14);
    // Gentle 4D-pocket pat idle
    pose.aimDirs.rArm = v(-0.28, -0.56 + Math.sin(ctx.t * 4) * 0.06, 0.78);
    pose.aimDirs.rForeArm = v(0.45, -0.05, 0.89);
  },
  run(ctx, pose) {
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.22, freq: 16.5, bounce: 0.08, stride: 0.72, armPump: 0.82 });
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.15);
    setHands(pose, 'open', 'open');
  },
  dash(ctx, pose) {
    setOffhandProp(pose, 'take_copter', 'head', { scale: 1.15 });
    pose.bodyPitch = 0.58;
    pose.bodyOffsetY = 0.22;
    pose.scaleZ = 1.14;
    pose.aimDirs.lArm = v(0.32, 0.12, 0.94);
    pose.aimDirs.rArm = v(-0.32, 0.12, 0.94);
    pose.afterimage = true;
    pose.blendRate = 30;
  },
  jump(ctx, pose) {
    setOffhandProp(pose, 'take_copter', 'head', { scale: 1.08 });
    applyStandardJump(ctx, pose);
  },
  combo1(ctx, pose) {
    setProp(pose, 'piko_hammer', 'right', { scale: 1.14 });
    if (ctx.isAirborne) {
      pose.bodyPitch = ctx.t * 14;
      setSlash(pose, 'spin', { radius: 1.48, yOffset: 0.95, triggerAt: 0.16 });
      setTrailing(pose, ctx, 'prop_tip', 0.38);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_HAMMER, ctx.p, pose);
    applyStanceLegs(pose);
    setSlash(pose, 'vert', { radius: 1.5, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    setProp(pose, 'piko_hammer', 'right', { scale: 1.18 });
    sampleKeyframeTrack(COMBO2_SWIPE, ctx.p, pose);
    applyStanceLegs(pose);
    setSlash(pose, 'horiz', { radius: 1.56, yOffset: 1.06, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.42);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    setProp(pose, 'piko_hammer', 'right', { scale: 1.38 });
    setOffhandProp(pose, 'take_copter', 'head', { scale: 1.1 });
    sampleKeyframeTrack(COMBO3_SPIN_BONK, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.82, yOffset: 1.06, triggerAt: 0.24 });
    setExtraSlash(pose, 'vert', { radius: 1.65, yOffset: 1.1, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    setProp(pose, 'air_cannon', 'right', { tint: '#38bdf8', scale: 1.28 });
    sampleKeyframeTrack(SKILL1_AIR_CANNON, ctx.p, pose);
    applyStanceLegs(pose);
    setSlash(pose, 'thrust', { radius: 1.5, yOffset: 1.08, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.42);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    setProp(pose, 'dorayaki', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'dorayaki', 'left', { scale: 1.16 });
    const tossW = THREE.MathUtils.smoothstep(ctx.p, 0.14, 0.28);
    const osc = Math.sin(ctx.t * 26) * 0.5 + 0.5;
    pose.bodyPitch = THREE.MathUtils.lerp(0.24, 0.06, tossW);
    pose.aimDirs.rArm = slerpVec3(
      [-0.26, -0.58, 0.77],
      [THREE.MathUtils.lerp(-0.26, 0, osc), THREE.MathUtils.lerp(-0.48, 0.44, osc), 0.88],
      tossW,
    );
    pose.aimDirs.lArm = slerpVec3(
      [0.26, -0.58, 0.77],
      [THREE.MathUtils.lerp(0.26, 0, 1 - osc), THREE.MathUtils.lerp(-0.48, 0.44, 1 - osc), 0.88],
      tossW,
    );
    setTrailing(pose, ctx, 'prop_tip', 0.32);
    pose.blendRate = 36;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'air_cannon', 'right', { tint: '#0ea5e9', scale: 1.66 });
    setOffhandProp(pose, 'anywhere_door', 'back', { scale: 1.22 });
    sampleKeyframeTrack(ULTIMATE_FUTURE_BEAM, ctx.p, pose);
    applyStanceLegs(pose);
    setSlash(pose, 'thrust', { radius: 2.2, yOffset: 1.18, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    setProp(pose, 'dorayaki', 'right', { scale: 1.2 });
    setOffhandProp(pose, 'take_copter', 'head', { scale: 1.0 });
    applyStandardVictory(ctx, pose);
  },
};
