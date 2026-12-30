import * as THREE from 'three';
import {
  applyGuardCrouch,
  applyIdleBase,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_IAI_DRAW: readonly PoseKeyframe[] = [
  { t: 0.0, propSwingPitch: -0.15, bodyYaw: 0.42 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetY: -0.07, bodyYaw: 0.84, propSwingPitch: -0.62, aim: { rArm: [-0.42, -0.25, -0.87] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.4, bodyPitch: 0.22, bodyYaw: -0.82, propSwingPitch: 0.72, scale: [0.94, 0.96, 1.16], aim: { rArm: [0, 0.08, 0.99], lArm: [0.45, -0.2, -0.87] } },
  { t: 0.68, ease: 'easeOutQuad', bodyOffsetZ: 0.18, bodyYaw: -0.28, propSwingPitch: 0.32, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyOffsetY: 0, bodyPitch: 0.08, bodyYaw: 0.38, propSwingPitch: -0.15 },
];

const COMBO2_REVERSE_SLASH: readonly PoseKeyframe[] = [
  { t: 0.0, propSwingPitch: -0.25, propSwingYaw: 0, bodyYaw: -0.4 },
  { t: 0.15, ease: 'easeInBack', propSwingYaw: -0.82, bodyYaw: -0.78, aim: { rArm: [0, -0.42, 0.91] } },
  { t: 0.32, ease: 'easeOutQuint', bodyOffsetZ: 0.34, propSwingPitch: -0.5, propSwingYaw: 0.92, bodyYaw: 0.76, aim: { rArm: [-0.75, 0.65, 0.1], rThigh: [-0.36, 0.5, 0.78] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, propSwingPitch: -0.15, propSwingYaw: 0, bodyYaw: 0.38 },
];

const COMBO3_MOON_CLEAVE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetY: -0.06, propSwingPitch: -0.68 },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.4, bodyOffsetZ: 0.3, bodyYaw: Math.PI * 1.55, propSwingPitch: 0.74, aim: { rArm: [0, 0.08, 0.99] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyYaw: Math.PI * 2.0, propSwingPitch: -0.15 },
];

const SKILL1_BATTOJUTSU: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyOffsetY: 0, propSwingPitch: -0.25 },
  { t: 0.16, ease: 'easeInBack', bodyPitch: 0.42, bodyOffsetY: -0.14, bodyOffsetZ: -0.14, propSwingPitch: -0.66, scale: [1.1, 0.86, 1.08] },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.66, bodyOffsetY: -0.04, bodyOffsetZ: 0.54, propSwingPitch: 0.82, scale: [0.9, 0.92, 1.28], aim: { rArm: [0, 0.08, 0.99], lArm: [0.42, -0.25, -0.87] } },
  { t: 0.72, ease: 'easeOutQuad', bodyPitch: 0.28, bodyOffsetZ: 0.28, propSwingPitch: 0.45, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetY: 0, bodyOffsetZ: 0, propSwingPitch: -0.15 },
];

const SKILL2_AZURE_WAVE: readonly PoseKeyframe[] = [
  { t: 0.0, propSwingPitch: -0.2, bodyYaw: 0.3 },
  { t: 0.16, ease: 'easeInBack', propSwingPitch: -0.72, bodyYaw: 0.72, aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.28, 0.95, 0.14] } },
  { t: 0.34, ease: 'easeOutQuint', propSwingPitch: 0.7, bodyYaw: -0.62, bodyOffsetZ: 0.24, aim: { rArm: [0, -0.42, 0.91], lArm: [0.1, -0.38, 0.92] } },
  { t: 1.0, ease: 'easeInOutCubic', propSwingPitch: -0.15, bodyYaw: 0.38, bodyOffsetZ: 0 },
];

