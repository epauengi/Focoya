import {
  applyGatlingFlurryPose,
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildDropkickTrack,
  buildLowSweepKickTrack,
  qe,
  sampleKeyframeTrack,
  setProp,
  setSlash,
  setTrailing,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO2_LOW_SWEEP = buildLowSweepKickTrack(0.3);
const AERIAL_CAP_DROP = buildDropkickTrack(0.18, 0.36);

const COMBO3_CAP_BUTT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyOffsetY: 0, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: -0.26, bodyOffsetY: -0.06, scale: [1.14, 0.86, 1.08] },
  { t: 0.34, ease: 'easeOutQuint', bodyPitch: 0.98, bodyOffsetY: 0.28, bodyOffsetZ: 0.4, scale: [0.95, 0.95, 1.22] },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetY: 0, bodyOffsetZ: 0, scale: [1, 1, 1] },
];

const SKILL1_SPORE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, scale: [1, 1, 1] },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: -0.14, bodyPitch: 0.28, scale: [1.2, 0.8, 1.18] },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetY: 0.24, bodyPitch: -0.16, scale: [0.96, 1.12, 0.98], aim: { lArm: [0.94, 0.2, -0.25], rArm: [-0.94, 0.2, -0.25] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, scale: [1, 1, 1] },
];

const SKILL2_ONEUP: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0 },
  { t: 0.36, ease: 'easeOutQuad', bodyYaw: Math.PI, bodyOffsetY: 0.28, aim: { rArm: [-0.28, 0.95, 0.14], lArm: [0.75, 0.65, 0.1] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetY: 0 },
];

const ULTIMATE_SPORE_RAIN: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0, bodyOffsetY: 0 },
  { t: 0.42, ease: 'easeOutQuint', bodyPitch: -Math.PI, bodyOffsetY: 0.52, aim: { lArm: [0.75, 0.65, 0.1], rArm: [-0.75, 0.65, 0.1] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: -Math.PI * 2.0, bodyOffsetY: 0 },
];

export const toadMoveset: CharacterMoveset = {
  sourceRef: 'Super Mario / Smash Bros. Ultimate',
  styleSummary: 'Chạy nghiêng người turbo, liên hoàn Gatling, quét chân thấp & giơ Nấm 1-Up',
  vfxSignature: 'spore',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 5.8, 0.045, 0.16);
  },
  run(ctx, pose) {
    applyRunCycle(ctx, pose, { useNative: false, freq: 17.5, lean: 0.36, bounce: 0.09, stride: 0.82, armPump: 0.88, roll: 0.1 });
  },
  crouch: applyGuardCrouch,
  dash: applyStandardDash,
  jump: applyStandardJump,
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      sampleKeyframeTrack(AERIAL_CAP_DROP, ctx.p, pose);
      setSlash(pose, 'thrust', { radius: 1.38, yOffset: 0.9, triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rFoot', 0.34);
      pose.blendRate = 40;
      return;
    }
    applyGatlingFlurryPose(ctx, pose, 48, 0.26);
    setSlash(pose, 'thrust', { radius: 1.24, yOffset: 0.96, triggerAt: 0.18 });
    setTrailing(pose, ctx, 'lHand', 0.3);
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_LOW_SWEEP, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.38, yOffset: 0.45, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rFoot', 0.34);
    pose.blendRate = 42;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_CAP_BUTT, ctx.p, pose);
    setSlash(pose, 'vert', { radius: 1.52, yOffset: 1.0, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'head', 0.44);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_SPORE, ctx.p, pose);
    if (ctx.p > 0.25) pose.rotDeltas.head = qe(0, Math.sin(ctx.t * 38) * 0.32, 0);
    setSlash(pose, 'spin', { radius: 1.76, yOffset: 0.92, triggerAt: 0.26 });
    setTrailing(pose, ctx, 'head', 0.42);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    setProp(pose, 'one_up_shroom', 'right', { scale: 1.34 });
    sampleKeyframeTrack(SKILL2_ONEUP, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.32);
    pose.blendRate = 26;
  },
  ultimate(ctx, pose) {
    sampleKeyframeTrack(ULTIMATE_SPORE_RAIN, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.05, yOffset: 1.05, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'head', 0.5);
    pose.blendRate = 34;
  },
  victory: applyStandardVictory,
};
