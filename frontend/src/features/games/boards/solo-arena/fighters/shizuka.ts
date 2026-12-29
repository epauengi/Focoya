import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardJump,
  applyStandardVictory,
  buildRoundhouseKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_BOW_STRIKE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0.2, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyYaw: -0.54, propSwingPitch: -0.45, aim: { rArm: [-0.46, -0.18, -0.87] } },
  { t: 0.32, ease: 'easeOutQuint', bodyYaw: 0.48, bodyOffsetZ: 0.26, propSwingPitch: 0.9, aim: { rArm: [0, 0.46, 0.88], lArm: [0.36, 0.1, 0.92] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0.2, bodyOffsetZ: 0, propSwingPitch: 0 },
];

const COMBO2_BALLET_KICK = buildRoundhouseKickTrack(0.28, 0.3);

const COMBO3_PIROUETTE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: -0.06, scale: [1.08, 0.92, 1.06] },
  { t: 0.42, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.5, bodyOffsetY: 0.28, aim: { rArm: [-0.94, 0.2, -0.25], lArm: [0.3, 0.22, 0.92] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0, scale: [1, 1, 1] },
];

const SKILL2_LULLABY: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyRoll: 0 },
  { t: 0.28, ease: 'easeOutBack', bodyOffsetY: 0.24, bodyRoll: 0.14, aim: { rArm: [-0.72, 0.66, 0.12], lArm: [0.28, 0.3, 0.9] } },
  { t: 0.65, ease: 'easeInOutCubic', bodyOffsetY: 0.18, bodyRoll: -0.14 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyRoll: 0 },
];

const ULTIMATE_PETAL_STORM: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: 0.2, bodyPitch: -0.12, aim: { lArm: [0.24, 0.32, 0.92], rArm: [-0.28, 0.95, 0.14] } },
  { t: 0.4, ease: 'easeOutQuint', bodyOffsetY: 0.34, bodyPitch: -0.22, jawOpen: 0.58, aim: { lArm: [0.2, 0.34, 0.92], rArm: [-0.14, 0.96, 0.2] } },
  { t: 0.8, ease: 'easeOutQuad', bodyOffsetY: 0.16, bodyPitch: -0.1, jawOpen: 0.15 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, jawOpen: 0 },
];

export const shizukaMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime (Shizuka Minamoto)',
  styleSummary: 'Song khí Vĩ cầm + Cung kéo hồng, đá ba-lê Grand Jeté & bão cánh hoa anh đào',
  vfxSignature: 'petals',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 3.8, 0.022, 0.22);
    setProp(pose, 'violin', 'left', { scale: 1.04 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.06, swingPitch: Math.sin(ctx.t * 3.2) * 0.24 });
  },
  run(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.02 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.02, swingPitch: -0.35 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.14, freq: 13.8, bounce: 0.09, stride: 0.78, roll: 0.08 });
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    // 360° Sakura waltz twirl dash
    setProp(pose, 'violin', 'left', { scale: 1.04 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.08 });
    pose.bodyYaw = ctx.p * Math.PI * 2;
    pose.bodyOffsetY = 0.1;
    pose.afterimage = true;
    pose.blendRate = 34;
  },
  jump(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.04 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.04 });
    applyStandardJump(ctx, pose);
  },
  combo1(ctx, pose) {
    setProp(pose, 'violin_bow', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'violin', 'left', { scale: 1.06 });
    sampleKeyframeTrack(COMBO1_BOW_STRIKE, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.38, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.34);
    pose.blendRate = 38;
  },
  combo2(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.08 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.12 });
    sampleKeyframeTrack(COMBO2_BALLET_KICK, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.48, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.38);
    pose.blendRate = 38;
  },
  combo3(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.2 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.24 });
    sampleKeyframeTrack(COMBO3_PIROUETTE, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.66, yOffset: 1.05, triggerAt: 0.24 });
    setExtraSlash(pose, 'diag_up', { radius: 1.5, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.42);
    pose.blendRate = 38;
  },
  skill1(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.18 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.22, swingYaw: Math.sin(ctx.t * 32) * 0.45 });
    pose.aimDirs.lArm = v(0.26, 0.24, 0.92);
    pose.aimDirs.rArm = v(-0.2 + Math.sin(ctx.t * 28) * 0.25, 0.28, 0.92);
    setSlash(pose, 'diag_up', { radius: 1.38, yOffset: 1.15, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 32;
  },
  skill2(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.2 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.18 });
    sampleKeyframeTrack(SKILL2_LULLABY, ctx.p, pose);
    pose.blendRate = 20;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.42 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.46 });
    sampleKeyframeTrack(ULTIMATE_PETAL_STORM, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 2.1, yOffset: 1.15, triggerAt: 0.28 });
    setExtraSlash(pose, 'spin', { radius: 1.9, yOffset: 1.05, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.52);
    pose.blendRate = 28;
  },
  victory(ctx, pose) {
    setProp(pose, 'violin', 'left', { scale: 1.12 });
    setOffhandProp(pose, 'violin_bow', 'right', { scale: 1.12 });
    applyStandardVictory(ctx, pose);
  },
};
