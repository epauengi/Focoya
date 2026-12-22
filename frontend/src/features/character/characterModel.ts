export type CharacterPose = "IDLE" | "STUDYING" | "BREAK";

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
  bodyToneCode: string;
  headgearCode: string;
  outfitCode: string;
  accessoryCode: string;
  auraCode: string;
  frameCode: string;
  avatarKey: string;
  updatedAt: string | null;
};

export type CharacterQuest = {
  code: string;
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

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  bodyToneCode: "p0",
  headgearCode: "h1",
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
  p0: { skin: "#f5f7fb", cheek: "#f6b2c2", label: "Sứ trắng" },
  p1: { skin: "#f7e7d4", cheek: "#f2a79e", label: "Kem ấm" },
  p2: { skin: "#dceafb", cheek: "#f2b6c6", label: "Pastel xanh" },
  p3: { skin: "#fae1ea", cheek: "#eb8cae", label: "Mochi hồng" },
  p4: { skin: "#d7dcf5", cheek: "#b99cf5", label: "Ánh sao đêm" },
};

export const OUTFIT_PALETTES: Record<string, { main: string; secondary: string; pants: string; shoe: string }> = {
  o0: { main: "#2563eb", secondary: "#dbeafe", pants: "#334155", shoe: "#1e293b" },
  o1: { main: "#475569", secondary: "#93c5fd", pants: "#1e293b", shoe: "#cbd5e1" },
  o2: { main: "#784930", secondary: "#f8f4ed", pants: "#2b3040", shoe: "#4a2c1d" },
  o3: { main: "#f2ece1", secondary: "#6b4423", pants: "#334155", shoe: "#5c381c" },
  o4: { main: "#f5b8c8", secondary: "#fff5f7", pants: "#4a3d52", shoe: "#8b4b5c" },
  o5: { main: "#52607d", secondary: "#cbd5e1", pants: "#44516b", shoe: "#f8fafc" },
  o6: { main: "#96613d", secondary: "#f3e3cf", pants: "#573d2e", shoe: "#e5c9a8" },
  o7: { main: "#e8eef7", secondary: "#f97316", pants: "#cbd5e1", shoe: "#f97316" },
  o8: { main: "#2e2459", secondary: "#fbbf24", pants: "#1e163d", shoe: "#92400e" },
  o9: { main: "#df2238", secondary: "#fff8ed", pants: "#941629", shoe: "#282232" },
};

export const RARITY_LABELS: Record<ItemRarity, string> = {
  COMMON: "Chung",
  RARE: "Hiếm",
  LEGENDARY: "Huyền thoại",
};

export const CATEGORY_LABELS: Record<"FEATURED" | Exclude<CharacterItemCategory, "SKIN">, string> = {
  FEATURED: "Nhân vật",
  HEADGEAR: "Mũ và tóc",
  OUTFIT: "Trang phục",
  ACCESSORY: "Phụ kiện",
  BODY_TONE: "Màu da",
  AURA: "Hiệu ứng",
  AVATAR_FRAME: "Khung avatar",
};

const AVATAR_KEY_REGEX = /^char:v1:(p\d{1,2}):(h\d{1,2}):(o\d{1,2}):(a\d{1,2}):(u\d{1,2})(?::(f\d{1,2}))?$/;
const BUNDLE_CONFIG_REGEX = /^(p\d{1,2}):(h\d{1,2}):(o\d{1,2}):(a\d{1,2}):(u\d{1,2})$/;

export function isCharacterAvatarKey(value: string | null | undefined): boolean {
  return typeof value === "string" && AVATAR_KEY_REGEX.test(value.trim());
}

export function encodeCharacterAvatarKey(appearance: CharacterAppearance): string {
  const frame = normalizeFrameCode(appearance.frameCode);
  const key = `char:v1:${appearance.bodyToneCode}:${appearance.headgearCode}:${appearance.outfitCode}:${appearance.accessoryCode}:${appearance.auraCode}${frame === "f0" ? "" : `:${frame}`}`;
  if (key.length > 50) {
    throw new Error("Mã ngoại hình vượt quá 50 ký tự.");
  }
  return key;
}

export function decodeCharacterAvatarKey(value: string | null | undefined): CharacterAppearance | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(AVATAR_KEY_REGEX);
  if (!match) return null;
  return {
    bodyToneCode: match[1],
    headgearCode: match[2],
    outfitCode: match[3],
    accessoryCode: match[4],
    auraCode: match[5],
    ...(match[6] ? { frameCode: match[6] } : {}),
  };
}

