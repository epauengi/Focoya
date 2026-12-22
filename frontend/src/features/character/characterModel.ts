export type CharacterPose = "IDLE" | "STUDYING" | "BREAK";

export type CharacterMode = "CUSTOM" | "PRESET";

export type CharacterGender = "MALE" | "FEMALE";

export type CharacterBaseStyle = "POLYFORK" | "QUATERNIUS";

export const BASE_STYLE_LABELS: Record<CharacterBaseStyle, string> = {
  POLYFORK: "Chibi mịn",
  QUATERNIUS: "Low-Poly",
};

export type CharacterItemCategory =
  | "SKIN"
  | "HEADGEAR"
  | "OUTFIT"
  | "ACCESSORY"
  | "BODY_TONE"
  | "AURA"
  | "AVATAR_FRAME";

export type ItemRarity = "COMMON" | "RARE" | "LEGENDARY";

export type CharacterAppearance = {
  mode: CharacterMode;
  activePresetCode: string | null;
  baseGender: CharacterGender;
  baseStyle: CharacterBaseStyle;
  bodyToneCode: string;
  headgearCode: string;
  outfitCode: string;
  accessoryCode: string;
  auraCode: string;
  frameCode?: string;
};

export type CharacterLoadout = CharacterAppearance & {
  frameCode: string;
  stageSceneKey: string;
  avatarKey: string;
};

export type CharacterItem = {
  code: string;
  shortCode: string;
  name: string;
  description: string | null;
  category: CharacterItemCategory;
  rarity: ItemRarity;
  priceCoins: number;
  isDefault: boolean;
  isFeatured: boolean;
  owned: boolean;
  bundleConfig: string | null;
  sortOrder: number;
};

export type CharacterPreset = {
  id: string;
  name: string;
  baseGender: CharacterGender;
  baseStyle: CharacterBaseStyle;
  bodyToneCode: string;
  headgearCode: string;
  outfitCode: string;
  accessoryCode: string;
  auraCode: string;
  frameCode: string;
  avatarKey: string;
  updatedAt: string | null;
};

export type CharacterQuestCategory = "DAILY" | "WEEKLY" | "MILESTONE";

export type CharacterQuest = {
  code: string;
  category: CharacterQuestCategory;
  title: string;
  description: string;
  periodKey: string;
  current: number;
  target: number;
  rewardCoins: number;
  completed: boolean;
  claimed: boolean;
};

export type CharacterHubData = {
  focusCoins: number;
  mysteryBoxPrice: number;
  maxPresets: number;
  loadout: CharacterLoadout;
  catalog: CharacterItem[];
  presets: CharacterPreset[];
  quests: CharacterQuest[];
};

export type UnlockItemResult = {
  item: CharacterItem;
  unlockedCodes: string[];
  focusCoins: number;
};

export type MysteryBoxResult = {
  item: CharacterItem;
  unlockedCodes: string[];
  focusCoins: number;
};

export type ClaimQuestResult = {
  questCode: string;
  coinsAwarded: number;
  focusCoins: number;
};

export type PresetCharacterSpec = {
  code: string;
  shortCode: string;
  name: string;
  modelUrl: string;
  accentColor: string;
  fallbackMain: string;
  fallbackSub: string;
  targetHeight: number;
  yawOffset: number;
  headFocusRatio: number;
  bustFocusRatio: number;
  poseClips: {
    IDLE: string[];
    STUDYING: string[];
    BREAK: string[];
    RUN: string[];
    WALK: string[];
    JUMP: string[];
    CHEER: string[];
  };
  tintOverrides?: Record<string, string>;
};

const POLYFORK_CLIPS = {
  IDLE: ["Idle"],
  STUDYING: ["Idle"],
  BREAK: ["Walk", "Idle"],
  RUN: ["Run", "Walk", "Idle"],
  WALK: ["Walk", "Idle"],
  JUMP: ["Run", "Walk", "Idle"],
  CHEER: ["Walk", "Idle"],
};

const DORA_CLIPS = {
  IDLE: ["idle"],
  STUDYING: ["think", "nod", "sit", "idle"],
  BREAK: ["dance", "clap", "laugh", "swing-dancing", "idle"],
  RUN: ["run", "walk", "idle"],
  WALK: ["walk", "idle"],
  JUMP: ["jump", "cheer", "idle"],
  CHEER: ["victory", "cheer", "jump", "stand-cheerful", "stand-happy", "idle"],
};

const STATIC_CLIPS = {
  IDLE: [],
  STUDYING: [],
  BREAK: [],
  RUN: [],
  WALK: [],
  JUMP: [],
  CHEER: [],
};

