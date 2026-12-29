import {
  applyGuardCrouch,
  applyIdleBase,
  applyStandardJump,
  applyStandardVictory,
  buildBackflipKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setHands,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_CLAW_L: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0.2, bodyYaw: 0.25 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.06, bodyYaw: 0.68, aim: { lArm: [0.68, 0.24, -0.7], rArm: [-0.42, -0.2, -0.88] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.34, bodyPitch: 0.34, bodyYaw: -0.64, scale: [0.94, 0.94, 1.16], aim: { lArm: [-0.12, 0.08, 0.99], lForeArm: [-0.08, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.2, bodyYaw: 0.28, scale: [1, 1, 1] },
];

const COMBO2_TWIN_CLAW: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0.22 },
  { t: 0.15, ease: 'easeInBack', bodyOffsetZ: -0.08, bodyPitch: -0.1, aim: { lArm: [0.9, 0.24, -0.34], rArm: [-0.9, 0.24, -0.34] } },
  { t: 0.32, ease: 'easeOutQuint', bodyOffsetZ: 0.4, bodyPitch: 0.44, scale: [0.94, 0.92, 1.2], aim: { lArm: [-0.26, 0.1, 0.96], rArm: [0.26, 0.1, 0.96] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.2, scale: [1, 1, 1] },
];

const COMBO3_MOON_KICK = buildBackflipKickTrack(0.52, 0.28);

const SKILL1_NIGHT_LUNGE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.22, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.54, bodyOffsetY: -0.1, bodyOffsetZ: -0.12, scale: [1.12, 0.84, 1.08] },
  { t: 0.32, ease: 'easeOutQuint', bodyPitch: 0.74, bodyOffsetZ: 0.54, scale: [0.9, 0.88, 1.3], aim: { rArm: [0, 0.08, 0.99], lArm: [0.46, -0.22, -0.86] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.2, bodyOffsetZ: 0, bodyOffsetY: 0, scale: [1, 1, 1] },
];

const SKILL2_CRESCENT_THROW: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0.18 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: 0.3, bodyYaw: -0.7, aim: { rArm: [-0.82, 0.26, -0.5], lArm: [0.55, 0.2, 0.81] } },
  { t: 0.34, ease: 'easeOutQuint', bodyOffsetY: 0.4, bodyYaw: 0.78, aim: { rArm: [0.06, 0.16, 0.98], lArm: [0.92, 0.22, -0.28] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyYaw: 0.28 },
];

const ULTIMATE_FULL_MOON_ASSASSIN: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: -0.12, bodyPitch: 0.44, scale: [1.16, 0.82, 1.12] },
  { t: 0.52, ease: 'linear', bodyOffsetY: 0.46, bodyYaw: Math.PI * 2.5, aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 0.84, ease: 'easeOutQuad', bodyOffsetY: 0.14, bodyYaw: Math.PI * 4.0 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyYaw: Math.PI * 4.0, bodyPitch: 0.2, scale: [1, 1, 1] },
];

export const catKidMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Night Cat Assassin Lore',
  styleSummary: 'Song trảo bạc Twin Claws, chạy săn mồi báo đêm, cào X-slash & đá backflip trăng rằm',
  vfxSignature: 'moon_blade',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 5.4, 0.032, 0.34);
    pose.bodyPitch = 0.22;
    pose.bodyOffsetY -= 0.05 * ctx.h;
    setProp(pose, 'twin_claw', 'right', { scale: 1.0 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.0 });
    setHands(pose, 'claw', 'claw');
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.25 : ctx.t * 18.5;
    const s = Math.sin(phase);
    pose.bodyPitch = ctx.isBackstepping ? -0.16 : 0.62;
    pose.bodyOffsetY = Math.abs(Math.cos(phase)) * 0.075 * ctx.h - 0.06 * ctx.h;
    pose.aimDirs.lArm = v(0.32, -0.45, -s * 0.84);
    pose.aimDirs.rArm = v(-0.32, -0.45, s * 0.84);
    pose.aimDirs.lThigh = v(0.14, -0.68, s * 0.86);
    pose.aimDirs.lShin = v(0.04, -0.84, Math.max(-0.8, -s * 0.5 - 0.28));
    pose.aimDirs.rThigh = v(-0.14, -0.68, -s * 0.86);
    pose.aimDirs.rShin = v(-0.04, -0.84, Math.max(-0.8, s * 0.5 - 0.28));
    setProp(pose, 'twin_claw', 'right', { scale: 1.02 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.02 });
    pose.blendRate = 30;
  },
  crouch(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.06 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.06 });
    applyGuardCrouch(ctx, pose, 0.16);
  },
  dash(ctx, pose) {
    pose.bodyPitch = 0.76;
    pose.bodyOffsetY = -0.09 * ctx.h;
    pose.scaleZ = 1.22;
    pose.aimDirs.lArm = v(0, -0.42, 0.91);
    pose.aimDirs.rArm = v(0, -0.42, 0.91);
    setProp(pose, 'twin_claw', 'right', { scale: 1.1 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.1 });
    pose.afterimage = true;
    pose.blendRate = 38;
  },
  jump(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.0 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.0 });
    applyStandardJump(ctx, pose);
  },
  combo1(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.1 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.16 });
    sampleKeyframeTrack(COMBO1_CLAW_L, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.36, yOffset: 1.04, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'prop_tip', 0.34);
    pose.blendRate = 44;
  },
  combo2(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.2 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.2 });
    sampleKeyframeTrack(COMBO2_TWIN_CLAW, ctx.p, pose);
    setSlash(pose, 'claw_x', { radius: 1.54, yOffset: 1.06, triggerAt: 0.22 });
    setExtraSlash(pose, 'horiz', { radius: 1.4, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 44;
  },
  combo3(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.22 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.22 });
    sampleKeyframeTrack(COMBO3_MOON_KICK, ctx.p, pose);
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.62;
    setSlash(pose, 'uppercut', { radius: 1.66, yOffset: 1.12, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rFoot', 0.44);
    pose.blendRate = 44;
  },
  skill1(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.28 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.28 });
    sampleKeyframeTrack(SKILL1_NIGHT_LUNGE, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.56;
    setSlash(pose, 'thrust', { radius: 1.72, yOffset: 1.02, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 44;
  },
  skill2(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.18 });
    sampleKeyframeTrack(SKILL2_CRESCENT_THROW, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.44, yOffset: 1.16, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.38);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { tint: '#e2e8f0', scale: 1.45 });
    setOffhandProp(pose, 'twin_claw', 'left', { tint: '#e2e8f0', scale: 1.45 });
    sampleKeyframeTrack(ULTIMATE_FULL_MOON_ASSASSIN, ctx.p, pose);
    pose.afterimage = ctx.p > 0.18 && ctx.p < 0.78;
    setSlash(pose, 'claw_x', { radius: 2.22, yOffset: 1.1, triggerAt: 0.28 });
    setExtraSlash(pose, 'spin', { radius: 2.05, yOffset: 1.05, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 40;
  },
  victory(ctx, pose) {
    setProp(pose, 'twin_claw', 'right', { scale: 1.08 });
    setOffhandProp(pose, 'twin_claw', 'left', { scale: 1.08 });
    applyStandardVictory(ctx, pose);
  },
};
