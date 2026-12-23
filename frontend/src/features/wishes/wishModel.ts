export type WishCategory = "EXAM" | "GRADE" | "HABIT" | "WELLBEING" | "OTHER";

export type WishPaperColor = "cream" | "sakura" | "sky" | "sage" | "amber";
export type WishInkColor = "ink" | "cobalt" | "crimson" | "forest" | "sepia";

export type WishItem = {
  id: string;
  content: string;
  category: WishCategory;
  paperColor: WishPaperColor;
  inkColor: WishInkColor;
  anonymous: boolean;
  fulfilled: boolean;
  fulfilledAt: string | null;
  blessingCount: number;
  blessedByMe: boolean;
  mine: boolean;
  rejected: boolean;
  rejectionReason: string | null;
  authorName: string | null;
  authorAvatarKey: string | null;
  createdAt: string;
};

export type WishListData = {
  wishes: WishItem[];
  myActiveCount: number;
  maxActiveWishes: number;
};

export type CreateWishPayload = {
  content: string;
  category: WishCategory;
  paperColor: WishPaperColor;
  inkColor: WishInkColor;
  anonymous: boolean;
};

export const WISH_CATEGORIES: readonly { id: WishCategory; label: string }[] = [
  { id: "EXAM", label: "Qua môn & Thi cử" },
  { id: "GRADE", label: "Mục tiêu điểm số" },
  { id: "HABIT", label: "Kỷ luật & Thói quen" },
  { id: "WELLBEING", label: "Bình an & Cân bằng" },
  { id: "OTHER", label: "Điều ước khác" },
];

export const WISH_CATEGORY_LABELS: Record<WishCategory, string> = {
  EXAM: "Qua môn & Thi cử",
  GRADE: "Mục tiêu điểm số",
  HABIT: "Kỷ luật & Thói quen",
  WELLBEING: "Bình an & Cân bằng",
  OTHER: "Điều ước khác",
};

export const WISH_PAPER_PALETTE: readonly {
  id: WishPaperColor;
  label: string;
  bg: string;
  border: string;
  ribbon: string;
}[] = [
  { id: "cream", label: "Giấy kem ấm", bg: "#fffbeb", border: "#f5d08a", ribbon: "#dc2626" },
  { id: "sakura", label: "Hồng đào dịu", bg: "#fff1f2", border: "#fda4af", ribbon: "#e11d48" },
  { id: "sky", label: "Xanh trời nhẹ", bg: "#eff6ff", border: "#93c5fd", ribbon: "#2563eb" },
  { id: "sage", label: "Xanh lá non", bg: "#ecfdf5", border: "#86efac", ribbon: "#16a34a" },
  { id: "amber", label: "Vàng đèn lồng", bg: "#fef3c7", border: "#fbbf24", ribbon: "#b91c1c" },
];

export const WISH_INK_PALETTE: readonly {
  id: WishInkColor;
  label: string;
  hex: string;
}[] = [
  { id: "ink", label: "Đen than", hex: "#1e293b" },
  { id: "cobalt", label: "Xanh biển", hex: "#1d4ed8" },
  { id: "crimson", label: "Đỏ son", hex: "#9f1239" },
  { id: "forest", label: "Xanh rêu", hex: "#166534" },
  { id: "sepia", label: "Nâu trầm", hex: "#78350f" },
];

const PAPER_MAP = new Map(WISH_PAPER_PALETTE.map((p) => [p.id, p]));
const INK_MAP = new Map(WISH_INK_PALETTE.map((i) => [i.id, i]));
const VALID_CATEGORIES = new Set<WishCategory>(["EXAM", "GRADE", "HABIT", "WELLBEING", "OTHER"]);

export function getPaperStyle(color: string | null | undefined) {
  return PAPER_MAP.get((color ?? "cream") as WishPaperColor) ?? WISH_PAPER_PALETTE[0];
}

export function getInkStyle(color: string | null | undefined) {
  return INK_MAP.get((color ?? "ink") as WishInkColor) ?? WISH_INK_PALETTE[0];
}

export function parseWishItem(raw: unknown): WishItem {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu thẻ điều ước không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (typeof d.id !== "string" || typeof d.content !== "string") {
    throw new Error("Dữ liệu thẻ điều ước không hợp lệ.");
  }
  const category =
    typeof d.category === "string" && VALID_CATEGORIES.has(d.category as WishCategory)
      ? (d.category as WishCategory)
      : "OTHER";
  const paperColor = getPaperStyle(typeof d.paperColor === "string" ? d.paperColor : "cream").id;
  const inkColor = getInkStyle(typeof d.inkColor === "string" ? d.inkColor : "ink").id;

  return {
    id: d.id,
    content: d.content,
    category,
    paperColor,
    inkColor,
    anonymous: Boolean(d.anonymous),
    fulfilled: Boolean(d.fulfilled),
    fulfilledAt: typeof d.fulfilledAt === "string" ? d.fulfilledAt : null,
    blessingCount: typeof d.blessingCount === "number" ? d.blessingCount : 0,
    blessedByMe: Boolean(d.blessedByMe),
    mine: Boolean(d.mine),
    rejected: Boolean(d.rejected),
    rejectionReason: typeof d.rejectionReason === "string" ? d.rejectionReason : null,
    authorName: typeof d.authorName === "string" ? d.authorName : null,
    authorAvatarKey: typeof d.authorAvatarKey === "string" ? d.authorAvatarKey : null,
    createdAt: typeof d.createdAt === "string" ? d.createdAt : new Date().toISOString(),
  };
}

export function parseWishList(raw: unknown): WishListData {
  if (!raw || typeof raw !== "object") {
    throw new Error("Dữ liệu Cây Điều Ước không hợp lệ.");
  }
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.wishes)) {
    throw new Error("Dữ liệu Cây Điều Ước không hợp lệ.");
  }
  return {
    wishes: d.wishes.map(parseWishItem),
    myActiveCount: typeof d.myActiveCount === "number" ? d.myActiveCount : 0,
    maxActiveWishes: typeof d.maxActiveWishes === "number" ? d.maxActiveWishes : 5,
  };
}
