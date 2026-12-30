import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildHorizSlashTrack,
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

const COMBO1_FENCING_THRUST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyYaw: 0.35, propSwingPitch: 0 },
  { t: 0.14, ease: 'easeInBack', bodyOffsetZ: -0.08, bodyYaw: 0.72, propSwingPitch: 0.12, aim: { rArm: [-0.46, -0.1, -0.88], lArm: [0.58, 0.2, -0.78] } },
  { t: 0.3, ease: 'easeOutQuint', bodyOffsetZ: 0.38, bodyPitch: 0.24, bodyYaw: -0.48, propSwingPitch: 0.92, scale: [0.94, 0.96, 1.16], aim: { rArm: [0, 0.08, 0.99], lArm: [0.68, 0.22, -0.7] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.36, propSwingPitch: 0, scale: [1, 1, 1] },
];

const COMBO2_GEOMETRIC_CLEAVE = buildHorizSlashTrack(1, 0.34);

const COMBO3_PRECISION_IAI: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0, bodyOffsetY: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetY: -0.08, propSwingPitch: -0.68 },
  { t: 0.4, ease: 'easeOutQuint', bodyYaw: Math.PI * 1.45, bodyOffsetZ: 0.36, bodyOffsetY: 0.2, propSwingPitch: 0.65, aim: { rArm: [0, 0.08, 0.99], rThigh: [-0.36, 0.42, 0.83] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: Math.PI * 2.0, bodyOffsetZ: 0, bodyOffsetY: 0, propSwingPitch: 0 },
];

const SKILL1_DIAGONAL_CUT: readonly PoseKeyframe[] = [
  { t: 0.0, bodyPitch: 0.1, bodyOffsetZ: 0, propSwingPitch: -0.25 },
  { t: 0.14, ease: 'easeInBack', bodyPitch: 0.38, bodyOffsetY: -0.1, bodyOffsetZ: -0.12, propSwingPitch: -0.7 },
  { t: 0.32, ease: 'easeOutQuint', bodyPitch: 0.58, bodyOffsetZ: 0.5, propSwingPitch: 0.68, scale: [0.92, 0.94, 1.22], aim: { rArm: [0, 0.08, 0.99], lArm: [0.46, -0.22, -0.86] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyPitch: 0.08, bodyOffsetZ: 0, bodyOffsetY: 0, propSwingPitch: 0, scale: [1, 1, 1] },
];

const SKILL2_ORBIT_ORB: readonly PoseKeyframe[] = [
  { t: 0.0, bodyYaw: 0.2 },
  { t: 0.18, ease: 'easeInBack', bodyYaw: -0.45, aim: { lArm: [0.22, 0.24, 0.94], rArm: [-0.26, 0.9, 0.32] } },
  { t: 0.36, ease: 'easeOutQuint', bodyYaw: 0.38, bodyOffsetZ: -0.1, aim: { lArm: [0, 0.1, 0.99], rArm: [-0.28, 0.95, 0.14] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyYaw: 0.34, bodyOffsetZ: 0 },
];

const ULTIMATE_THEOREM_BEAM: readonly PoseKeyframe[] = [
  { t: 0.0, propScale: 1.18 },
  { t: 0.22, ease: 'easeInBack', bodyOffsetY: 0.14, bodyPitch: -0.1, propScale: 1.56, aim: { rArm: [-0.24, 0.95, 0.18], lArm: [0.22, 0.16, 0.96] } },
  { t: 0.38, ease: 'easeOutQuint', bodyOffsetZ: -0.2, bodyPitch: -0.18, propScale: 1.66, jawOpen: 0.88, aim: { rArm: [0, 0.08, 0.99], lArm: [0.18, 0.06, 0.98] } },
  { t: 0.8, ease: 'easeOutQuad', bodyOffsetZ: -0.08, jawOpen: 0.2 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0.08, propScale: 1.16, jawOpen: 0 },
];

export const dekisugiMoveset: CharacterMoveset = {
  sourceRef: 'Doraemon Anime (Hidetoshi Dekisugi)',
  styleSummary: 'Kiếm liễu thước xanh ngọc Olympic, chém chéo hình học & Định Lý Ánh Sáng',
  vfxSignature: 'focus_ink',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.0, 0.02, 0.42);
    setProp(pose, 'ruler_blade', 'right', { scale: 1.08 });
    setHands(pose, 'open', 'grip');
  },
  run(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.06, swingPitch: -0.4 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.22, freq: 14.8, stride: 0.84, bounce: 0.075 });
  },
  crouch(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.12, swingPitch: -0.95, swingYaw: 0.5 });
    applyGuardCrouch(ctx, pose, 0.12);
    pose.aimDirs.rArm = v(-0.18, 0.25, 0.95);
  },
  dash: applyStandardDash,
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.16 });
    sampleKeyframeTrack(COMBO1_FENCING_THRUST, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.46, yOffset: 1.08, triggerAt: 0.2 });
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 44;
  },
  combo2(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.2 });
    sampleKeyframeTrack(COMBO2_GEOMETRIC_CLEAVE, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.52, yOffset: 1.1, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 44;
  },
  combo3(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.32 });
    sampleKeyframeTrack(COMBO3_PRECISION_IAI, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 1.72, yOffset: 1.08, triggerAt: 0.24 });
    setExtraSlash(pose, 'diag_up', { radius: 1.55, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.46);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.3 });
    sampleKeyframeTrack(SKILL1_DIAGONAL_CUT, ctx.p, pose);
    pose.afterimage = ctx.p > 0.14 && ctx.p < 0.56;
    setSlash(pose, 'diag_up', { radius: 1.7, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.48);
    pose.blendRate = 42;
  },
  skill2(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'book', 'left', { scale: 1.16 });
    setHands(pose, 'grip', 'grip');
    sampleKeyframeTrack(SKILL2_ORBIT_ORB, ctx.p, pose);
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 34;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.46 });
    setOffhandProp(pose, 'book', 'left', { scale: 1.24 });
    sampleKeyframeTrack(ULTIMATE_THEOREM_BEAM, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 2.15, yOffset: 1.12, triggerAt: 0.28 });
    setExtraSlash(pose, 'claw_x', { radius: 1.85, yOffset: 1.12, triggerAt: 0.28 });
    setTrailing(pose, ctx, 'prop_tip', 0.56);
    pose.blendRate = 34;
  },
  victory(ctx, pose) {
    setProp(pose, 'ruler_blade', 'right', { scale: 1.16 });
    setHands(pose, 'open', 'grip');
    applyStandardVictory(ctx, pose);
  },
};