export const sakuraMoveset: CharacterMoveset = {
  sourceRef: 'Anime Iaido / Battōjutsu Swordsman',
  styleSummary: 'Katana gắn khớp cổ tay thật, chạy ninja thấp, rút kiếm Iaido & bão kiếm Thiên Lam',
  vfxSignature: 'azure_blossom',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.4, 0.024, 0.38);
    setProp(pose, 'katana', 'right', { tint: '#60a5fa', scale: 1.08, swingPitch: -0.15 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.05 });
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.15 : ctx.t * 16.5;
    const s = Math.sin(phase);
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.58;
    pose.bodyOffsetY = Math.abs(Math.cos(phase)) * 0.06 * ctx.h - 0.05 * ctx.h;
    pose.aimDirs.rArm = v(-0.35, -0.25, -0.9);
    pose.aimDirs.lArm = v(0.45, -0.25, -0.86);
    pose.aimDirs.lThigh = v(0.12, -0.78, s * 0.82);
    pose.aimDirs.lShin = v(0, -0.9, Math.max(-0.72, -s * 0.5 - 0.2));
    pose.aimDirs.rThigh = v(-0.12, -0.78, -s * 0.82);
    pose.aimDirs.rShin = v(0, -0.9, Math.max(-0.72, s * 0.5 - 0.2));
    setProp(pose, 'katana', 'right', { tint: '#60a5fa', scale: 1.06, swingPitch: -0.5 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.04 });
    pose.blendRate = 28;
  },
  crouch(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#93c5fd', scale: 1.12, swingPitch: -0.95, swingYaw: 0.45 });
    applyGuardCrouch(ctx, pose, 0.14);
  },
  dash(ctx, pose) {
    applyStandardDash(ctx, pose);
    setProp(pose, 'katana', 'right', { tint: '#60a5fa', scale: 1.1, swingPitch: -0.85 });
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#60a5fa', scale: 1.18 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.06 });
    sampleKeyframeTrack(COMBO1_IAI_DRAW, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.66, yOffset: 1.06, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'prop_tip', 0.44);
    pose.blendRate = 44;
  },
  combo2(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#93c5fd', scale: 1.22 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.06 });
    sampleKeyframeTrack(COMBO2_REVERSE_SLASH, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.72, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 44;
  },
  combo3(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#dbeafe', scale: 1.32 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.08 });
    sampleKeyframeTrack(COMBO3_MOON_CLEAVE, ctx.p, pose);
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.55;
    setSlash(pose, 'spin', { radius: 1.92, yOffset: 1.08, triggerAt: 0.24 });
    setExtraSlash(pose, 'claw_x', { radius: 1.72, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.54);
    pose.blendRate = 44;
  },
  skill1(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#38bdf8', scale: 1.28 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.08 });
    sampleKeyframeTrack(SKILL1_BATTOJUTSU, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.58;
    setSlash(pose, 'thrust', { radius: 1.9, yOffset: 1.04, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.52);
    pose.blendRate = 44;
  },
  skill2(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#60a5fa', scale: 1.24 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.08 });
    sampleKeyframeTrack(SKILL2_AZURE_WAVE, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.76, yOffset: 1.12, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 42;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'katana', 'right', { tint: '#dbeafe', scale: 1.48 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.12 });
    const settleW = THREE.MathUtils.smoothstep(ctx.p, 0.36, 0.56);
    pose.bodyYaw = (1 - settleW) * Math.sin(ctx.t * 24) * 1.15 + settleW * 0.28;
    pose.bodyPitch = THREE.MathUtils.lerp(0.14, 0.26, settleW);
    pose.afterimage = ctx.p < 0.48;
    pose.aimDirs.rArm = v(0, 0.08, 0.99);
    pose.aimDirs.lArm = v(THREE.MathUtils.lerp(0.45, 0, settleW), THREE.MathUtils.lerp(-0.18, 0.08, settleW), 0.96);
    setSlash(pose, 'claw_x', { radius: 2.3, yOffset: 1.12, triggerAt: 0.28 });
    setExtraSlash(pose, 'thrust', { radius: 2.1, yOffset: 1.1, triggerAt: 0.34 });
    setTrailing(pose, ctx, 'prop_tip', 0.6);
    pose.blendRate = 40;
  },
  victory(ctx, pose) {
    setProp(pose, 'katana', 'right', { scale: 1.12, swingYaw: Math.sin(ctx.t * 4) * 0.25 });
    setOffhandProp(pose, 'katana_saya', 'back', { scale: 1.06 });
    applyStandardVictory(ctx, pose);
  },
};
