import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildLowSweepKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_POKE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.06, bodyYaw: 0.54, propSwingPitch: 0.12, aim: { rArm: [-0.42, -0.14, -0.89] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.34, bodyPitch: 0.2, bodyYaw: -0.45, propSwingPitch: 0.45, aim: { rArm: [0, 0.08, 0.99], lArm: [0.46, -0.22, -0.86] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.26, propSwingPitch: 0 },
];

const COMBO2_SWEEP = buildLowSweepKickTrack(0.32);

const COMBO3_ANTENNA_SPIN: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: -0.06, propSwingPitch: -0.48 },
  { t: 0.38, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.45, bodyOffsetY: 0.26, propSwingPitch: 0.62, aim: { rArm: [0, 0.2, 0.98] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0, propSwingPitch: 0 },
];

const SKILL1_DRONE_CMD: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08 },
  { t: 0.18, ease: 'easeInBack', bodyPitch: -0.12, bodyOffsetZ: -0.08, aim: { rArm: [-0.2, 0.22, 0.95], lArm: [0.22, 0.18, 0.96] } },
  { t: 0.36, ease: 'easeOutQuint', bodyPitch: -0.24, bodyOffsetZ: -0.16, jawOpen: 0.58, aim: { rArm: [-0.14, 0.38, 0.91], lArm: [0.2, 0.26, 0.94] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, jawOpen: 0 },
];

const SKILL2_EVADE_COUNTER: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.44, bodyOffsetY: -0.08, bodyOffsetZ: -0.12 },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.6, bodyOffsetZ: 0.46, scale: [0.92, 0.92, 1.2], aim: { rArm: [0, 0.08, 0.99], lArm: [0.46, -0.24, -0.85] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, scale: [1, 1, 1] },
];

const ULTIMATE_ROBOT_LASER: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08 },
  { t: 0.2, ease: 'easeInBack', bodyPitch: -0.1, bodyYaw: -0.35, aim: { rArm: [-0.22, 0.92, 0.32], lArm: [0.22, 0.06, 0.97] } },
  { t: 0.36, ease: 'easeOutQuint', bodyPitch: -0.18, bodyYaw: 0.34, jawOpen: 0.88, aim: { rArm: [0, 0.24, 0.97], rForeArm: [0, 0.24, 0.97], lArm: [0.24, 0.08, 0.96] } },
  { t: 0.8, ease: 'easeOutQuad', bodyPitch: -0.08, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyYaw: 0.24, jawOpen: 0 },
];

export const suneoMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime (Suneo Honekawa)',
  styleSummary: 'Tay điều khiển RC kèm Drone hộ vệ bay cạnh, quét chân thấp & chỉ tay gọi laser',
  vfxSignature: 'tech_air',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.4, 0.025, 0.28);
    setProp(pose, 'rc_controller', 'right', { scale: 1.04 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 0.96, swingPitch: Math.sin(ctx.t * 3) * 0.14 });
  },
  run(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.02 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 0.95, swingPitch: 0.25 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.24, freq: 15.8, stride: 0.82, bounce: 0.08 });
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.0 });
    applyStandardDash(ctx, pose);
  },
  jump(ctx, pose) {
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 0.98 });
    applyStandardJump(ctx, pose);
  },
  combo1(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.14 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.0 });
    sampleKeyframeTrack(COMBO1_POKE, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.28, yOffset: 1.06, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'prop_tip', 0.3);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.08 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.06 });
    sampleKeyframeTrack(COMBO2_SWEEP, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.44, yOffset: 0.48, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.36);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.26 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.14 });
    sampleKeyframeTrack(COMBO3_ANTENNA_SPIN, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.5, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.24 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.32, swingPitch: 0.38 });
    sampleKeyframeTrack(SKILL1_DRONE_CMD, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 34;
  },
  skill2(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.06 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.1 });
    sampleKeyframeTrack(SKILL2_EVADE_COUNTER, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.52;
    setSlash(pose, 'thrust', { radius: 1.42, yOffset: 1.04, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rHand', 0.38);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'rc_controller', 'left', { scale: 1.24 });
    setOffhandProp(pose, 'rc_drone', 'back', { tint: '#38bdf8', scale: 1.55 });
    setHands(pose, 'grip', 'point');
    sampleKeyframeTrack(ULTIMATE_ROBOT_LASER, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 2.1, yOffset: 1.15, triggerAt: 0.26 });
    setExtraSlash(pose, 'spin', { radius: 1.8, yOffset: 1.1, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'rHand', 0.48);
    pose.blendRate = 32;
  },
  victory(ctx, pose) {
    setProp(pose, 'rc_controller', 'right', { scale: 1.12 });
    setOffhandProp(pose, 'rc_drone', 'back', { scale: 1.08 });
    setHands(pose, 'point', 'grip');
    applyStandardVictory(ctx, pose);
  },
};
