import * as THREE from 'three';
import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildFrontSnapKickTrack,
  buildHookPunchTrack,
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

const COMBO1_HEAVY_HOOK = buildHookPunchTrack(1, 0.3);
const COMBO2_SPARTAN_KICK = buildFrontSnapKickTrack(0.36);

const COMBO3_HAYMAKER: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetZ: 0 },
  { t: 0.16, ease: 'easeInBack', bodyPitch: -0.22, bodyOffsetZ: -0.1, scale: [1.14, 1.06, 0.96], aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.28, 0.95, 0.14] } },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.4, bodyOffsetZ: 0.44, jawOpen: 0.88, scale: [1.18, 0.82, 1.14], aim: { rArm: [0, -0.44, 0.9], lArm: [0, -0.44, 0.9] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, jawOpen: 0, scale: [1, 1, 1] },
];

const SKILL1_RUGBY_RUSH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.34, bodyOffsetY: -0.1, bodyOffsetZ: -0.12, scale: [1.16, 0.82, 1.12] },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.66, bodyOffsetZ: 0.48, jawOpen: 0.82, scale: [1.1, 0.9, 1.22], aim: { rArm: [-0.32, -0.12, 0.94], lArm: [0.42, -0.25, -0.87] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, bodyOffsetY: 0, jawOpen: 0, scale: [1, 1, 1] },
];

const SKILL2_KARAOKE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08 },
  { t: 0.18, ease: 'easeInBack', bodyPitch: 0.2, bodyOffsetY: -0.08, aim: { rArm: [-0.18, 0.42, 0.88] } },
  { t: 0.38, ease: 'easeOutQuint', bodyPitch: -0.44, jawOpen: 1.0, rot: { head: [-0.38, 0, 0] }, aim: { rArm: [-0.16, 0.48, 0.86], lArm: [0.94, 0.2, -0.25] } },
  { t: 0.76, ease: 'easeOutQuad', bodyPitch: -0.2, jawOpen: 0.6 },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, jawOpen: 0 },
];

export const gianMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime (Takeshi Goda / Chaien)',
  styleSummary: 'Móc tay thép, gậy bóng chày Home-Run, loa megaphone & Siêu Liveshow Chaien',
  vfxSignature: 'soundwave',
  heavyFootsteps: true,
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 3.6, 0.022, 0.24);
    pose.aimDirs.lArm = v(0.68, -0.35, 0.64);
    pose.aimDirs.rArm = v(-0.68, -0.35, 0.64);
    setHands(pose, 'fist', 'fist');
  },
  run(ctx, pose) {
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.28, freq: 11.4, bounce: 0.065, stride: 0.78, armPump: 0.92 });
    setHands(pose, 'fist', 'fist');
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.14);
    setHands(pose, 'fist', 'fist');
  },
  dash: applyStandardDash,
  jump: applyStandardJump,
  combo1(ctx, pose) {
    sampleKeyframeTrack(COMBO1_HEAVY_HOOK, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'horiz', { radius: 1.48, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.4);
    pose.blendRate = 38;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_SPARTAN_KICK, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'thrust', { radius: 1.56, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.44);
    pose.blendRate = 38;
  },
  combo3(ctx, pose) {
    setProp(pose, 'baseball_bat', 'right', { scale: 1.24 });
    sampleKeyframeTrack(COMBO3_HAYMAKER, ctx.p, pose);
    setHands(pose, 'fist', 'grip');
    setSlash(pose, 'horiz', { radius: 1.84, yOffset: 1.1, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.68, yOffset: 0.72, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 40;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_RUGBY_RUSH, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.56;
    setSlash(pose, 'thrust', { radius: 1.66, yOffset: 1.05, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rShoulder', 0.46);
    pose.blendRate = 38;
  },
  skill2(ctx, pose) {
    setProp(pose, 'microphone', 'right', { tint: '#fb923c', scale: 1.38 });
    sampleKeyframeTrack(SKILL2_KARAOKE, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.94, yOffset: 1.15, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'prop_tip', 0.44);
    pose.blendRate = 32;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'microphone', 'right', { tint: '#a855f7', scale: 1.48 });
    setOffhandProp(pose, 'megaphone', 'left', { tint: '#fb923c', scale: 1.38 });
    const beltW = THREE.MathUtils.smoothstep(ctx.p, 0.16, 0.34);
    pose.bodyPitch = THREE.MathUtils.lerp(0.24, -0.42, beltW);
    pose.bodyOffsetY = THREE.MathUtils.lerp(-0.1 * ctx.h, 0.18, beltW);
    pose.jawOpen = THREE.MathUtils.lerp(0.2, 1.0, beltW);
    pose.aimDirs.rArm = v(-0.16, 0.45, 0.88);
    pose.aimDirs.lArm = v(0.24, 0.48, 0.84);
    setSlash(pose, 'spin', { radius: 2.34, yOffset: 1.1, triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 2.0, yOffset: 1.15, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 28;
  },
  victory(ctx, pose) {
    setProp(pose, 'microphone', 'right', { tint: '#fb923c', scale: 1.28 });
    setHands(pose, 'point', 'grip');
    applyStandardVictory(ctx, pose);
  },
};