export const PRESET_CHARACTER_LIST: readonly PresetCharacterSpec[] = [
  {
    code: "skin_student",
    shortCode: "s0",
    name: "Học Sinh Focoya",
    modelUrl: "/characters/presets/student.glb",
    accentColor: "#60a5fa",
    fallbackMain: "#2563eb",
    fallbackSub: "#dbeafe",
    targetHeight: 1.72,
    yawOffset: 0,
    headFocusRatio: 0.84,
    bustFocusRatio: 0.68,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_doraemon",
    shortCode: "s8",
    name: "Doraemon",
    modelUrl: "/characters/presets/doraemon.glb",
    accentColor: "#38bdf8",
    fallbackMain: "#0284c7",
    fallbackSub: "#f8fafc",
    targetHeight: 1.48,
    yawOffset: 0,
    headFocusRatio: 0.72,
    bustFocusRatio: 0.56,
    poseClips: { ...DORA_CLIPS, BREAK: ["clap", "laugh", "dance", "idle"], CHEER: ["cheer", "jump", "stand-cheerful", "idle"] },
  },
  {
    code: "skin_chiikawa",
    shortCode: "s9",
    name: "Chiikawa Usagi",
    modelUrl: "/characters/presets/chiikawa_usagi.glb",
    accentColor: "#fde047",
    fallbackMain: "#fef3c7",
    fallbackSub: "#f59e0b",
    targetHeight: 1.42,
    yawOffset: 0,
    headFocusRatio: 0.68,
    bustFocusRatio: 0.54,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_santa",
    shortCode: "s7",
    name: "Ông Già Noel",
    modelUrl: "/characters/presets/santa.glb",
    accentColor: "#f87171",
    fallbackMain: "#dc2626",
    fallbackSub: "#fef2f2",
    targetHeight: 1.76,
    yawOffset: 0,
    headFocusRatio: 0.8,
    bustFocusRatio: 0.64,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_shizuka",
    shortCode: "s10",
    name: "Shizuka",
    modelUrl: "/characters/presets/shizuka.glb",
    accentColor: "#f472b6",
    fallbackMain: "#ec4899",
    fallbackSub: "#fdf2f8",
    targetHeight: 1.58,
    yawOffset: 0,
    headFocusRatio: 0.8,
    bustFocusRatio: 0.64,
    poseClips: { ...DORA_CLIPS, BREAK: ["clap", "stand-happy", "swing-dancing", "idle"] },
  },
  {
    code: "skin_gian",
    shortCode: "s12",
    name: "Chaien",
    modelUrl: "/characters/presets/gian.glb",
    accentColor: "#fb923c",
    fallbackMain: "#f59e0b",
    fallbackSub: "#a855f7",
    targetHeight: 1.72,
    yawOffset: 0,
    headFocusRatio: 0.82,
    bustFocusRatio: 0.66,
    poseClips: DORA_CLIPS,
  },
  {
    code: "skin_suneo",
    shortCode: "s13",
    name: "Xêkô",
    modelUrl: "/characters/presets/suneo.glb",
    accentColor: "#38bdf8",
    fallbackMain: "#0284c7",
    fallbackSub: "#15803d",
    targetHeight: 1.56,
    yawOffset: 0,
    headFocusRatio: 0.8,
    bustFocusRatio: 0.64,
    poseClips: DORA_CLIPS,
  },
  {
    code: "skin_dekisugi",
    shortCode: "s14",
    name: "Dekisugi",
    modelUrl: "/characters/presets/dekisugi.glb",
    accentColor: "#86efac",
    fallbackMain: "#65a30d",
    fallbackSub: "#1e293b",
    targetHeight: 1.66,
    yawOffset: 0,
    headFocusRatio: 0.82,
    bustFocusRatio: 0.66,
    poseClips: DORA_CLIPS,
  },
  {
    code: "skin_pikachu",
    shortCode: "s15",
    name: "Pikachu",
    modelUrl: "/characters/presets/pikachu.glb",
    accentColor: "#facc15",
    fallbackMain: "#eab308",
    fallbackSub: "#ef4444",
    targetHeight: 1.28,
    yawOffset: 0,
    headFocusRatio: 0.68,
    bustFocusRatio: 0.52,
    poseClips: {
      IDLE: ["Impactrueno"],
      STUDYING: ["Impactrueno"],
      BREAK: ["Impactrueno"],
      RUN: ["Impactrueno"],
      WALK: ["Impactrueno"],
      JUMP: ["Impactrueno"],
      CHEER: ["Impactrueno"],
    },
  },
  {
    code: "skin_kirby",
    shortCode: "s16",
    name: "Kirby",
    modelUrl: "/characters/presets/kirby.glb",
    accentColor: "#f9a8d4",
    fallbackMain: "#f472b6",
    fallbackSub: "#fde047",
    targetHeight: 1.22,
    yawOffset: 0,
    headFocusRatio: 0.55,
    bustFocusRatio: 0.48,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_mario",
    shortCode: "s17",
    name: "Mario",
    modelUrl: "/characters/presets/mario.glb",
    accentColor: "#ef4444",
    fallbackMain: "#dc2626",
    fallbackSub: "#2563eb",
    targetHeight: 1.56,
    yawOffset: 0,
    headFocusRatio: 0.78,
    bustFocusRatio: 0.62,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_toad",
    shortCode: "s18",
    name: "Toad",
    modelUrl: "/characters/presets/toad.glb",
    accentColor: "#f87171",
    fallbackMain: "#ffffff",
    fallbackSub: "#dc2626",
    targetHeight: 1.38,
    yawOffset: 0,
    headFocusRatio: 0.74,
    bustFocusRatio: 0.56,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_jigglypuff",
    shortCode: "s19",
    name: "Jigglypuff",
    modelUrl: "/characters/presets/jigglypuff.glb",
    accentColor: "#f9a8d4",
    fallbackMain: "#fbcfe8",
    fallbackSub: "#0ea5e9",
    targetHeight: 1.18,
    yawOffset: 0,
    headFocusRatio: 0.55,
    bustFocusRatio: 0.48,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_gengar",
    shortCode: "s20",
    name: "Gengar",
    modelUrl: "/characters/presets/gengar.glb",
    accentColor: "#a78bfa",
    fallbackMain: "#6d28d9",
    fallbackSub: "#f87171",
    targetHeight: 1.38,
    yawOffset: 0,
    headFocusRatio: 0.62,
    bustFocusRatio: 0.52,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_psyduck",
    shortCode: "s21",
    name: "Psyduck",
    modelUrl: "/characters/presets/psyduck.glb",
    accentColor: "#fde047",
    fallbackMain: "#facc15",
    fallbackSub: "#fef3c7",
    targetHeight: 1.32,
    yawOffset: 0,
    headFocusRatio: 0.68,
    bustFocusRatio: 0.54,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_squirtle",
    shortCode: "s22",
    name: "Squirtle",
    modelUrl: "/characters/presets/squirtle.glb",
    accentColor: "#38bdf8",
    fallbackMain: "#38bdf8",
    fallbackSub: "#a16207",
    targetHeight: 1.26,
    yawOffset: 0,
    headFocusRatio: 0.72,
    bustFocusRatio: 0.56,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_snorlax",
    shortCode: "s23",
    name: "Snorlax",
    modelUrl: "/characters/presets/snorlax.glb",
    accentColor: "#2dd4bf",
    fallbackMain: "#115e59",
    fallbackSub: "#fef3c7",
    targetHeight: 1.54,
    yawOffset: 0,
    headFocusRatio: 0.78,
    bustFocusRatio: 0.6,
    poseClips: STATIC_CLIPS,
  },
  {
    code: "skin_sakura",
    shortCode: "s3",
    name: "Chibi Maid Lam",
    modelUrl: "/characters/presets/sakura.glb",
    accentColor: "#60a5fa",
    fallbackMain: "#3b82f6",
    fallbackSub: "#eff6ff",
    targetHeight: 1.62,
    yawOffset: 0,
    headFocusRatio: 0.59,
    bustFocusRatio: 0.62,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_witch",
    shortCode: "s11",
    name: "Phù Thủy Nhí",
    modelUrl: "/characters/presets/witch.glb",
    accentColor: "#a78bfa",
    fallbackMain: "#5b21b6",
    fallbackSub: "#ede9fe",
    targetHeight: 1.66,
    yawOffset: 0,
    headFocusRatio: 0.78,
    bustFocusRatio: 0.62,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_cat",
    shortCode: "s4",
    name: "Mèo Đêm",
    modelUrl: "/characters/presets/cat_kid.glb",
    accentColor: "#94a3b8",
    fallbackMain: "#334155",
    fallbackSub: "#e2e8f0",
    targetHeight: 1.58,
    yawOffset: 0,
    headFocusRatio: 0.78,
    bustFocusRatio: 0.62,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_astro",
    shortCode: "s6",
    name: "Phi Hành Gia",
    modelUrl: "/characters/presets/astronaut.glb",
    accentColor: "#fb923c",
    fallbackMain: "#e2e8f0",
    fallbackSub: "#f97316",
    targetHeight: 1.72,
    yawOffset: 0,
    headFocusRatio: 0.82,
    bustFocusRatio: 0.66,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_librarian",
    shortCode: "s1",
    name: "Bạn Mọt Sách",
    modelUrl: "/characters/presets/nobita.glb",
    accentColor: "#facc15",
    fallbackMain: "#eab308",
    fallbackSub: "#1e3a8a",
    targetHeight: 1.62,
    yawOffset: 0,
    headFocusRatio: 0.8,
    bustFocusRatio: 0.64,
    poseClips: DORA_CLIPS,
  },
  {
    code: "skin_barista",
    shortCode: "s2",
    name: "Barista Cà Phê",
    modelUrl: "/characters/presets/barista.glb",
    accentColor: "#d97706",
    fallbackMain: "#92400e",
    fallbackSub: "#fef3c7",
    targetHeight: 1.72,
    yawOffset: 0,
    headFocusRatio: 0.83,
    bustFocusRatio: 0.67,
    poseClips: POLYFORK_CLIPS,
  },
  {
    code: "skin_bear",
    shortCode: "s5",
    name: "Yêu Tinh Rừng Xanh",
    modelUrl: "/characters/presets/mushroom_druid.glb",
    accentColor: "#4ade80",
    fallbackMain: "#15803d",
    fallbackSub: "#fef3c7",
    targetHeight: 1.64,
    yawOffset: 0,
    headFocusRatio: 0.78,
    bustFocusRatio: 0.62,
    poseClips: POLYFORK_CLIPS,
  },
];

