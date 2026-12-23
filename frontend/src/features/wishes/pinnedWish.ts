import { getInkStyle, getPaperStyle, type WishInkColor, type WishItem, type WishPaperColor } from "./wishModel";

export type PinnedWishNote = {
  id: string;
  content: string;
  paperColor: WishPaperColor;
  inkColor: WishInkColor;
};

const STORAGE_PREFIX = "focoya:pinned-wish:v1:";
const listeners = new Set<() => void>();
let cachedKey = "";
let cachedRaw: string | null = null;
let cachedValue: PinnedWishNote | null = null;

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId.trim().toLowerCase()}`;
}

export function readPinnedWish(userId: string | undefined): PinnedWishNote | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    const key = storageKey(userId);
    const raw = window.localStorage.getItem(key);
    if (key === cachedKey && raw === cachedRaw) {
      return cachedValue;
    }
    cachedKey = key;
    cachedRaw = raw;
    if (!raw) {
      cachedValue = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<PinnedWishNote>;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.content !== "string" || !parsed.content.trim()) {
      cachedValue = null;
      return null;
    }
    cachedValue = {
      id: parsed.id,
      content: parsed.content,
      paperColor: getPaperStyle(parsed.paperColor).id,
      inkColor: getInkStyle(parsed.inkColor).id,
    };
    return cachedValue;
  } catch {
    cachedValue = null;
    return null;
  }
}

export function writePinnedWish(userId: string | undefined, wish: PinnedWishNote | WishItem | null): void {
  if (!userId || typeof window === "undefined") return;
  try {
    if (!wish) {
      window.localStorage.removeItem(storageKey(userId));
    } else {
      const compact: PinnedWishNote = {
        id: wish.id,
        content: wish.content,
        paperColor: getPaperStyle(wish.paperColor).id,
        inkColor: getInkStyle(wish.inkColor).id,
      };
      window.localStorage.setItem(storageKey(userId), JSON.stringify(compact));
    }
    for (const listener of [...listeners]) listener();
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function subscribePinnedWish(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