export function parseBundleConfig(bundleConfig: string | null | undefined): CharacterAppearance | null {
  if (typeof bundleConfig !== "string") return null;
  const match = bundleConfig.trim().match(BUNDLE_CONFIG_REGEX);
  if (!match) return null;
  return {
    bodyToneCode: match[1],
    headgearCode: match[2],
    outfitCode: match[3],
    accessoryCode: match[4],
    auraCode: match[5],
  };
}

export function sameAppearance(a: CharacterAppearance, b: CharacterAppearance): boolean {
  return (
    a.bodyToneCode === b.bodyToneCode &&
    a.headgearCode === b.headgearCode &&
    a.outfitCode === b.outfitCode &&
    a.accessoryCode === b.accessoryCode &&
    a.auraCode === b.auraCode &&
    normalizeFrameCode(a.frameCode) === normalizeFrameCode(b.frameCode)
  );
}

export function applyItemToAppearance(
  current: CharacterAppearance,
  item: CharacterItem,
): CharacterAppearance {
  if (item.category === "SKIN") {
    const bundle = parseBundleConfig(item.bundleConfig);
    if (!bundle) return current;
    const frame = normalizeFrameCode(current.frameCode);
    return frame === "f0" ? bundle : { ...bundle, frameCode: frame };
  }
  switch (item.category) {
    case "BODY_TONE":
      return { ...current, bodyToneCode: item.shortCode };
    case "HEADGEAR":
      return { ...current, headgearCode: item.shortCode };
    case "OUTFIT":
      return { ...current, outfitCode: item.shortCode };
    case "ACCESSORY":
      return { ...current, accessoryCode: item.shortCode };
    case "AURA":
      return { ...current, auraCode: item.shortCode };
    case "AVATAR_FRAME":
      return { ...current, frameCode: item.shortCode };
    default:
      return current;
  }
}

export function isItemActiveInAppearance(
  appearance: CharacterAppearance,
  item: CharacterItem,
): boolean {
  if (item.category === "SKIN") {
    const bundle = parseBundleConfig(item.bundleConfig);
    return bundle
      ? appearance.bodyToneCode === bundle.bodyToneCode &&
          appearance.headgearCode === bundle.headgearCode &&
          appearance.outfitCode === bundle.outfitCode &&
          appearance.accessoryCode === bundle.accessoryCode &&
          appearance.auraCode === bundle.auraCode
      : false;
  }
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
    case "AVATAR_FRAME":
      return normalizeFrameCode(appearance.frameCode) === item.shortCode;
    default:
      return false;
  }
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
  return {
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
  return {
    id: d.id,
    name: d.name,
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
  return {
    code: d.code,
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
  const tone = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;
  const viewBox = variant === "head" ? "18 8 64 56" : variant === "bust" ? "12 6 76 74" : "0 0 100 116";
  const hatColor =
    appearance.headgearCode === "h3"
      ? "#6b4423"
      : appearance.headgearCode === "h4"
        ? "#475569"
        : appearance.headgearCode === "h5"
          ? "#8c5938"
          : appearance.headgearCode === "h6"
            ? "#cbd5e1"
            : appearance.headgearCode === "h7"
              ? "#2e2459"
              : "#1e2f56";
  const santaHat = appearance.headgearCode === "h8";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
    <rect x="30" y="54" width="40" height="36" rx="14" fill="${outfit.main}"/>
    <rect x="35" y="86" width="12" height="18" rx="6" fill="${outfit.pants}"/>
    <rect x="53" y="86" width="12" height="18" rx="6" fill="${outfit.pants}"/>
    <circle cx="50" cy="36" r="22" fill="${tone.skin}"/>
    <path d="M28 33c0-13 10-21 22-21s22 8 22 21c-6-5-38-5-44 0z" fill="${santaHat ? "#df2238" : hatColor}"/>
    ${santaHat ? '<rect x="26" y="26" width="48" height="8" rx="4" fill="white"/><circle cx="65" cy="15" r="6" fill="white"/>' : ""}
    ${appearance.accessoryCode === "a7" ? '<path d="M29 43Q50 54 71 43Q50 93 29 43" fill="white"/>' : ""}
    <ellipse cx="42" cy="40" rx="3.2" ry="4.6" fill="#182033"/>
    <ellipse cx="58" cy="40" rx="3.2" ry="4.6" fill="#182033"/>
    <circle cx="43" cy="38.2" r="1.2" fill="#fff"/>
    <circle cx="59" cy="38.2" r="1.2" fill="#fff"/>
    <ellipse cx="35" cy="45" rx="3.2" ry="1.8" fill="${tone.cheek}" opacity="0.65"/>
    <ellipse cx="65" cy="45" rx="3.2" ry="1.8" fill="${tone.cheek}" opacity="0.65"/>
  </svg>`;
}