export const PRESET_SPECS_BY_CODE: Record<string, PresetCharacterSpec> = Object.fromEntries(
  PRESET_CHARACTER_LIST.map((spec) => [spec.code, spec]),
);

export const PRESET_SPECS_BY_SHORT: Record<string, PresetCharacterSpec> = Object.fromEntries(
  PRESET_CHARACTER_LIST.map((spec) => [spec.shortCode, spec]),
);

export function getPresetSpec(codeOrShort: string | null | undefined): PresetCharacterSpec {
  if (codeOrShort) {
    if (PRESET_SPECS_BY_CODE[codeOrShort]) return PRESET_SPECS_BY_CODE[codeOrShort];
    if (PRESET_SPECS_BY_SHORT[codeOrShort]) return PRESET_SPECS_BY_SHORT[codeOrShort];
  }
  return PRESET_CHARACTER_LIST[0];
}

export const DEFAULT_PRESET_CODE = "skin_student";

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  mode: "CUSTOM",
  activePresetCode: DEFAULT_PRESET_CODE,
  baseGender: "FEMALE",
  baseStyle: "POLYFORK",
  bodyToneCode: "p0",
  headgearCode: "h0",
  outfitCode: "o0",
  accessoryCode: "a0",
  auraCode: "u0",
  frameCode: "f0",
};

