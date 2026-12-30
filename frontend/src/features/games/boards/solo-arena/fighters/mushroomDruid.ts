import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildFrontSnapKickTrack,
  buildHorizSlashTrack,
  buildOverheadSlamTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_SWIPE = buildHorizSlashTrack(1, 0.28);
const COMBO2_STOMP_KICK = buildFrontSnapKickTrack(0.32);
const COMBO3_ROOT_SLAM = buildOverheadSlamTrack(0.26, 0.36);

const SKILL1_ROOT_SPIKES: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.2, ease: 'easeInBack', bodyOffsetY: 0.32, bodyPitch: -0.2, propSwingPitch: -0.68, aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.34, 0.85, 0.38] } },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: -0.06, bodyPitch: 0.38, propSwingPitch: 0.72, jawOpen: 0.68, scale: [1.14, 0.86, 1.12], aim: { rArm: [0, -0.44, 0.9] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, propSwingPitch: 0, jawOpen: 0, scale: [1, 1, 1] },
];

const SKILL2_LIVING_SAP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0 },
  { t: 0.26, ease: 'easeOutBack', bodyOffsetY: 0.24, bodyPitch: -0.14, aim: { rArm: [-0.24, 0.96, 0.14], lArm: [0.24, 0.96, 0.14] } },
  { t: 0.72, ease: 'easeInOutCubic', bodyOffsetY: 0.18, bodyPitch: -0.08 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08 },
];

const ULTIMATE_FOREST_WRATH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: -0.1, bodyPitch: 0.26, scale: [1.16, 0.84, 1.14] },
  { t: 0.4, ease: 'easeOutQuint', bodyOffsetY: 0.36, bodyPitch: -0.32, jawOpen: 0.94, aim: { rArm: [-0.22, 0.96, 0.14], lArm: [0.94, 0.24, -0.22] } },
  { t: 0.78, ease: 'easeOutQuad', bodyOffsetY: 0.16, bodyPitch: -0.12, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, jawOpen: 0, scale: [1, 1, 1] },
];

export const mushroomDruidMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Forest Guardian Lore',
  styleSummary: 'Trượng rễ cổ thụ Thiếu Lâm, đá stomp đẩy lui, cắm trượng rễ gai & Thịnh Nộ Đại Ngàn',
  vfxSignature: 'nature',
  heavyFootsteps: true,
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 3.4, 0.022, 0.26);
    setProp(pose, 'root_staff', 'right', { tint: '#4ade80', scale: 1.1 });
  },
  run(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.06, swingPitch: -0.28 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.2, freq: 11.2, stride: 0.78, bounce: 0.06 });
  },
  crouch(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.12, swingPitch: 0.15 });
    applyGuardCrouch(ctx, pose, 0.14);
    pose.aimDirs.rArm = v(-0.18, 0.35, 0.92);
  },
  dash(ctx, pose) {
    applyStandardDash(ctx, pose);
    setProp(pose, 'root_staff', 'right', { scale: 1.08 });
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.16 });
    sampleKeyframeTrack(COMBO1_SWIPE, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.52, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 36;
  },
  combo2(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.18 });
    sampleKeyframeTrack(COMBO2_STOMP_KICK, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.58, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 36;
  },
  combo3(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.36 });
    sampleKeyframeTrack(COMBO3_ROOT_SLAM, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.76, yOffset: 1.1, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.65, yOffset: 0.55, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.5);
    pose.blendRate = 38;
  },
  skill1(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { tint: '#22c55e', scale: 1.34 });
    sampleKeyframeTrack(SKILL1_ROOT_SPIKES, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.68, yOffset: 0.85, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { tint: '#86efac', scale: 1.3 });
    sampleKeyframeTrack(SKILL2_LIVING_SAP, ctx.p, pose);
    pose.blendRate = 22;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { tint: '#bbf7d0', scale: 1.58 });
    sampleKeyframeTrack(ULTIMATE_FOREST_WRATH, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.25, yOffset: 1.0, triggerAt: 0.28 });
    setExtraSlash(pose, 'vert', { radius: 2.0, yOffset: 1.15, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 30;
  },
  victory(ctx, pose) {
    setProp(pose, 'root_staff', 'right', { scale: 1.16 });
    applyStandardVictory(ctx, pose);
  },
};
