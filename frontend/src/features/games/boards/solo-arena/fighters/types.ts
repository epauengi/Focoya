import type * as THREE from 'three';
import type { CombatPropKind, PropMountTarget } from '../soloArenaProps';

export type CombatBoneSlot =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'head'
  | 'lEar'
  | 'rEar'
  | 'lShoulder'
  | 'lArm'
  | 'lForeArm'
  | 'lHand'
  | 'rShoulder'
  | 'rArm'
  | 'rForeArm'
  | 'rHand'
  | 'lThigh'
  | 'lShin'
  | 'lFoot'
  | 'rThigh'
  | 'rShin'
  | 'rFoot'
  | 'tail1'
  | 'tail2'
  | 'tail3';

export type HandPoseMode = 'relaxed' | 'fist' | 'open' | 'grip' | 'point' | 'claw';

export type SignatureVfxFlavor =
  | 'lightning'
  | 'soundwave'
  | 'psychic'
  | 'stars'
  | 'water'
  | 'shadow'
  | 'spore'
  | 'petals'
  | 'fire_coin'
  | 'tech_air'
  | 'arcane'
  | 'nature'
  | 'frost'
  | 'energy'
  | 'solar_plasma'
  | 'espresso_steam'
  | 'moon_blade'
  | 'azure_blossom'
  | 'seismic_earth'
  | 'focus_ink'
  | 'study_pages';

export type SlashArcStyle =
  | 'horiz'
  | 'vert'
  | 'diag_down'
  | 'diag_up'
  | 'uppercut'
  | 'spin'
  | 'thrust'
  | 'claw_x';

export type SlashArcCue = {
  style: SlashArcStyle;
  color?: string;
  secondary?: string;
  radius?: number;
  yOffset?: number;
  triggerAt?: number;
};

export type HitReactTier = 'light' | 'heavy' | 'launch' | 'crit';

export type EasingName =
  | 'linear'
  | 'easeOutQuad'
  | 'easeInQuad'
  | 'easeInOutCubic'
  | 'easeOutQuint'
  | 'easeInBack'
  | 'easeOutBack';

export type PoseKeyframe = {
  t: number; // normalized [0..1]
  ease?: EasingName;
  bodyOffsetY?: number; // multiplier of boundsHeight when relative, or meters in fighter defs
  bodyOffsetZ?: number;
  bodyPitch?: number;
  bodyYaw?: number;
  bodyRoll?: number;
  scale?: [number, number, number];
  aim?: Partial<Record<CombatBoneSlot, [number, number, number]>>;
  rot?: Partial<Record<CombatBoneSlot, [number, number, number]>>;
  propSwingPitch?: number;
  propSwingYaw?: number;
  propScale?: number;
  offhandPropSwingPitch?: number;
  offhandPropSwingYaw?: number;
  offhandPropScale?: number;
  kirbyWandAngle?: number;
  kirbyWandTilt?: number;
  kirbyStarScale?: number;
  jawOpen?: number;
};

export type PoseTarget = {
  bodyOffsetY: number;
  bodyOffsetZ: number;
  bodyPitch: number;
  bodyRoll: number;
  bodyYaw: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  blendRate: number;
  rotDeltas: Partial<Record<CombatBoneSlot, THREE.Quaternion>>;
  aimDirs: Partial<Record<CombatBoneSlot, THREE.Vector3>>;
  kirbyWandAngle: number;
  kirbyWandTilt: number;
  kirbyStarScale: number;
  strikeSlot: CombatBoneSlot | 'kirby_star' | 'prop_tip' | null;
  trailActive: boolean;
  trailWidth: number;
  propKind: CombatPropKind | null;
  propHand: 'right' | 'left';
  propTint?: string;
  propScale: number;
  propSwingPitch: number;
  propSwingYaw: number;
  offhandPropKind?: CombatPropKind | null;
  offhandPropHand?: PropMountTarget;
  offhandPropTint?: string;
  offhandPropScale?: number;
  offhandPropSwingPitch?: number;
  offhandPropSwingYaw?: number;
  lHandPose?: HandPoseMode;
  rHandPose?: HandPoseMode;
  allowNativeRunClip: boolean;
  slashCue?: SlashArcCue | null;
  extraSlashCue?: SlashArcCue | null;
  afterimage?: boolean;
  jawOpen?: number;
  snapWindow?: [number, number];
};

export type PoseBuilderContext = {
  p: number;
  k: number;
  t: number;
  h: number;
  active: boolean;
  isRigged: boolean;
  reducedMotion: boolean;
  hasTail: boolean;
  hasEars: boolean;
  hasHand: (slot: CombatBoneSlot) => boolean;
  isAirborne: boolean;
  vy: number;
  vx: number;
  moveSpeedRatio: number;
  isBackstepping: boolean;
  locoPhase: number;
  blockRecoil: number;
  isIntro: boolean;
  hasReliableRunClip: boolean;
};

export type CharacterMoveset = {
  sourceRef: string;
  styleSummary: string;
  vfxSignature: SignatureVfxFlavor;
  useNativeRunClip?: boolean;
  heavyFootsteps?: boolean;
  idle: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  run: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  crouch: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  dash: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  jump: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  combo1: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  combo2: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  combo3: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  skill1: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  skill2: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  ultimate: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  victory: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
  intro?: (ctx: PoseBuilderContext, pose: PoseTarget) => void;
};
