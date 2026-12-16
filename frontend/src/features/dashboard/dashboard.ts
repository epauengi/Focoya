import { isIsoDate, isUuid } from "../history/history";

export type FavoriteRoomStat = {
  roomId: string;
  roomName: string;
  roomTheme: string | null;
  totalMinutes: number;
  completedSessions: number;
};

export type PeakHourStat = {
  hour: number;
  totalMinutes: number;
  completedSessions: number;
};

export type DashboardSummary = {
  timezone: string;
  todayMinutes: number;
  weekMinutes: number;
  totalMinutes: number;
  totalCompletedSessions: number;
  totalXp: number;
  level: number;
  levelTitle: string;
  currentLevelMinXp: number;
  nextLevelXp: number;
  xpToNextLevel: number;
  currentStreak: number;
  longestStreak: number;
  dailyGoalMinutes: number;
  dailyGoalReached: boolean;
  weeklyGoalMinutes: number;
  weeklyGoalReached: boolean;
  badgesCount: number;
  favoriteRoom: FavoriteRoomStat | null;
  peakHour: PeakHourStat | null;
};

export type DailyStudyStat = {
  date: string;
  totalMinutes: number;
  completedSessions: number;
  xpEarned: number;
};

export type DashboardStudyTime = {
  from: string;
  to: string;
  timezone: string;
  totalMinutes: number;
  completedSessions: number;
  totalXpEarned: number;
  daily: DailyStudyStat[];
  favoriteRoom: FavoriteRoomStat | null;
  peakHour: PeakHourStat | null;
};

export type HeatmapDay = {
  date: string;
  totalMinutes: number;
  completedSessions: number;
  intensity: 0 | 1 | 2 | 3 | 4;
};

export type DashboardHeatmap = {
  from: string;
  to: string;
  timezone: string;
  totalMinutes: number;
  activeDays: number;
  days: HeatmapDay[];
};

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  displayName: string;
  avatarKey: string | null;
  totalMinutes: number;
  completedSessions: number;
  level: number;
  levelTitle: string;
  currentStreak: number;
  currentUser: boolean;
};

export type WeeklyLeaderboard = {
  weekStart: string;
  weekEnd: string;
  timezone: string;
  entries: LeaderboardEntry[];
  currentUserEntry: LeaderboardEntry | null;
};

export type BadgeCatalogItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: string | null;
  conditionType: string;
  conditionValue: number;
};

export type UserBadgeItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: string | null;
  unlockedAt: string;
};

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseFavoriteRoom(value: unknown): FavoriteRoomStat | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object") throw new Error("Dữ liệu phòng yêu thích không hợp lệ.");
  const r = value as FavoriteRoomStat;
  if (
    !isUuid(r.roomId) ||
    typeof r.roomName !== "string" ||
    (r.roomTheme !== null && typeof r.roomTheme !== "string") ||
    !isNonNegativeInt(r.totalMinutes) ||
    !isNonNegativeInt(r.completedSessions)
  ) {
    throw new Error("Dữ liệu phòng yêu thích không hợp lệ.");
  }
  return r;
}

function parsePeakHour(value: unknown): PeakHourStat | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object") throw new Error("Dữ liệu khung giờ cao điểm không hợp lệ.");
  const p = value as PeakHourStat;
  if (
    !isNonNegativeInt(p.hour) ||
    p.hour > 23 ||
    !isNonNegativeInt(p.totalMinutes) ||
    !isNonNegativeInt(p.completedSessions)
  ) {
    throw new Error("Dữ liệu khung giờ cao điểm không hợp lệ.");
  }
  return p;
}

export function parseDashboardSummary(value: unknown): DashboardSummary {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu tổng quan Dashboard không hợp lệ.");
  }
  const s = value as DashboardSummary;
  if (
    typeof s.timezone !== "string" ||
    !isNonNegativeInt(s.todayMinutes) ||
    !isNonNegativeInt(s.weekMinutes) ||
    !isNonNegativeInt(s.totalMinutes) ||
    !isNonNegativeInt(s.totalCompletedSessions) ||
    !isNonNegativeInt(s.totalXp) ||
    !isNonNegativeInt(s.level) ||
    s.level < 1 ||
    typeof s.levelTitle !== "string" ||
    !isNonNegativeInt(s.currentLevelMinXp) ||
    !isNonNegativeInt(s.nextLevelXp) ||
    !isNonNegativeInt(s.xpToNextLevel) ||
    !isNonNegativeInt(s.currentStreak) ||
    !isNonNegativeInt(s.longestStreak) ||
    !isNonNegativeInt(s.dailyGoalMinutes) ||
    typeof s.dailyGoalReached !== "boolean" ||
    !isNonNegativeInt(s.weeklyGoalMinutes) ||
    typeof s.weeklyGoalReached !== "boolean" ||
    !isNonNegativeInt(s.badgesCount)
  ) {
    throw new Error("Dữ liệu tổng quan Dashboard không hợp lệ.");
  }

  return {
    ...s,
    favoriteRoom: parseFavoriteRoom(s.favoriteRoom),
    peakHour: parsePeakHour(s.peakHour),
  };
}

