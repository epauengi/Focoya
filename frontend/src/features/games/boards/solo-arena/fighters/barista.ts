import {
  applyGuardCrouch,
  applyIdleBase,
  applyRunCycle,
  applyStandardDash,
  applyStandardJump,
  applyStandardVictory,
  buildCapoeiraCartwheelKickTrack,
  buildHorizSlashTrack,
  sampleKeyframeTrack,
  setExtraSlash,
  setOffhandProp,
  setProp,
  setSlash,
  setTrailing,
} from './keyframeEngine';
import type { CharacterMoveset, PoseKeyframe } from './types';

const COMBO1_PITCHER_SWIPE = buildHorizSlashTrack(1, 0.28);
const COMBO2_REVERSE_SWIPE = buildHorizSlashTrack(-1, 0.32);
const COMBO3_CAPOEIRA_KICK = buildCapoeiraCartwheelKickTrack(0.38, 0.38);

const SKILL1_STEAM_BLAST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetZ: 0, bodyYaw: 0.24, propSwingPitch: 0 },
  { t: 0.16, ease: 'easeInBack', bodyOffsetZ: -0.08, bodyYaw: 0.62, propSwingPitch: -0.35, aim: { rArm: [-0.42, -0.18, -0.88] } },
  { t: 0.34, ease: 'easeOutQuint', bodyOffsetZ: 0.3, bodyPitch: 0.22, bodyYaw: -0.45, propSwingPitch: 0.68, aim: { rArm: [0, 0.12, 0.99], lArm: [0.46, -0.22, -0.86] } },
  { t: 0.68, ease: 'easeOutQuad', bodyOffsetZ: 0.14, propSwingPitch: 0.35 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetZ: 0, bodyPitch: 0.08, bodyYaw: 0.22, propSwingPitch: 0 },
];

const SKILL2_LATTE_TOAST: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0.12 },
  { t: 0.22, ease: 'easeOutBack', bodyOffsetY: 0.22, bodyYaw: -0.22, scale: [0.98, 1.08, 0.98], aim: { rArm: [-0.24, 0.96, 0.14], lArm: [0.68, 0.68, 0.26] } },
  { t: 0.62, ease: 'easeInOutCubic', bodyOffsetY: 0.28, bodyYaw: 0.22, jawOpen: 0.45, aim: { rArm: [-0.18, 0.98, 0.1], lArm: [0.78, 0.6, 0.18] } },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyYaw: 0.22, jawOpen: 0, scale: [1, 1, 1] },
];

const ULTIMATE_ESPRESSO_CYCLONE: readonly PoseKeyframe[] = [
  { t: 0.0, bodyOffsetY: 0, bodyYaw: 0 },
  { t: 0.18, ease: 'easeInBack', bodyOffsetY: -0.1, scale: [1.14, 0.86, 1.12] },
  { t: 0.56, ease: 'linear', bodyOffsetY: 0.36, bodyYaw: Math.PI * 2.5, jawOpen: 0.88, aim: { rArm: [-0.94, 0.18, -0.24], lArm: [0.94, 0.18, -0.24] } },
  { t: 0.86, ease: 'easeOutQuad', bodyOffsetY: 0.14, bodyYaw: Math.PI * 4.0, jawOpen: 0.25 },
  { t: 1.0, ease: 'easeInOutCubic', bodyOffsetY: 0, bodyYaw: Math.PI * 4.0, jawOpen: 0, scale: [1, 1, 1] },
];

export const baristaMoveset: CharacterMoveset = {
  sourceRef: 'Focoya Espresso Master Lore',
  styleSummary: 'Song khí Bình pha + Portafilter, đá nhào lộn Capoeira, rót Latte & bão Espresso',
  vfxSignature: 'espresso_steam',
  idle(ctx, pose) {
    applyIdleBase(ctx, pose, 4.8, 0.03, 0.24);
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.04 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 1.0 });
  },
  run(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.02 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 0.98 });
    applyRunCycle(ctx, pose, { useNative: false, lean: 0.2, freq: 14.6, stride: 0.82, bounce: 0.08 });
  },
  crouch: applyGuardCrouch,
  dash(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.04 });
    applyStandardDash(ctx, pose);
  },
  jump: applyStandardJump,
  combo1(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.14 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 1.08 });
    sampleKeyframeTrack(COMBO1_PITCHER_SWIPE, ctx.p, pose);
    setSlash(pose, 'horiz', { radius: 1.36, yOffset: 1.05, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.36);
    pose.blendRate = 40;
  },
  combo2(ctx, pose) {
    setProp(pose, 'portafilter', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'espresso_pitcher', 'left', { scale: 1.12 });
    sampleKeyframeTrack(COMBO2_REVERSE_SWIPE, ctx.p, pose);
    setSlash(pose, 'diag_down', { radius: 1.42, yOffset: 1.08, triggerAt: 0.22 });
    setTrailing(pose, ctx, 'prop_tip', 0.38);
    pose.blendRate = 40;
  },
  combo3(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.18 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 1.16 });
    sampleKeyframeTrack(COMBO3_CAPOEIRA_KICK, ctx.p, pose);
    setSlash(pose, 'diag_up', { radius: 1.56, yOffset: 1.1, triggerAt: 0.24 });
    setExtraSlash(pose, 'spin', { radius: 1.48, yOffset: 0.95, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'rFoot', 0.42);
    pose.blendRate = 42;
  },
  skill1(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.32 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 1.18 });
    sampleKeyframeTrack(SKILL1_STEAM_BLAST, ctx.p, pose);
    setSlash(pose, 'thrust', { radius: 1.48, yOffset: 1.1, triggerAt: 0.24 });
    setTrailing(pose, ctx, 'prop_tip', 0.4);
    pose.blendRate = 36;
  },
  skill2(ctx, pose) {
    setProp(pose, 'latte_cup', 'left', { scale: 1.38 });
    setOffhandProp(pose, 'espresso_pitcher', 'right', { scale: 1.2 });
    sampleKeyframeTrack(SKILL2_LATTE_TOAST, ctx.p, pose);
    pose.blendRate = 22;
  },
  ultimate(ctx, pose) {
    setProp(pose, 'espresso_pitcher', 'right', { scale: 1.54 });
    setOffhandProp(pose, 'portafilter', 'left', { scale: 1.4 });
    sampleKeyframeTrack(ULTIMATE_ESPRESSO_CYCLONE, ctx.p, pose);
    setSlash(pose, 'spin', { radius: 2.08, yOffset: 1.0, triggerAt: 0.25 });
    setExtraSlash(pose, 'horiz', { radius: 1.9, yOffset: 1.12, triggerAt: 0.3 });
    pose.afterimage = ctx.p > 0.2 && ctx.p < 0.72;
    setTrailing(pose, ctx, 'prop_tip', 0.54);
    pose.blendRate = 36;
  },
  victory(ctx, pose) {
    setProp(pose, 'latte_cup', 'left', { scale: 1.25 });
    setOffhandProp(pose, 'espresso_pitcher', 'right', { scale: 1.12 });
    applyStandardVictory(ctx, pose);
  },
};
