import * as THREE from 'three';
import {
  applyIdleBase,
  applyStandardJump,
  applyStandardVictory,
  buildBackflipKickTrack,
  buildFrontSnapKickTrack,
  qe,
  sampleKeyframeTrack,
  setOffhandProp,
  setSlash,
  setTrailing,
  v,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_PALM_KICK = buildFrontSnapKickTrack(0.28);

const COMBO2_TAIL: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, rot: { tail1: [0, 0, 0] } },
  { t: 0.14, ease: 'easeInBack', bodyYaw: -0.75, rot: { tail1: [0, -0.9, 0] } },
  { t: 0.36, ease: 'easeOutQuint', bodyYaw: 2.5, rot: { tail1: [0, 1.2, 0] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, rot: { tail1: [0, 0, 0] } },
];

const COMBO3_BACKFLIP_DROP = buildBackflipKickTrack(0.46, 0.34);

const SKILL2_BEYBLADE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyYaw: 0, bodyOffsetY: 0 },
  { t: 0.14, ease: 'easeOutQuad', bodyPitch: 1.12, bodyOffsetY: 0.12 },
  { t: 0.8, ease: 'linear', bodyPitch: 1.12, bodyYaw: Math.PI * 4.0, bodyOffsetY: 0.12 },
  { t: 1.0, ease: 'easeOutQuad', bodyPitch: 0.08, bodyYaw: Math.PI * 4.0, bodyOffsetY: 0 },
];

export const squirtleMoveset: CharacterMoveset = {
  sourceRef: 'Pokémon Anime (Squirtle Squad) / Super Smash Bros. Ultimate',
  styleSummary: 'Trượt mai, đá nước backflip, Rút Mai Xoay Tốc & đeo kính râm bắn Đại Thủy Pháo',
  vfxSignature: 'water',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 5.0, 0.032, 0.22);
    if (ctx.hasTail && !ctx.reducedMotion) {
      pose.rotDeltas.tail1 = qe(0, Math.sin(ctx.t * 6) * 0.34, 0);
    }
  },
  run(ctx, pose) {
    const phase = ctx.locoPhase !== 0 ? ctx.locoPhase * 1.1 : ctx.t * 16;
    const s = Math.sin(phase);
    pose.bodyPitch = ctx.isBackstepping ? -0.1 : 0.34;
    pose.bodyOffsetY = Math.abs(Math.cos(phase)) * 0.06 * ctx.h;
    pose.bodyRoll = s * 0.12;
    pose.aimDirs.lThigh = v(0.18, -0.78, s * 0.65);
    pose.aimDirs.rThigh = v(-0.18, -0.78, -s * 0.65);
    pose.aimDirs.lArm = v(0.45, -0.25, -s * 0.6);
    pose.aimDirs.rArm = v(-0.45, -0.25, s * 0.6);
    if (ctx.hasTail) pose.rotDeltas.tail1 = qe(0, s * 0.55, 0);
    pose.blendRate = 24;
  },
  crouch(ctx, pose) {
    pose.bodyOffsetY = -0.16 * ctx.h;
    pose.scaleY = 0.72;
    pose.scaleX = 1.15;
    pose.scaleZ = 1.18;
    pose.aimDirs.lArm = v(0.32, -0.15, 0.94);
    pose.aimDirs.rArm = v(-0.32, -0.12, 0.94);
    pose.aimDirs.lThigh = v(0.22, -0.42, 0.88);
    pose.aimDirs.rThigh = v(-0.22, -0.42, 0.88);
    pose.blendRate = 26;
  },
  dash(ctx, pose) {
    pose.bodyPitch = 1.18;
    pose.bodyOffsetY = -0.12 * ctx.h;
    pose.aimDirs.lArm = v(0.42, -0.25, -0.87);
    pose.aimDirs.rArm = v(-0.42, -0.25, -0.87);
    pose.aimDirs.lThigh = v(0.2, -0.35, -0.9);
    pose.aimDirs.rThigh = v(-0.2, -0.35, -0.9);
    pose.afterimage = true;
    pose.blendRate = 34;
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      // Helicopter Shell-Spin aerial!
      pose.bodyYaw = ctx.t * 24;
      setSlash(pose, 'spin', { radius: 1.48, yOffset: 0.82, triggerAt: 0.16 });
      setTrailing(pose, ctx, 'hips', 0.4);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_PALM_KICK, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.28, yOffset: 0.82, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'rFoot', 0.32);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_TAIL, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.44, yOffset: 0.8, triggerAt: 0.22 });
    setTrailing(pose, ctx, ctx.hasTail ? 'tail3' : 'rHand', 0.38);
    pose.blendRate = 40;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_BACKFLIP_DROP, ctx.p, pose);
    setSlash(pose, 'uppercut', { radius: 1.56, yOffset: 0.94, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    pose.bodyPitch = 0.22;
    pose.bodyOffsetZ = -0.12 * Math.max(0, ctx.k);
    pose.jawOpen = 0.88;
    pose.aimDirs.lArm = v(0.94, 0.2, -0.25);
    pose.aimDirs.rArm = v(-0.94, 0.2, -0.25);
    pose.rotDeltas.head = qe(-0.18, 0, 0);
    setTrailing(pose, ctx, 'head', 0.36);
    pose.blendRate = 32;
  },
  skill2(ctx, pose) {
    sampleKeyframeTrack(SKILL2_BEYBLADE, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.78;
    setSlash(pose, 'spin', { radius: 1.7, yOffset: 0.8, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'hips', 0.48);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    setOffhandProp(pose, 'squirtle_shades', 'head', { scale: 1.05 });
    const blastW = THREE.MathUtils.smoothstep(ctx.p, 0.18, 0.34);
    pose.bodyPitch = THREE.MathUtils.lerp(0.26, -0.22, blastW);
    pose.bodyOffsetZ = THREE.MathUtils.lerp(0, -0.22, blastW);
    pose.jawOpen = THREE.MathUtils.lerp(0.3, 1.0, blastW);
    pose.aimDirs.lArm = v(0.94, 0.2, -0.25);
    pose.aimDirs.rArm = v(-0.94, 0.2, -0.25);
    setSlash(pose, 'thrust', { radius: 2.1, yOffset: 0.95, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'head', 0.5);
    pose.blendRate = 30;
  },
  victory(ctx, pose) {
    setOffhandProp(pose, 'squirtle_shades', 'head', { scale: 1.05 });
    applyStandardVictory(ctx, pose);
  },
};
