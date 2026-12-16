import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "../../auth/session";
import { getBrowserTimeZone, parseStudyHistoryPage } from "../history/history";
import {
  parseBadgeCatalog,
  parseDashboardHeatmap,
  parseDashboardStudyTime,
  parseDashboardSummary,
  parseUserBadges,
  parseWeeklyLeaderboard,
} from "./dashboard";

function resolveTz(tz?: string): string {
  return typeof tz === "string" && tz.trim() ? tz.trim() : getBrowserTimeZone();
}

export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: (tz: string) => ["dashboard", "summary", tz] as const,
  studyTime: (days: number, tz: string) => ["dashboard", "study-time", { days, tz }] as const,
  heatmap: (days: number, tz: string) => ["dashboard", "heatmap", { days, tz }] as const,
  recentSessions: (limit: number, tz: string) => ["dashboard", "recent-sessions", { limit, tz }] as const,
  leaderboard: (limit: number, tz: string) => ["leaderboard", "weekly", { limit, tz }] as const,
  badgesCatalog: ["badges", "catalog"] as const,
  myBadges: ["badges", "me"] as const,
};

export function dashboardSummaryQuery(tz?: string) {
  const timeZone = resolveTz(tz);
  return queryOptions({
    queryKey: dashboardKeys.summary(timeZone),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ tz: timeZone });
      const res = await apiRequest(`/dashboard/summary?${params.toString()}`, { signal });
      return parseDashboardSummary(await res.json());
    },
  });
}

export function dashboardStudyTimeQuery(days: 7 | 14 | 30 = 7, tz?: string) {
  const timeZone = resolveTz(tz);
  return queryOptions({
    queryKey: dashboardKeys.studyTime(days, timeZone),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ days: String(days), tz: timeZone });
      const res = await apiRequest(`/dashboard/study-time?${params.toString()}`, { signal });
      return parseDashboardStudyTime(await res.json());
    },
  });
}

export function dashboardHeatmapQuery(days = 90, tz?: string) {
  const safeDays = Math.min(365, Math.max(7, Math.trunc(days)));
  const timeZone = resolveTz(tz);
  return queryOptions({
    queryKey: dashboardKeys.heatmap(safeDays, timeZone),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ days: String(safeDays), tz: timeZone });
      const res = await apiRequest(`/dashboard/heatmap?${params.toString()}`, { signal });
      return parseDashboardHeatmap(await res.json());
    },
  });
}

export function dashboardRecentSessionsQuery(limit = 5, tz?: string) {
  const safeLimit = Math.min(20, Math.max(1, Math.trunc(limit)));
  const timeZone = resolveTz(tz);
  return queryOptions({
    queryKey: dashboardKeys.recentSessions(safeLimit, timeZone),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: String(safeLimit), tz: timeZone });
      const res = await apiRequest(`/dashboard/recent-sessions?${params.toString()}`, { signal });
      return parseStudyHistoryPage(await res.json());
    },
  });
}

export function weeklyLeaderboardQuery(limit = 20, tz?: string) {
  const safeLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const timeZone = resolveTz(tz);
  return queryOptions({
    queryKey: dashboardKeys.leaderboard(safeLimit, timeZone),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: String(safeLimit), tz: timeZone });
      const res = await apiRequest(`/leaderboard/weekly?${params.toString()}`, { signal });
      return parseWeeklyLeaderboard(await res.json());
    },
  });
}

export function badgesCatalogQuery() {
  return queryOptions({
    queryKey: dashboardKeys.badgesCatalog,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const res = await apiRequest("/badges", { signal });
      return parseBadgeCatalog(await res.json());
    },
  });
}

export function myBadgesQuery() {
  return queryOptions({
    queryKey: dashboardKeys.myBadges,
    queryFn: async ({ signal }) => {
      const res = await apiRequest("/users/me/badges", { signal });
      return parseUserBadges(await res.json());
    },
  });
}

export async function updateDailyGoal(dailyGoalMinutes: number): Promise<{ dailyGoalMinutes: number }> {
  const res = await apiRequest("/gamification/me/goal", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dailyGoalMinutes }),
  });
  const data: unknown = await res.json();
  if (
    typeof data !== "object" ||
    data === null ||
    typeof (data as { dailyGoalMinutes?: unknown }).dailyGoalMinutes !== "number"
  ) {
    throw new Error("Phản hồi cập nhật mục tiêu không hợp lệ.");
  }
  return { dailyGoalMinutes: (data as { dailyGoalMinutes: number }).dailyGoalMinutes };
}
