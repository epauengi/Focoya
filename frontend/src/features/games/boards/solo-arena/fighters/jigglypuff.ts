import * as THREE from 'three';
import {
  buildDropkickTrack,
  buildFrontSnapKickTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_POUND: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.08, bodyYaw: 0.58, aim: { rArm: [-0.92, 0.2, -0.3] } },
  { t: 0.32, ease: 'easeOutQuint', bodyOffsetZ: 0.34, bodyPitch: 0.28, bodyYaw: -0.62, aim: { rArm: [0.16, 0.06, 0.98] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0, bodyYaw: 0 },
];

const COMBO2_RIBBON_KICK = buildFrontSnapKickTrack(0.28);
const AERIAL_WALL_OF_PAIN = buildDropkickTrack(0.14, 0.38);

const COMBO3_MIC_BOP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, propSwingPitch: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: 0.26, bodyPitch: -0.22, propSwingPitch: -1.15, aim: { rArm: [-0.28, 0.95, 0.14] } },
  { t: 0.34, ease: 'easeOutQuint', bodyOffsetY: 0.02, bodyPitch: 0.44, bodyOffsetZ: 0.32, propSwingPitch: 1.5, aim: { rArm: [0, -0.4, 0.92] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0, bodyOffsetZ: 0, propSwingPitch: 0 },
];

const SKILL2_ROLLOUT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetY: 0, scale: [1, 1, 1] },
  { t: 0.14, ease: 'easeInBack', bodyPitch: -0.35, bodyOffsetY: 0.06, scale: [1.14, 0.88, 1.08] },
  { t: 0.82, ease: 'linear', bodyPitch: Math.PI * 6.0, bodyOffsetY: 0.16, scale: [0.96, 0.96, 1.08] },
  { t: 1.0, ease: 'easeOutQuad', bodyPitch: Math.PI * 6.0, bodyOffsetY: 0, scale: [1, 1, 1] },
];

const ULTIMATE_PUFF_REST: readonly PoseKeyframe[] = [
  { t: 0.0, scale: [1, 1, 1], bodyOffsetY: 0, bodyPitch: 0 },
  { t: 0.32, ease: 'easeOutBack', scale: [1.65, 1.58, 1.65], bodyOffsetY: 0.28, bodyPitch: -0.1 },
  { t: 0.56, ease: 'easeOutQuint', scale: [1.38, 0.76, 1.38], bodyOffsetY: -0.08, bodyPitch: -0.5 },
  { t: 1.0, ease: 'easeInOutCubic', scale: [1, 1, 1], bodyOffsetY: 0, bodyPitch: 0 },
];

export const jigglypuffMoveset: CharacterMoveset = {
  sourceRef: 'Pokémon Anime (Purin) / Super Smash Bros. Ultimate',
  styleSummary: 'Micro bút lông xanh ngọc, hát ru ngủ, lăn tròn siêu tốc & phồng má sóng âm',
  vfxSignature: 'soundwave',
  idle(ctx, pose) {
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 3.4)) * 0.065;
    pose.bodyRoll = ctx.reducedMotion ? 0 : Math.sin(ctx.t * 2.5) * 0.1;
    pose.aimDirs.lArm = v(0.45, -0.45, 0.77);
    pose.aimDirs.rArm = v(-0.52, -0.35, 0.78);
    pose.blendRate = 12;
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase : ctx.t * 10;
    pose.bodyOffsetY = 0.09 + Math.sin(phase) * 0.06;
    pose.bodyPitch = ctx.isBackstepping ? -0.14 : 0.24;
    pose.bodyRoll = Math.sin(phase * 0.5) * 0.12;
    pose.aimDirs.lArm = v(0.85, 0.2, -0.45);
    pose.aimDirs.rArm = v(-0.85, 0.2, -0.45);
    pose.blendRate = 20;
  },
  crouch(ctx, pose) {
    pose.scaleX = 1.32;
    pose.scaleY = 1.22;
    pose.scaleZ = 1.32;
    pose.bodyOffsetY = -0.04 * ctx.h;
    pose.aimDirs.lArm = v(0.32, -0.15, 0.94);
    pose.aimDirs.rArm = v(-0.32, -0.12, 0.94);
    pose.blendRate = 22;
  },
  dash(ctx, pose) {
    pose.bodyPitch = 0.5;
    pose.bodyOffsetY = 0.08;
    pose.scaleZ = 1.16;
    pose.aimDirs.lArm = v(0.42, -0.25, -0.87);
    pose.aimDirs.rArm = v(-0.42, -0.25, -0.87);
    pose.afterimage = true;
    pose.blendRate = 28;
  },
  jump(ctx, pose) {
    const u = (THREE.MathUtils.clamp(ctx.vy * 2.5, -1, 1) + 1) * 0.5;
    const puff = THREE.MathUtils.lerp(0.96, 1.14, u);
    pose.scaleX = puff;
    pose.scaleZ = puff;
    pose.scaleY = THREE.MathUtils.lerp(1.06, 0.94, u);
    pose.blendRate = 18;
  },
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      sampleKeyframeTrack(AERIAL_WALL_OF_PAIN, ctx.p, pose);
      setSlash(pose, 'thrust', { radius: 1.45, yOffset: 0.78, triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rFoot', 0.36);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_POUND, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.3, yOffset: 0.78, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'rHand', 0.34);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_RIBBON_KICK, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.46, yOffset: 0.8, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.38);
    pose.blendRate = 40;
  },
  combo3(ctx, pose) {
    setProp(pose, 'marker_mic', 'right', { scale: 1.28 });
    sampleKeyframeTrack(COMBO3_MIC_BOP, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.52, yOffset: 0.88, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    setProp(pose, 'marker_mic', 'right', { scale: 1.24 });
    pose.bodyOffsetY = 0.08;
    pose.bodyRoll = Math.sin(ctx.t * 9) * 0.22;
    pose.bodyYaw = Math.sin(ctx.t * 5) * 0.36;
    if (ctx.p > 0.72) {
      // Cute frustrated cheek puff after singing!
      const puff = 1 + Math.sin(((ctx.p - 0.72) / 0.28) * Math.PI) * 0.28;
      pose.scaleX = puff;
      pose.scaleY = puff * 0.96;
      pose.scaleZ = puff;
    }
    pose.aimDirs.rArm = v(-0.22, 0.42, 0.88);
    pose.aimDirs.lArm = v(0.94, 0.2, -0.25);
    setSlash(pose, 'spin', { radius: 1.82, yOffset: 0.86, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 24;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_ROLLOUT, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.78;
    setTrailing(pose, ctx, 'hips', 0.46);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_PUFF_REST, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.28, yOffset: 0.92, triggerAt: 0.32 });
    setExtraSlash(pose, 'claw_x', { radius: 1.9, yOffset: 0.95, triggerAt: 0.32 });
    setTrailing(pose, ctx, 'rHand', 0.54);
    pose.blendRate = 28;
  },
  victory(ctx, pose) {
    pose.bodyOffsetY = ctx.reducedMotion ? 0 : Math.abs(Math.sin(ctx.t * 6)) * 0.18;
    setProp(pose, 'marker_mic', 'right', { scale: 1.18, swingYaw: Math.sin(ctx.t * 8) * 0.45 });
    pose.aimDirs.rArm = v(-0.75, 0.65, 0.1);
    pose.aimDirs.lArm = v(0.75, 0.65, 0.1);
    pose.blendRate = 16;
  },
};
