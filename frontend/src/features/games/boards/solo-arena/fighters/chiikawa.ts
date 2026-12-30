import {
  applyGuardCrouch,
  applyIdleBase,
  applyStandardJump,
  buildFrontSnapKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_SMACK: readonly PoseKeyframe[] = [
  { t: 0.0, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', propSwingPitch: -0.7, aim: { rArm: [-0.28, 0.95, 0.14] } },
  { t: 0.32, ease: 'easeOutQuint', propSwingPitch: 0.65, bodyPitch: 0.32, bodyOffsetZ: 0.26, aim: { rArm: [0, -0.42, 0.91] } },
  { t: 1.0, ease: 'easeInOutCubic', propSwingPitch: 0, bodyPitch: 0.08, bodyOffsetZ: 0 },
];

const COMBO2_POGO_KICK = buildFrontSnapKickTrack(0.28);

const COMBO3_FLIP_SLAM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.38, ease: 'easeOutQuint', bodyPitch: Math.PI, bodyOffsetY: 0.5, propSwingPitch: 0.68 },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: Math.PI * 2.0, bodyOffsetY: 0, propSwingPitch: 0 },
];

const SKILL1_CHAOTIC_FLIP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetY: 0, bodyOffsetZ: 0 },
  { t: 0.38, ease: 'easeOutQuint', bodyPitch: Math.PI * 1.15, bodyOffsetY: 0.42, bodyOffsetZ: 0.38 },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: Math.PI * 2.0, bodyOffsetY: 0, bodyOffsetZ: 0 },
];

const ULTIMATE_YAHA_STORM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
  { t: 0.48, ease: 'linear', bodyOffsetY: 0.48, bodyYaw: Math.PI * 2.0, aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.28, 0.95, 0.14] } },
  { t: 1.0, ease: 'easeOutQuad', bodyOffsetY: 0, bodyYaw: Math.PI * 4.0 },
];

export const chiikawaMoveset: CharacterMoveset = {
  sourceRef: 'Chiikawa Anime (Usagi / うさぎ)',
  styleSummary: 'Gậy vàng hai đầu kết hợp chĩa thảo phạt Sasumata, cú đạp thỏ Ura! & Đại Thảo Phạt Yaha!!',
  vfxSignature: 'stars',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 7.2, 0.055, 0.14);
    setProp(pose, 'yaha_stick', 'right', { scale: 1.04, swingPitch: Math.sin(ctx.t * 6) * 0.25 });
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.15 : ctx.t * 16.5;
    const hop = Math.abs(Math.sin(phase));
    pose.bodyOffsetY = hop * 0.15 * ctx.h;
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.28;
    pose.bodyRoll = Math.sin(phase * 0.5) * 0.18;
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    pose.aimDirs.lThigh = v(0.16, -0.7, Math.sin(phase) * 0.78);
    pose.aimDirs.rThigh = v(-0.16, -0.7, -Math.sin(phase) * 0.78);
    setProp(pose, 'yaha_stick', 'right', { scale: 1.06, swingPitch: Math.sin(phase) * 0.6 });
    pose.blendRate = 30;
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    pose.bodyPitch = 0.65;
    pose.bodyYaw = ctx.t * 20;
    pose.bodyOffsetY = 0.08;
    pose.afterimage = true;
    setProp(pose, 'yaha_stick', 'right', { scale: 1.12 });
    pose.blendRate = 34;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { scale: 1.14 });
    sampleKeyframeTrack(COMBO1_SMACK, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.4, yOffset: 0.9, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 42;
  },
  combo2(ctx, pose) {
    setProp(pose, 'sasumata', 'right', { scale: 1.18, swingYaw: -0.9 * ctx.k });
    sampleKeyframeTrack(COMBO2_POGO_KICK, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.52, yOffset: 0.92, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.4);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { scale: 1.28 });
    setOffhandProp(pose, 'sasumata', 'left', { scale: 1.18 });
    sampleKeyframeTrack(COMBO3_FLIP_SLAM, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.58;
    setSlash(pose, 'vert', { radius: 1.72, yOffset: 0.98, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.6, yOffset: 0.9, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { scale: 1.28 });
    sampleKeyframeTrack(SKILL1_CHAOTIC_FLIP, ctx.p, pose);
    pose.afterimage = ctx.p > 0.12 && ctx.p < 0.62;
    setSlash(pose, 'spin', { radius: 1.76, yOffset: 0.98, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 42;
  },
  skill2(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { scale: 1.34 });
    pose.bodyOffsetY = 0.28 * Math.sin(ctx.p * Math.PI);
    pose.bodyPitch = -0.32;
    pose.bodyRoll = Math.sin(ctx.t * 48) * 0.12;
    pose.aimDirs.lArm = v(0.28, 0.95, 0.14);
    pose.aimDirs.rArm = v(-0.28, 0.95, 0.14);
    setSlash(pose, 'spin', { radius: 1.92, yOffset: 0.95, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.44);
    pose.blendRate = 34;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { tint: '#fde047', scale: 1.48 });
    setOffhandProp(pose, 'sasumata', 'left', { tint: '#facc15', scale: 1.35 });
    sampleKeyframeTrack(ULTIMATE_YAHA_STORM, ctx.p, pose);
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.72;
    setSlash(pose, 'spin', { radius: 2.25, yOffset: 1.05, triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 1.9, yOffset: 1.0, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 36;
  },
  victory(ctx, pose) {
    setProp(pose, 'yaha_stick', 'right', { scale: 1.22, swingYaw: Math.sin(ctx.t * 10) * 0.8 });
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 9.5)) * 0.24;
    pose.aimDirs.lArm = v(0.28, 0.95, 0.14);
    pose.aimDirs.rArm = v(-0.28, 0.95, 0.14);
    pose.blendRate = 20;
  },
};
