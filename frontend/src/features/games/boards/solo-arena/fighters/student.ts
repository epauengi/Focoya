import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildCorkscrewCrossTrack,
  buildDropkickTrack,
  buildSnapJabTrack,
  buildTornadoKickTrack,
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

const COMBO1_JAB = buildSnapJabTrack(0.3);
const COMBO2_CROSS = buildCorkscrewCrossTrack(0.36);
const COMBO3_TORNADO = buildTornadoKickTrack(0.42, 0.4);
const AERIAL_SIDE_KICK = buildDropkickTrack(0.18, 0.36);

const SKILL1_DEADLINE_RUSH: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.08, bodyOffsetZ: 0 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.34, bodyOffsetY: -0.09, bodyOffsetZ: -0.1, scale: [1.1, 0.88, 1.06] },
  { t: 0.32, ease: 'easeOutQuint', bodyPitch: 0.68, bodyOffsetY: 0.12, bodyOffsetZ: 0.48, scale: [0.9, 0.92, 1.24], rot: { rShoulder: [0, 0.4, 0] }, aim: { rArm: [0, 0.1, 0.99], lArm: [0.46, -0.24, -0.85], rThigh: [-0.12, -0.68, -0.72] } },
  { t: 0.72, ease: 'easeOutQuad', bodyPitch: 0.32, bodyOffsetZ: 0.22, scale: [1, 1, 1] },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, bodyOffsetY: 0 },
];

const SKILL2_PEN_THROW: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0.2, propSwingPitch: 0 },
  { t: 0.18, ease: 'easeInBack', bodyYaw: -0.84, propSwingPitch: -0.65, rot: { hips: [0, -0.32, 0] }, aim: { rArm: [-0.55, 0.26, -0.79], lArm: [0.3, 0.1, 0.95] } },
  { t: 0.34, ease: 'easeOutQuint', bodyYaw: 0.72, bodyOffsetZ: 0.26, propSwingPitch: 0.72, rot: { hips: [0, 0.34, 0] }, aim: { rArm: [0, 0.14, 0.99], lArm: [0.48, -0.22, -0.85] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0.22, bodyOffsetZ: 0, propSwingPitch: 0 },
];

const ULTIMATE_POMODORO_BURST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyPitch: 0.08 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: -0.14, bodyPitch: 0.38, scale: [1.18, 0.82, 1.16], aim: { lArm: [0.32, -0.12, 0.94], rArm: [-0.32, -0.12, 0.94] } },
  { t: 0.4, ease: 'easeOutQuint', bodyOffsetY: 0.34, bodyPitch: -0.3, jawOpen: 0.94, scale: [1.06, 1.12, 1.06], aim: { lArm: [0.94, 0.24, -0.22], rArm: [-0.94, 0.24, -0.22] } },
  { t: 0.78, ease: 'easeOutQuad', bodyOffsetY: 0.16, bodyPitch: -0.14, jawOpen: 0.25 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyPitch: 0.08, jawOpen: 0, scale: [1, 1, 1] },
];

export const studentMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Shonen Brawler Lore',
  styleSummary: 'Boxing jab-cross chuẩn lực, đá Taekwondo 360°, ném bút máy & hào quang Pomodoro',
  vfxSignature: 'focus_ink',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 5.2, 0.036, 0.28);
    setHands(pose, 'fist', 'fist');
  },
  run(ctx, pose) {
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.26, freq: 15.5, stride: 0.86, armPump: 0.94, bounce: 0.085 });
    setHands(pose, 'fist', 'fist');
  },
  crouch(ctx, pose) {
    applyGuardCrouch(ctx, pose, 0.14);
    setHands(pose, 'fist', 'fist');
  },
  dash(ctx, pose) {
    applyStandardDash(ctx, pose);
    pose.bodyPitch = 0.56;
    pose.aimDirs.lThigh = v(0.14, -0.38, 0.91);
    setHands(pose, 'open', 'open');
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    if (ctx.isAirborne) {
      sampleKeyframeTrack(AERIAL_SIDE_KICK, ctx.p, pose);
      setSlash(pose, 'thrust', { radius: 1.45, yOffset: 0.95, triggerAt: 0.2 });
      setTrailing(pose, ctx, 'rFoot', 0.36);
      pose.blendRate = 40;
      return;
    }
    sampleKeyframeTrack(COMBO1_JAB, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'thrust', { radius: 1.28, yOffset: 1.1, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'lHand', 0.32);
    pose.blendRate = 44;
  },
  combo2(ctx, pose) {
    sampleKeyframeTrack(COMBO2_CROSS, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    setSlash(pose, 'horiz', { radius: 1.4, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.36);
    pose.blendRate = 44;
  },
  combo3(ctx, pose) {
    sampleKeyframeTrack(COMBO3_TORNADO, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    pose.afterimage = ctx.p > 0.16 && ctx.p < 0.58;
    setSlash(pose, 'diag_up', { radius: 1.66, yOffset: 1.18, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.5, yOffset: 1.05, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rFoot', 0.44);
    pose.blendRate = 44;
  },
  skill1(ctx, pose) {
    sampleKeyframeTrack(SKILL1_DEADLINE_RUSH, ctx.p, pose);
    setHands(pose, 'fist', 'fist');
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.56;
    setSlash(pose, 'thrust', { radius: 1.56, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'rHand', 0.42);
    pose.blendRate = 40;
  },
  skill2(ctx, pose) {
    setProp(pose, 'fountain_pen', 'right', { scale: 1.24 });
    sampleKeyframeTrack(SKILL2_PEN_THROW, ctx.p, pose);
    setHands(pose, 'open', 'grip');
    setSlash(pose, 'diag_down', { radius: 1.4, yOffset: 1.12, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 40;
  },
  ultimate(ctx, pose) {
    setOffhandProp(pose, 'pomodoro_halo', 'back', { tint: '#60a5fa', scale: 1.28 });
    sampleKeyframeTrack(ULTIMATE_POMODORO_BURST, ctx.p, pose);
    setHands(pose, 'open', 'open');
    setSlash(pose, 'spin', { radius: 2.2, yOffset: 1.02, triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 1.85, yOffset: 1.12, secondary: '#fde047', triggerAt: 0.28 });
    setTrailing(pose, ctx, 'rHand', 0.54);
    pose.blendRate = 34;
  },
  victory(ctx, pose) {
    setOffhandProp(pose, 'pomodoro_halo', 'back', { tint: '#facc15', scale: 1.05 });
    setHands(pose, 'open', 'fist');
    applyStandardVictory(ctx, pose);
  },
};
