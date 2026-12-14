export const STUDY_STATUS_FILTERS = ["ALL", "COMPLETED", "IN_PROGRESS", "CANCELLED"] as const;
export type StudyStatusFilter = typeof STUDY_STATUS_FILTERS[number];
export type StudySessionStatus = Exclude<StudyStatusFilter, "ALL">;

export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
export const DEFAULT_HISTORY_PAGE_SIZE = 10;

export type StudySessionHistoryItem = {
  id: string;
  roomId: string;
  roomName: string;
  roomTheme: string | null;
  status: StudySessionStatus;
  startedAt: string;
  endedAt: string | null;
  durationMinutes: number | null;
  xpEarned: number;
};

export type StudySessionHistoryPage = {
  sessions: StudySessionHistoryItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type StudyHistoryFilters = {
  from?: string;
  to?: string;
  roomId?: string;
  status?: StudyStatusFilter;
  tz?: string;
  page?: number;
  size?: number;
};

export const STATUS_META: Record<StudyStatusFilter, { label: string; tone: "all" | "completed" | "progress" | "cancelled" }> = {
  ALL: { label: "Tất cả", tone: "all" },
  COMPLETED: { label: "Hoàn thành", tone: "completed" },
  IN_PROGRESS: { label: "Đang học", tone: "progress" },
  CANCELLED: { label: "Đã hủy", tone: "cancelled" },
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isStudyStatus(value: unknown): value is StudySessionStatus {
  return value === "COMPLETED" || value === "IN_PROGRESS" || value === "CANCELLED";
}

export function isStudyStatusFilter(value: unknown): value is StudyStatusFilter {
  return value === "ALL" || isStudyStatus(value);
}

export function parseStudySessionItem(value: unknown): StudySessionHistoryItem {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu phiên học không hợp lệ.");
  }
  const item = value as StudySessionHistoryItem;
  if (
    !isUuid(item.id) ||
    !isUuid(item.roomId) ||
    typeof item.roomName !== "string" ||
    !item.roomName.trim() ||
    (item.roomTheme !== null && typeof item.roomTheme !== "string") ||
    !isStudyStatus(item.status) ||
    typeof item.startedAt !== "string" ||
    Number.isNaN(Date.parse(item.startedAt)) ||
    (item.endedAt !== null && (typeof item.endedAt !== "string" || Number.isNaN(Date.parse(item.endedAt)))) ||
    (item.durationMinutes !== null && (!Number.isInteger(item.durationMinutes) || item.durationMinutes < 0)) ||
    !Number.isInteger(item.xpEarned) ||
    item.xpEarned < 0
  ) {
    throw new Error("Dữ liệu phiên học không hợp lệ.");
  }

  return {
    id: item.id,
    roomId: item.roomId,
    roomName: item.roomName,
    roomTheme: item.roomTheme,
    status: item.status,
    startedAt: item.startedAt,
    endedAt: item.endedAt,
    durationMinutes: item.durationMinutes,
    xpEarned: item.xpEarned,
  };
}

export function parseStudyHistoryPage(value: unknown): StudySessionHistoryPage {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu lịch sử học không hợp lệ.");
  }
  const data = value as StudySessionHistoryPage;
  if (
    !Array.isArray(data.sessions) ||
    !Number.isInteger(data.page) ||
    data.page < 0 ||
    !Number.isInteger(data.size) ||
    data.size < 1 ||
    !Number.isInteger(data.totalElements) ||
    data.totalElements < 0 ||
    !Number.isInteger(data.totalPages) ||
    data.totalPages < 0
  ) {
    throw new Error("Dữ liệu lịch sử học không hợp lệ.");
  }

  return {
    sessions: data.sessions.map(parseStudySessionItem),
    page: data.page,
    size: data.size,
    totalElements: data.totalElements,
    totalPages: data.totalPages,
  };
}

export function getBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim() ? tz : DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getDatePresetRange(days: 7 | 30, now: Date = new Date()): { from: string; to: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));
  return {
    from: formatLocalIsoDate(start),
    to: formatLocalIsoDate(end),
  };
}

export function formatSessionDate(iso: string, timeZone: string = DEFAULT_TIMEZONE): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatSessionTimeRange(
  startedAt: string,
  endedAt: string | null,
  timeZone: string = DEFAULT_TIMEZONE,
): string {
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) return "—";
  const timeFmt = new Intl.DateTimeFormat("vi-VN", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const startText = timeFmt.format(start);
  if (!endedAt) return `${startText} – Đang diễn ra`;
  const end = new Date(endedAt);
  if (Number.isNaN(end.getTime())) return startText;
  return `${startText} – ${timeFmt.format(end)}`;
}

export function formatDuration(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} giờ` : `${hours}g ${rem}p`;
}
