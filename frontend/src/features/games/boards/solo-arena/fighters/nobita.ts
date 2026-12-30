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
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_BOOK_SMACK = buildHorizSlashTrack(1, 0.26);
const COMBO2_SNAP_KICK = buildFrontSnapKickTrack(0.28);
const COMBO3_BOOK_SLAM = buildOverheadSlamTrack(0.28, 0.32);

const SKILL1_SNIPER_SLINGSHOT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0.14 },
  { t: 0.2, ease: 'easeInBack', bodyYaw: 0.54, aim: { lArm: [0, 0.1, 0.99], lForeArm: [0, 0.1, 0.99], rArm: [-0.28, 0.16, 0.5], rForeArm: [0, 0.1, 0.99] } },
  { t: 0.36, ease: 'easeOutQuint', bodyYaw: 0.44, bodyOffsetZ: -0.1, aim: { lArm: [0, 0.14, 0.99], rArm: [-0.46, -0.22, -0.86] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0.24, bodyOffsetZ: 0 },
];

const SKILL2_LAMP_CANNON: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetZ: 0.08, aim: { rArm: [-0.14, 0.08, 0.98], lArm: [0.14, 0.08, 0.98] } },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetZ: -0.2, bodyPitch: -0.18, aim: { rArm: [-0.08, 0.2, 0.98], lArm: [0.08, 0.2, 0.98] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08 },
];

const ULTIMATE_LIBRARY_RAIN: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0 },
  { t: 0.22, ease: 'easeOutBack', bodyOffsetY: 0.32, bodyPitch: -0.2, jawOpen: 0.88, aim: { lArm: [0.24, 0.95, 0.16], rArm: [-0.24, 0.95, 0.16] } },
  { t: 0.72, ease: 'easeInOutCubic', bodyOffsetY: 0.24, jawOpen: 0.4 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, jawOpen: 0 },
];

export const nobitaMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime (Nobita Nobi)',
  styleSummary: 'Sách giáo khoa phản đòn, súng tia chớp 0.1s Thiện Xạ Bách Phát & Đèn Pin Thu Nhỏ',
  vfxSignature: 'study_pages',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.4, 0.03, 0.24);
    setProp(pose, 'book', 'right', { scale: 0.98 });
  },
  run(ctx, pose) {
    setProp(pose, 'book', 'right', { scale: 0.96 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.26, freq: 15.8, stride: 0.8, bounce: 0.09 });
  },
  crouch: applyGuardCrouch,
  dash: applyStandardDash,
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'book', 'right', { scale: 1.14 });
    sampleKeyframeTrack(COMBO1_BOOK_SMACK, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.28, yOffset: 1.04, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.3);
    pose.blendRate = 38;
  },
  combo2(ctx, pose) {
    setProp(pose, 'book', 'right', { scale: 1.1 });
    sampleKeyframeTrack(COMBO2_SNAP_KICK, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.38, yOffset: 1.04, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.34);
    pose.blendRate = 40;
  },
  combo3(ctx, pose) {
    setProp(pose, 'book', 'right', { scale: 1.32 });
    sampleKeyframeTrack(COMBO3_BOOK_SLAM, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.52, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    setProp(pose, 'shock_gun', 'right', { scale: 1.32 });
    sampleKeyframeTrack(SKILL1_SNIPER_SLINGSHOT, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.44, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 40;
  },
  skill2(ctx, pose) {
    setProp(pose, 'small_light', 'right', { scale: 1.3 });
    sampleKeyframeTrack(SKILL2_LAMP_CANNON, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.52, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 34;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'shock_gun', 'right', { scale: 1.48 });
    setOffhandProp(pose, 'small_light', 'left', { scale: 1.28 });
    sampleKeyframeTrack(ULTIMATE_LIBRARY_RAIN, ctx.p, pose);
    setExtraSlash(pose, 'spin', { radius: 1.95, yOffset: 1.05, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.5);
    pose.blendRate = 30;
  },
  victory(ctx, pose) {
    setProp(pose, 'shock_gun', 'right', { scale: 1.18 });
    applyStandardVictory(ctx, pose);
  },
};
