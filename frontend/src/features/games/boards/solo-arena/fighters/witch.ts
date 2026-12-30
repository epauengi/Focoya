import {
  applyGuardCrouch,
  applyStanceLegs,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildHorizSlashTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_STAFF_THRUST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.06, bodyYaw: 0.48, propSwingPitch: -0.45, aim: { rArm: [-0.45, -0.18, -0.87] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.3, bodyYaw: -0.44, propSwingPitch: 1.4, aim: { rArm: [0, 0.1, 0.99], lArm: [0.46, -0.22, -0.86] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyYaw: 0.22, propSwingPitch: 0 },
];

const COMBO2_ARCANE_SWEEP = buildHorizSlashTrack(-1, 0.32);

const COMBO3_MOON_SPIN: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0.06, propSwingPitch: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: 0.22, propSwingPitch: -0.62 },
  { t: 0.42, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.5, bodyOffsetY: 0.3, propSwingPitch: 0.65, aim: { rArm: [0, 0.1, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0.08, propSwingPitch: 0 },
];

const SKILL1_TRI_SIGIL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.08 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: 0.24, bodyPitch: -0.14, aim: { rArm: [-0.18, 0.65, 0.74], lArm: [0.22, 0.35, 0.91] } },
  { t: 0.36, ease: 'easeOutQuint', bodyOffsetY: 0.16, bodyOffsetZ: -0.14, bodyPitch: 0.18, jawOpen: 0.58, aim: { rArm: [0, 0.32, 0.94], lArm: [0, 0.12, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.08, bodyOffsetZ: 0, bodyPitch: 0.06, jawOpen: 0 },
];

const SKILL2_RUNE_PLANT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.08, propSwingPitch: 0 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: 0.38, bodyPitch: -0.2, propSwingPitch: -0.58, aim: { rArm: [-0.28, 0.95, 0.14] } },
  { t: 0.42, ease: 'easeOutQuint', bodyOffsetY: -0.06, bodyPitch: 0.38, propSwingPitch: 0.78, scale: [1.14, 0.86, 1.12], aim: { rArm: [0, -0.44, 0.9] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.08, bodyPitch: 0.06, propSwingPitch: 0, scale: [1, 1, 1] },
];

const ULTIMATE_ARCANE_METEOR: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0.1, bodyYaw: 0 },
  { t: 0.28, ease: 'easeOutBack', bodyOffsetY: 0.56, bodyPitch: -0.22, jawOpen: 0.88, aim: { rArm: [-0.24, 0.96, 0.14], lArm: [0.24, 0.96, 0.14] } },
  { t: 0.58, ease: 'easeOutQuint', bodyOffsetY: 0.44, bodyYaw: Math.PI * 1.5, jawOpen: 0.65, aim: { rArm: [-0.14, 0.98, 0.12], lArm: [0.4, 0.72, 0.56] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0.08, bodyYaw: Math.PI * 2.0, bodyPitch: 0.06, jawOpen: 0 },
];

export const witchMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Arcane Mage Lore',
  styleSummary: 'Bay side-saddle với trượng trăng khuyết, cắm trượng nổ cổ ngữ & mưa thiên thạch tím',
  vfxSignature: 'arcane',
  idle(ctx, pose) {
    pose.bodyOffsetY = 0.08 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.8) * 0.045);
    pose.bodyYaw = 0.22 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.0) * 0.05);
    pose.aimDirs.rArm = v(-0.5, -0.32, 0.8);
    pose.aimDirs.lArm = v(0.45, -0.4, 0.78);
    applyStanceLegs(pose);
    setProp(pose, 'witch_staff', 'right', { tint: '#c084fc', scale: 1.08 });
    setOffhandProp(pose, 'spell_grimoire', 'back', { scale: 0.96 });
    pose.blendRate = 12;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 0.65 : ctx.t * 7;
    pose.bodyOffsetY = 0.16 + Math.sin(phase) * 0.05;
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.32;
    pose.bodyRoll = Math.sin(phase * 0.5) * 0.09;
    pose.aimDirs.rArm = v(-0.32, -0.25, 0.92);
    pose.aimDirs.lArm = v(0.55, -0.25, -0.78);
    pose.aimDirs.lThigh = v(0.12, -0.78, -0.62);
    pose.aimDirs.rThigh = v(-0.12, -0.82, -0.56);
    setProp(pose, 'witch_staff', 'right', { tint: '#c084fc', scale: 1.08, swingPitch: -0.4 });
    pose.blendRate = 20;
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    applyStandardDash(ctx, pose);
    setProp(pose, 'witch_staff', 'right', { scale: 1.08 });
  },
  jump(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { scale: 1.08 });
    applyStandardJump(ctx, pose);
  },
  combo1(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { scale: 1.16 });
    sampleKeyframeTrack(COMBO1_STAFF_THRUST, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.4, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 38;
  },
  combo2(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { scale: 1.2 });
    sampleKeyframeTrack(COMBO2_ARCANE_SWEEP, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.5, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 38;
  },
  combo3(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { scale: 1.32 });
    sampleKeyframeTrack(COMBO3_MOON_SPIN, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.76, yOffset: 1.1, triggerAt: 0.24 });
    setExtraSlash(pose, 'diag_up', { radius: 1.6, yOffset: 1.12, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 38;
  },
  skill1(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { tint: '#d8b4fe', scale: 1.24 });
    setOffhandProp(pose, 'spell_grimoire', 'back', { scale: 1.28 });
    sampleKeyframeTrack(SKILL1_TRI_SIGIL, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.42);
    pose.blendRate = 34;
  },
  skill2(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { tint: '#a855f7', scale: 1.28 });
    setOffhandProp(pose, 'spell_grimoire', 'back', { scale: 1.24 });
    sampleKeyframeTrack(SKILL2_RUNE_PLANT, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.68, yOffset: 0.9, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 36;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { tint: '#e9d5ff', scale: 1.44 });
    setOffhandProp(pose, 'spell_grimoire', 'back', { tint: '#f3e8ff', scale: 1.46 });
    sampleKeyframeTrack(ULTIMATE_ARCANE_METEOR, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.2, yOffset: 1.2, triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 1.9, yOffset: 1.18, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 30;
  },
  victory(ctx, pose) {
    setProp(pose, 'witch_staff', 'right', { scale: 1.15 });
    setOffhandProp(pose, 'spell_grimoire', 'back', { scale: 1.08 });
    pose.bodyOffsetY = 0.14 + (ctx.reducedMotion ? 0 : Math.sin(ctx.t * 3.5) * 0.08);
    applyStandardVictory(ctx, pose);
  },
};