export function parseDashboardStudyTime(value: unknown): DashboardStudyTime {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu biểu đồ thời gian học không hợp lệ.");
  }
  const d = value as DashboardStudyTime;
  if (
    !isIsoDate(d.from) ||
    !isIsoDate(d.to) ||
    typeof d.timezone !== "string" ||
    !isNonNegativeInt(d.totalMinutes) ||
    !isNonNegativeInt(d.completedSessions) ||
    !isNonNegativeInt(d.totalXpEarned) ||
    !Array.isArray(d.daily)
  ) {
    throw new Error("Dữ liệu biểu đồ thời gian học không hợp lệ.");
  }

  const daily: DailyStudyStat[] = d.daily.map((item) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !isIsoDate(item.date) ||
      !isNonNegativeInt(item.totalMinutes) ||
      !isNonNegativeInt(item.completedSessions) ||
      !isNonNegativeInt(item.xpEarned)
    ) {
      throw new Error("Dữ liệu thống kê ngày không hợp lệ.");
    }
    return item;
  });

  return {
    from: d.from,
    to: d.to,
    timezone: d.timezone,
    totalMinutes: d.totalMinutes,
    completedSessions: d.completedSessions,
    totalXpEarned: d.totalXpEarned,
    daily,
    favoriteRoom: parseFavoriteRoom(d.favoriteRoom),
    peakHour: parsePeakHour(d.peakHour),
  };
}

export function parseDashboardHeatmap(value: unknown): DashboardHeatmap {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu heatmap không hợp lệ.");
  }
  const h = value as DashboardHeatmap;
  if (
    !isIsoDate(h.from) ||
    !isIsoDate(h.to) ||
    typeof h.timezone !== "string" ||
    !isNonNegativeInt(h.totalMinutes) ||
    !isNonNegativeInt(h.activeDays) ||
    !Array.isArray(h.days)
  ) {
    throw new Error("Dữ liệu heatmap không hợp lệ.");
  }

  const days: HeatmapDay[] = h.days.map((item) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !isIsoDate(item.date) ||
      !isNonNegativeInt(item.totalMinutes) ||
      !isNonNegativeInt(item.completedSessions) ||
      !isNonNegativeInt(item.intensity) ||
      item.intensity > 4
    ) {
      throw new Error("Dữ liệu ô ngày heatmap không hợp lệ.");
    }
    return item as HeatmapDay;
  });

  return { ...h, days };
}

function parseLeaderboardEntry(value: unknown): LeaderboardEntry {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu bảng xếp hạng không hợp lệ.");
  }
  const e = value as LeaderboardEntry;
  if (
    !isNonNegativeInt(e.rank) ||
    e.rank < 1 ||
    !isUuid(e.userId) ||
    typeof e.displayName !== "string" ||
    (e.avatarKey !== null && typeof e.avatarKey !== "string") ||
    !isNonNegativeInt(e.totalMinutes) ||
    !isNonNegativeInt(e.completedSessions) ||
    !isNonNegativeInt(e.level) ||
    e.level < 1 ||
    typeof e.levelTitle !== "string" ||
    !isNonNegativeInt(e.currentStreak) ||
    typeof e.currentUser !== "boolean"
  ) {
    throw new Error("Dữ liệu bảng xếp hạng không hợp lệ.");
  }
  return e;
}

export function parseWeeklyLeaderboard(value: unknown): WeeklyLeaderboard {
  if (typeof value !== "object" || value === null) {
    throw new Error("Dữ liệu bảng xếp hạng tuần không hợp lệ.");
  }
  const lb = value as WeeklyLeaderboard;
  if (
    !isIsoDate(lb.weekStart) ||
    !isIsoDate(lb.weekEnd) ||
    typeof lb.timezone !== "string" ||
    !Array.isArray(lb.entries)
  ) {
    throw new Error("Dữ liệu bảng xếp hạng tuần không hợp lệ.");
  }
  return {
    weekStart: lb.weekStart,
    weekEnd: lb.weekEnd,
    timezone: lb.timezone,
    entries: lb.entries.map(parseLeaderboardEntry),
    currentUserEntry:
      lb.currentUserEntry === null || lb.currentUserEntry === undefined
        ? null
        : parseLeaderboardEntry(lb.currentUserEntry),
  };
}

