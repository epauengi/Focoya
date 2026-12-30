import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardJump,
  applyStandardVictory,
  buildFrontSnapKickTrack,
  buildHorizSlashTrack,
  buildOverheadSlamTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_SACK_WHIP = buildHorizSlashTrack(1, 0.28);
const COMBO2_BOOT_STOMP = buildFrontSnapKickTrack(0.26);
const COMBO3_SACK_SLAM = buildOverheadSlamTrack(0.26, 0.38);

const SKILL1_GIFT_PITCH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0.2, bodyOffsetZ: 0 },
  { t: 0.18, ease: 'easeInBack', bodyYaw: -0.94, bodyOffsetZ: -0.1, bodyPitch: -0.12, aim: { rArm: [-0.62, 0.22, -0.75], lArm: [0.38, 0.1, 0.92], lThigh: [0.14, 0.22, 0.96] } },
  { t: 0.36, ease: 'easeOutQuint', bodyYaw: 0.8, bodyOffsetZ: 0.34, bodyPitch: 0.28, jawOpen: 0.7, aim: { rArm: [0.06, 0.42, 0.91], lArm: [0.46, -0.24, -0.85] } },
  { t: 0.68, ease: 'easeOutQuad', bodyYaw: 0.36, bodyOffsetZ: 0.14 },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0.2, bodyOffsetZ: 0, bodyPitch: 0.08, jawOpen: 0 },
];

const SKILL2_SNOW_BELL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.2, ease: 'easeOutBack', bodyOffsetY: 0.14, propSwingPitch: -0.65, aim: { rArm: [-0.26, 0.95, 0.16], lArm: [0.75, 0.65, 0.1] } },
  { t: 0.45, ease: 'easeInOutCubic', bodyOffsetY: 0.2, propSwingPitch: 0.65, aim: { rArm: [-0.24, 0.95, 0.18], lArm: [0.78, 0.62, 0.1] } },
  { t: 0.72, ease: 'easeInOutCubic', bodyOffsetY: 0.14, propSwingPitch: -0.55 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, propSwingPitch: 0 },
];

const ULTIMATE_BLIZZARD: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
  { t: 0.2, ease: 'easeInBack', bodyOffsetY: -0.1, bodyPitch: 0.26, scale: [1.14, 0.86, 1.12] },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.34, bodyPitch: -0.32, jawOpen: 0.94, scale: [1.08, 1.08, 1.08], aim: { lArm: [0.94, 0.28, -0.18], rArm: [-0.94, 0.28, -0.18] } },
  { t: 0.76, ease: 'easeOutQuad', bodyOffsetY: 0.2, bodyPitch: -0.14, jawOpen: 0.3 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, jawOpen: 0, scale: [1, 1, 1] },
];

export const santaMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Winter Knight Lore',
  styleSummary: 'Quất bao quà nặng, đá bốt tuyết, ném quà bóng chày & song khí chuông băng bão tuyết',
  vfxSignature: 'frost',
  heavyFootsteps: true,
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 3.6, 0.024, 0.22);
    setProp(pose, 'gift_sack', 'right', { scale: 1.08 });
  },
  run(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 1.04 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.22, freq: 11.2, bounce: 0.06, stride: 0.76 });
  },
  crouch(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 1.2 });
    applyGuardCrouch(ctx, pose, 0.14);
  },
  dash(ctx, pose) {
    // Frost sleigh-skate slide dash
    pose.bodyPitch = 0.28;
    pose.bodyRoll = -0.18;
    pose.bodyOffsetY = -0.08 * ctx.h;
    pose.aimDirs.lThigh = v(0.18, -0.58, 0.8);
    pose.aimDirs.rThigh = v(-0.18, -0.82, -0.54);
    setProp(pose, 'gift_sack', 'right', { scale: 1.08 });
    pose.afterimage = true;
    pose.blendRate = 28;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 1.2 });
    sampleKeyframeTrack(COMBO1_SACK_WHIP, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.5, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 34;
  },
  combo2(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 1.18 });
    sampleKeyframeTrack(COMBO2_BOOT_STOMP, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.56, yOffset: 1.06, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 34;
  },
  combo3(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 1.32 });
    sampleKeyframeTrack(COMBO3_SACK_SLAM, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.76, yOffset: 1.12, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.5);
    pose.blendRate = 36;
  },
  skill1(ctx, pose) {
    setProp(pose, 'gift_sack', 'right', { scale: 0.96 });
    sampleKeyframeTrack(SKILL1_GIFT_PITCH, ctx.p, pose);
    setTrailing(pose, ctx, 'rHand', 0.38);
    pose.blendRate = 34;
  },
  skill2(ctx, pose) {
    setProp(pose, 'snow_bell', 'right', { scale: 1.44 });
    sampleKeyframeTrack(SKILL2_SNOW_BELL, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.34);
    pose.blendRate = 24;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'snow_bell', 'right', { scale: 1.42 });
    setOffhandProp(pose, 'snow_bell', 'left', { scale: 1.38 });
    sampleKeyframeTrack(ULTIMATE_BLIZZARD, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.25, yOffset: 1.0, triggerAt: 0.28 });
    setExtraSlash(pose, 'vert', { radius: 1.9, yOffset: 1.12, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 28;
  },
  victory(ctx, pose) {
    setProp(pose, 'snow_bell', 'right', { scale: 1.32, swingPitch: Math.sin(ctx.t * 8) * 0.45 });
    setOffhandProp(pose, 'gift_sack', 'left', { scale: 1.1 });
    applyStandardVictory(ctx, pose);
  },
};