export function normalizeFrameCode(frameCode: string | null | undefined): string {
  return typeof frameCode === "string" && /^f\d{1,2}$/.test(frameCode.trim()) ? frameCode.trim() : "f0";
}

export const STAGE_SCENES = [
  { key: "/room-assets/midnight.png", name: "Đêm tĩnh", accent: "#60a5fa" },
  { key: "/room-assets/study-corner.jpg", name: "Góc học", accent: "#fbbf24" },
  { key: "/room-assets/sakura-garden.jpg", name: "Anh đào", accent: "#f472b6" },
  { key: "/room-assets/space-station.jpg", name: "Trạm đêm", accent: "#818cf8" },
  { key: "/room-assets/rainy.jpg", name: "Quán mưa", accent: "#38bdf8" },
  { key: "/room-assets/autumn.png", name: "Rừng thu", accent: "#fb923c" },
  { key: "/room-assets/sunset.jpg", name: "Hoàng hôn", accent: "#f59e0b" },
] as const;

export const BODY_TONE_PALETTES: Record<string, { skin: string; cheek: string; label: string }> = {
  p0: { skin: "#fae3d3", cheek: "#f4a8b8", label: "Trắng sứ" },
  p1: { skin: "#f2d0b2", cheek: "#eb9a96", label: "Kem ấm" },
  p2: { skin: "#dda87e", cheek: "#d98278", label: "Mật ong" },
  p3: { skin: "#f9ccd8", cheek: "#ef8db0", label: "Hồng phấn" },
  p4: { skin: "#b27c5b", cheek: "#c46e68", label: "Nâu ấm" },
};