export function parseBadgeCatalog(value: unknown): BadgeCatalogItem[] {
  if (typeof value !== "object" || value === null || !Array.isArray((value as { badges?: unknown }).badges)) {
    throw new Error("Danh sách huy hiệu không hợp lệ.");
  }
  return (value as { badges: unknown[] }).badges.map((item) => {
    if (typeof item !== "object" || item === null) throw new Error("Dữ liệu huy hiệu không hợp lệ.");
    const b = item as BadgeCatalogItem;
    if (
      !isUuid(b.id) ||
      typeof b.code !== "string" ||
      typeof b.name !== "string" ||
      (b.description !== null && typeof b.description !== "string") ||
      (b.iconKey !== null && typeof b.iconKey !== "string") ||
      typeof b.conditionType !== "string" ||
      !isNonNegativeInt(b.conditionValue)
    ) {
      throw new Error("Dữ liệu huy hiệu không hợp lệ.");
    }
    return b;
  });
}

export function parseUserBadges(value: unknown): UserBadgeItem[] {
  if (typeof value !== "object" || value === null || !Array.isArray((value as { badges?: unknown }).badges)) {
    throw new Error("Danh sách huy hiệu cá nhân không hợp lệ.");
  }
  return (value as { badges: unknown[] }).badges.map((item) => {
    if (typeof item !== "object" || item === null) throw new Error("Dữ liệu huy hiệu cá nhân không hợp lệ.");
    const b = item as UserBadgeItem;
    if (
      !isUuid(b.id) ||
      typeof b.code !== "string" ||
      typeof b.name !== "string" ||
      (b.description !== null && typeof b.description !== "string") ||
      (b.iconKey !== null && typeof b.iconKey !== "string") ||
      typeof b.unlockedAt !== "string" ||
      Number.isNaN(Date.parse(b.unlockedAt))
    ) {
      throw new Error("Dữ liệu huy hiệu cá nhân không hợp lệ.");
    }
    return b;
  });
}

export function formatShortDate(isoDate: string): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const [, month, day] = isoDate.split("-");
  return `${day}/${month}`;
}

export function formatHourRange(hour: number): string {
  const start = String(hour).padStart(2, "0");
  const end = String((hour + 1) % 24).padStart(2, "0");
  return `${start}:00 – ${end}:00`;
}

export function computeProgressPercent(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((current / target) * 100)));
}

export type HeatmapMonthLabel = {
  colIndex: number;
  label: string;
};

export type HeatmapCalendarData = {
  weeks: Array<Array<HeatmapDay | null>>;
  monthLabels: HeatmapMonthLabel[];
};

// Sắp xếp danh sách ngày thành các cột tuần (CN=0..T7=6) giống GitHub Contribution Graph,
// kèm vị trí mốc tháng ở hàng trên cùng (tránh chồng chữ giữa 2 tháng sát nhau).
export function buildHeatmapCalendar(days: HeatmapDay[]): HeatmapCalendarData {
  if (days.length === 0) {
    return { weeks: [], monthLabels: [] };
  }

  const [firstY, firstM, firstD] = days[0].date.split("-").map(Number);
  const startDow = new Date(Date.UTC(firstY, firstM - 1, firstD)).getUTCDay(); // 0 = CN .. 6 = T7

  const flatCells: Array<HeatmapDay | null> = [];
  for (let i = 0; i < startDow; i++) {
    flatCells.push(null);
  }
  for (const day of days) {
    flatCells.push(day);
  }
  while (flatCells.length % 7 !== 0) {
    flatCells.push(null);
  }

  const weeks: Array<Array<HeatmapDay | null>> = [];
  for (let i = 0; i < flatCells.length; i += 7) {
    weeks.push(flatCells.slice(i, i + 7));
  }

const MONTH_SHORT_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

  const monthLabels: HeatmapMonthLabel[] = [];
  let lastMonth = -1;
  let lastLabelCol = -10;

  for (let col = 0; col < weeks.length; col++) {
    const firstRealDay = weeks[col].find((cell) => cell !== null);
    if (!firstRealDay) continue;
    const month = Number(firstRealDay.date.split("-")[1]);
    if (month !== lastMonth) {
      // Nếu cột đầu quá sát tháng kế tiếp (< 2 cột) thì bỏ qua nhãn cũ để khỏi đè chữ.
      if (col - lastLabelCol < 2 && monthLabels.length > 0) {
        monthLabels.pop();
      }
      monthLabels.push({ colIndex: col, label: MONTH_SHORT_NAMES[month - 1] ?? `M${month}` });
      lastMonth = month;
      lastLabelCol = col;
    }
  }

  return { weeks, monthLabels };
}