export const OUTFIT_PALETTES: Record<string, { main: string; secondary: string; pants: string; shoe: string }> = {
  o0: { main: "#2f67d6", secondary: "#dbeafe", pants: "#2b374d", shoe: "#1e293b" },
  o1: { main: "#4a5c73", secondary: "#93c5fd", pants: "#1f2937", shoe: "#cbd5e1" },
  o2: { main: "#7d4f38", secondary: "#f5ede2", pants: "#303647", shoe: "#4a2c1d" },
  o3: { main: "#efe8dc", secondary: "#6b4423", pants: "#3a302b", shoe: "#5c381c" },
  o4: { main: "#f2b0c4", secondary: "#fff5f7", pants: "#4a3d52", shoe: "#8b4b5c" },
  o5: { main: "#3e4c68", secondary: "#cbd5e1", pants: "#242e42", shoe: "#e2e8f0" },
  o6: { main: "#9c6844", secondary: "#f3e3cf", pants: "#593e2e", shoe: "#e5c9a8" },
  o7: { main: "#e8eef7", secondary: "#f97316", pants: "#94a3b8", shoe: "#f97316" },
  o8: { main: "#392b6b", secondary: "#fbbf24", pants: "#1e163d", shoe: "#92400e" },
  o9: { main: "#d62839", secondary: "#fff8ed", pants: "#7f1d28", shoe: "#282232" },
};

export const RARITY_LABELS: Record<ItemRarity, string> = {
  COMMON: "Chung",
  RARE: "Hiếm",
  LEGENDARY: "Huyền thoại",
};

export const CATEGORY_LABELS: Record<Exclude<CharacterItemCategory, "SKIN">, string> = {
  HEADGEAR: "Mũ và tóc",
  OUTFIT: "Trang phục",
  ACCESSORY: "Phụ kiện",
  BODY_TONE: "Màu da",
  AURA: "Hiệu ứng",
  AVATAR_FRAME: "Khung avatar",
};

const V2_PRESET_REGEX = /^char:v2:p:(s\d{1,2})(?::(f\d{1,2}))?$/;
const V2_CUSTOM_REGEX = /^char:v2:c:(mq|fq|m|f):(p\d{1,2}):(h\d{1,2}):(o\d{1,2}):(a\d{1,2}):(u\d{1,2})(?::(f\d{1,2}))?$/;
const V1_CUSTOM_REGEX = /^char:v1:(p\d{1,2}):(h\d{1,2}):(o\d{1,2}):(a\d{1,2}):(u\d{1,2})(?::(f\d{1,2}))?$/;

export function isCharacterAvatarKey(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const t = value.trim();
  return V2_PRESET_REGEX.test(t) || V2_CUSTOM_REGEX.test(t) || V1_CUSTOM_REGEX.test(t);
}

export function encodeCharacterAvatarKey(appearance: CharacterAppearance): string {
  const frame = normalizeFrameCode(appearance.frameCode);
  const frameSuffix = frame === "f0" ? "" : `:${frame}`;
  if (appearance.mode === "PRESET") {
    const spec = getPresetSpec(appearance.activePresetCode);
    const key = `char:v2:p:${spec.shortCode}${frameSuffix}`;
    if (key.length > 50) throw new Error("Mã nhân vật vượt quá 50 ký tự.");
    return key;
  }
  const g = appearance.baseGender === "MALE" ? "m" : "f";
  const suffix = appearance.baseStyle === "QUATERNIUS" ? "q" : "";
  const key = `char:v2:c:${g}${suffix}:${appearance.bodyToneCode}:${appearance.headgearCode}:${appearance.outfitCode}:${appearance.accessoryCode}:${appearance.auraCode}${frameSuffix}`;
  if (key.length > 50) throw new Error("Mã ngoại hình vượt quá 50 ký tự.");
  return key;
}

export function decodeCharacterAvatarKey(value: string | null | undefined): CharacterAppearance | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();

  const presetMatch = trimmed.match(V2_PRESET_REGEX);
  if (presetMatch) {
    const spec = getPresetSpec(presetMatch[1]);
    return {
      ...DEFAULT_CHARACTER_APPEARANCE,
      mode: "PRESET",
      activePresetCode: spec.code,
      ...(presetMatch[2] ? { frameCode: presetMatch[2] } : {}),
    };
  }

  const customMatch = trimmed.match(V2_CUSTOM_REGEX);
  if (customMatch) {
    const token = customMatch[1];
    return {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: token.startsWith("m") ? "MALE" : "FEMALE",
      baseStyle: token.endsWith("q") ? "QUATERNIUS" : "POLYFORK",
      bodyToneCode: customMatch[2],
      headgearCode: customMatch[3],
      outfitCode: customMatch[4],
      accessoryCode: customMatch[5],
      auraCode: customMatch[6],
      ...(customMatch[7] ? { frameCode: customMatch[7] } : {}),
    };
  }

  // Backward compatibility for legacy v1 avatar keys
  const legacyMatch = trimmed.match(V1_CUSTOM_REGEX);
  if (legacyMatch) {
    return {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "FEMALE",
      baseStyle: "POLYFORK",
      bodyToneCode: legacyMatch[1],
      headgearCode: legacyMatch[2],
      outfitCode: legacyMatch[3],
      accessoryCode: legacyMatch[4],
      auraCode: legacyMatch[5],
      ...(legacyMatch[6] ? { frameCode: legacyMatch[6] } : {}),
    };
  }

  return null;
}

export function sameAppearance(a: CharacterAppearance, b: CharacterAppearance): boolean {
  if (a.mode !== b.mode) return false;
  if (normalizeFrameCode(a.frameCode) !== normalizeFrameCode(b.frameCode)) return false;
  if (a.mode === "PRESET") {
    return (a.activePresetCode ?? DEFAULT_PRESET_CODE) === (b.activePresetCode ?? DEFAULT_PRESET_CODE);
  }
  return (
    a.baseGender === b.baseGender &&
    a.baseStyle === b.baseStyle &&
    a.bodyToneCode === b.bodyToneCode &&
    a.headgearCode === b.headgearCode &&
    a.outfitCode === b.outfitCode &&
    a.accessoryCode === b.accessoryCode &&
    a.auraCode === b.auraCode
  );
}

export function applyItemToAppearance(
  current: CharacterAppearance,
  item: CharacterItem,
): CharacterAppearance {
  if (item.category === "AVATAR_FRAME") {
    return { ...current, frameCode: item.shortCode };
  }
  if (item.category === "SKIN") {
    return {
      ...current,
      mode: "PRESET",
      activePresetCode: item.code,
    };
  }
  const base: CharacterAppearance = { ...current, mode: "CUSTOM" };
  switch (item.category) {
    case "BODY_TONE":
      return { ...base, bodyToneCode: item.shortCode };
    case "HEADGEAR":
      return { ...base, headgearCode: item.shortCode };
    case "OUTFIT":
      return { ...base, outfitCode: item.shortCode };
    case "ACCESSORY":
      return { ...base, accessoryCode: item.shortCode };
    case "AURA":
      return { ...base, auraCode: item.shortCode };
    default:
      return current;
  }
}

export function isItemActiveInAppearance(
  appearance: CharacterAppearance,
  item: CharacterItem,
): boolean {
  if (item.category === "AVATAR_FRAME") {
    return normalizeFrameCode(appearance.frameCode) === item.shortCode;
  }
  if (item.category === "SKIN") {
    return appearance.mode === "PRESET" && appearance.activePresetCode === item.code;
  }
  if (appearance.mode !== "CUSTOM") return false;
  switch (item.category) {
    case "BODY_TONE":
      return appearance.bodyToneCode === item.shortCode;
    case "HEADGEAR":
      return appearance.headgearCode === item.shortCode;
    case "OUTFIT":
      return appearance.outfitCode === item.shortCode;
    case "ACCESSORY":
      return appearance.accessoryCode === item.shortCode;
    case "AURA":
      return appearance.auraCode === item.shortCode;
    default:
      return false;
  }
}

export function presetToAppearance(preset: CharacterPreset): CharacterAppearance {
  return {
    mode: "CUSTOM",
    activePresetCode: null,
    baseGender: preset.baseGender,
    baseStyle: preset.baseStyle,
    bodyToneCode: preset.bodyToneCode,
    headgearCode: preset.headgearCode,
    outfitCode: preset.outfitCode,
    accessoryCode: preset.accessoryCode,
    auraCode: preset.auraCode,
  };
}

export function makePresetAppearance(presetCode: string): CharacterAppearance {
  return {
    ...DEFAULT_CHARACTER_APPEARANCE,
    mode: "PRESET",
    activePresetCode: presetCode,
  };
}

const VALID_CATEGORIES = new Set<CharacterItemCategory>([
  "SKIN",
  "HEADGEAR",
  "OUTFIT",
  "ACCESSORY",
  "BODY_TONE",
  "AURA",
  "AVATAR_FRAME",
]);
const VALID_RARITIES = new Set<ItemRarity>(["COMMON", "RARE", "LEGENDARY"]);

export function parseCharacterItem(raw: unknown): CharacterItem {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu vật phẩm không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (
    typeof d.code !== "string" ||
    typeof d.shortCode !== "string" ||
    typeof d.name !== "string" ||
    typeof d.category !== "string" ||
    !VALID_CATEGORIES.has(d.category as CharacterItemCategory) ||
    typeof d.rarity !== "string" ||
    !VALID_RARITIES.has(d.rarity as ItemRarity) ||
    typeof d.priceCoins !== "number"
  ) {
    throw new Error("Dữ liệu vật phẩm không hợp lệ.");
  }
  return {
    code: d.code,
    shortCode: d.shortCode,
    name: d.name,
    description: typeof d.description === "string" ? d.description : null,
    category: d.category as CharacterItemCategory,
    rarity: d.rarity as ItemRarity,
    priceCoins: d.priceCoins,
    isDefault: Boolean(d.isDefault),
    isFeatured: Boolean(d.isFeatured),
    owned: Boolean(d.owned),
    bundleConfig: typeof d.bundleConfig === "string" ? d.bundleConfig : null,
    sortOrder: typeof d.sortOrder === "number" ? d.sortOrder : 0,
  };
}

export function parseCharacterLoadout(raw: unknown): CharacterLoadout {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu ngoại hình không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (
    typeof d.bodyToneCode !== "string" ||
    typeof d.headgearCode !== "string" ||
    typeof d.outfitCode !== "string" ||
    typeof d.accessoryCode !== "string" ||
    typeof d.auraCode !== "string" ||
    typeof d.stageSceneKey !== "string" ||
    typeof d.avatarKey !== "string"
  ) {
    throw new Error("Dữ liệu ngoại hình không hợp lệ.");
  }
  const mode: CharacterMode = d.mode === "PRESET" ? "PRESET" : "CUSTOM";
  const baseGender: CharacterGender = d.baseGender === "MALE" ? "MALE" : "FEMALE";
  const baseStyle: CharacterBaseStyle = d.baseStyle === "QUATERNIUS" ? "QUATERNIUS" : "POLYFORK";
  const activePresetCode =
    typeof d.activePresetCode === "string" && d.activePresetCode.length > 0
      ? d.activePresetCode
      : DEFAULT_PRESET_CODE;

  return {
    mode,
    activePresetCode,
    baseGender,
    baseStyle,
    bodyToneCode: d.bodyToneCode,
    headgearCode: d.headgearCode,
    outfitCode: d.outfitCode,
    accessoryCode: d.accessoryCode,
    auraCode: d.auraCode,
    frameCode: normalizeFrameCode(typeof d.frameCode === "string" ? d.frameCode : undefined),
    stageSceneKey: d.stageSceneKey,
    avatarKey: d.avatarKey,
  };
}

export function parseCharacterPreset(raw: unknown): CharacterPreset {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu bộ ngoại hình không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (
    typeof d.id !== "string" ||
    typeof d.name !== "string" ||
    typeof d.bodyToneCode !== "string" ||
    typeof d.headgearCode !== "string" ||
    typeof d.outfitCode !== "string" ||
    typeof d.accessoryCode !== "string" ||
    typeof d.auraCode !== "string" ||
    typeof d.avatarKey !== "string"
  ) {
    throw new Error("Dữ liệu bộ ngoại hình không hợp lệ.");
  }
  const baseGender: CharacterGender = d.baseGender === "MALE" ? "MALE" : "FEMALE";
  const baseStyle: CharacterBaseStyle = d.baseStyle === "QUATERNIUS" ? "QUATERNIUS" : "POLYFORK";
  return {
    id: d.id,
    name: d.name,
    baseGender,
    baseStyle,
    bodyToneCode: d.bodyToneCode,
    headgearCode: d.headgearCode,
    outfitCode: d.outfitCode,
    accessoryCode: d.accessoryCode,
    auraCode: d.auraCode,
    frameCode: normalizeFrameCode(typeof d.frameCode === "string" ? d.frameCode : undefined),
    avatarKey: d.avatarKey,
    updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : null,
  };
}

export function parseCharacterQuest(raw: unknown): CharacterQuest {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu nhiệm vụ không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (
    typeof d.code !== "string" ||
    typeof d.title !== "string" ||
    typeof d.description !== "string" ||
    typeof d.periodKey !== "string" ||
    typeof d.current !== "number" ||
    typeof d.target !== "number" ||
    typeof d.rewardCoins !== "number"
  ) {
    throw new Error("Dữ liệu nhiệm vụ không hợp lệ.");
  }
  const category: CharacterQuestCategory =
    d.category === "DAILY" || d.category === "WEEKLY" || d.category === "MILESTONE"
      ? d.category
      : "MILESTONE";
  return {
    code: d.code,
    category,
    title: d.title,
    description: d.description,
    periodKey: d.periodKey,
    current: d.current,
    target: d.target,
    rewardCoins: d.rewardCoins,
    completed: Boolean(d.completed),
    claimed: Boolean(d.claimed),
  };
}

export function parseCharacterHub(raw: unknown): CharacterHubData {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu tủ đồ không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (
    typeof d.focusCoins !== "number" ||
    typeof d.mysteryBoxPrice !== "number" ||
    typeof d.maxPresets !== "number" ||
    !Array.isArray(d.catalog) ||
    !Array.isArray(d.presets) ||
    !Array.isArray(d.quests)
  ) {
    throw new Error("Dữ liệu tủ đồ không hợp lệ.");
  }
  return {
    focusCoins: d.focusCoins,
    mysteryBoxPrice: d.mysteryBoxPrice,
    maxPresets: d.maxPresets,
    loadout: parseCharacterLoadout(d.loadout),
    catalog: d.catalog.map(parseCharacterItem),
    presets: d.presets.map(parseCharacterPreset),
    quests: d.quests.map(parseCharacterQuest),
  };
}

export function renderCharacterSvgFallback(
  appearance: CharacterAppearance,
  variant: "full" | "bust" | "head" = "head",
): string {
  const viewBox = variant === "head" ? "18 8 64 56" : variant === "bust" ? "12 6 76 74" : "0 0 100 116";
  if (appearance.mode === "PRESET") {
    const spec = getPresetSpec(appearance.activePresetCode);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
      <rect x="28" y="54" width="44" height="38" rx="16" fill="${spec.fallbackMain}"/>
      <rect x="36" y="88" width="11" height="16" rx="5" fill="#1e293b"/>
      <rect x="53" y="88" width="11" height="16" rx="5" fill="#1e293b"/>
      <circle cx="50" cy="37" r="22" fill="${spec.fallbackSub}"/>
      <circle cx="42" cy="38" r="3" fill="#182033"/>
      <circle cx="58" cy="38" r="3" fill="#182033"/>
      <circle cx="50" cy="48" r="4" fill="${spec.fallbackMain}" opacity="0.6"/>
    </svg>`;
  }

  const tone = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;
  const isMale = appearance.baseGender === "MALE";
  const isLowPoly = appearance.baseStyle === "QUATERNIUS";
  const hairColor =
    appearance.headgearCode === "h10"
      ? "#1e3a8a"
      : appearance.headgearCode === "h11"
        ? "#e879a5"
        : isMale
          ? "#26232f"
          : "#3d2b2e";

  const rx = isLowPoly ? 6 : 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
    <rect x="30" y="54" width="40" height="36" rx="${rx}" fill="${outfit.main}"/>
    <rect x="35" y="86" width="12" height="18" rx="${isLowPoly ? 3 : 6}" fill="${outfit.pants}"/>
    <rect x="53" y="86" width="12" height="18" rx="${isLowPoly ? 3 : 6}" fill="${outfit.pants}"/>
    <circle cx="50" cy="36" r="21" fill="${tone.skin}"/>
    <path d="M29 33c0-13 9-21 21-21s21 8 21 21c-5-6-37-6-42 0z" fill="${hairColor}"/>
    ${!isMale ? `<rect x="27" y="30" width="8" height="${isLowPoly ? 16 : 22}" rx="4" fill="${hairColor}"/><rect x="65" y="30" width="8" height="${isLowPoly ? 16 : 22}" rx="4" fill="${hairColor}"/>` : ""}
    <ellipse cx="42" cy="40" rx="3" ry="4.2" fill="#182033"/>
    <ellipse cx="58" cy="40" rx="3" ry="4.2" fill="#182033"/>
    <circle cx="43" cy="38.2" r="1.2" fill="#fff"/>
    <circle cx="59" cy="38.2" r="1.2" fill="#fff"/>
    <ellipse cx="35" cy="45" rx="3" ry="1.6" fill="${tone.cheek}" opacity="0.55"/>
    <ellipse cx="65" cy="45" rx="3" ry="1.6" fill="${tone.cheek}" opacity="0.55"/>
  </svg>`;
}
