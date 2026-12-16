import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import fs from "node:fs";
import { URL } from "node:url";
import ts from "typescript";
import { QueryClient } from "@tanstack/react-query";

const historyTsSource = fs.readFileSync(new URL("../history/history.ts", import.meta.url), "utf8");
const transpiledHistory = ts.transpileModule(historyTsSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText;
const historyDataUrl = `data:text/javascript;base64,${Buffer.from(transpiledHistory).toString("base64")}`;

const dashboardTsSource = fs.readFileSync(new URL("./dashboard.ts", import.meta.url), "utf8");
const transpiledDashboard = ts.transpileModule(dashboardTsSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText.replace(/(from\s+["'])\.\.\/history\/history(["'])/g, `$1${historyDataUrl}$2`);
const dashboardDataUrl = `data:text/javascript;base64,${Buffer.from(transpiledDashboard).toString("base64")}`;
const dashboardModule = await import(dashboardDataUrl);

const sessionStubSource = `
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
export async function apiRequest(path, init) {
  if (!globalThis.__DASHBOARD_TEST_API__) {
    throw new Error(\`Unexpected apiRequest call: \${path}\`);
  }
  return globalThis.__DASHBOARD_TEST_API__(path, init);
}
`;
const sessionStubDataUrl = `data:text/javascript;base64,${Buffer.from(sessionStubSource).toString("base64")}`;
const reactQueryUrl = import.meta.resolve("@tanstack/react-query");

const queriesSource = fs.readFileSync(new URL("./dashboardQueries.ts", import.meta.url), "utf8");
const transpiledQueries = ts.transpileModule(queriesSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText
  .replace(/(from\s+["'])@tanstack\/react-query(["'])/g, `$1${reactQueryUrl}$2`)
  .replace(/(from\s+["'])\.\.\/\.\.\/auth\/session(["'])/g, `$1${sessionStubDataUrl}$2`)
  .replace(/(from\s+["'])\.\.\/history\/history(["'])/g, `$1${historyDataUrl}$2`)
  .replace(/(from\s+["'])\.\/dashboard(["'])/g, `$1${dashboardDataUrl}$2`);

const queriesDataUrl = `data:text/javascript;base64,${Buffer.from(transpiledQueries).toString("base64")}`;
const queriesModule = await import(queriesDataUrl);

const VALID_UUID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

describe("dashboard parsers & formatters", () => {
  it("parses valid summary, heatmap, leaderboard and badges", () => {
    const summary = dashboardModule.parseDashboardSummary({
      timezone: "Asia/Ho_Chi_Minh",
      todayMinutes: 60,
      weekMinutes: 300,
      totalMinutes: 900,
      totalCompletedSessions: 36,
      totalXp: 420,
      level: 3,
      levelTitle: "Focus Pro",
      currentLevelMinXp: 400,
      nextLevelXp: 900,
      xpToNextLevel: 480,
      currentStreak: 4,
      longestStreak: 7,
      dailyGoalMinutes: 60,
      dailyGoalReached: true,
      weeklyGoalMinutes: 420,
      weeklyGoalReached: false,
      badgesCount: 2,
      favoriteRoom: null,
      peakHour: { hour: 21, totalMinutes: 150, completedSessions: 6 },
    });
    assert.equal(summary.level, 3);
    assert.equal(summary.peakHour.hour, 21);

    const heatmap = dashboardModule.parseDashboardHeatmap({
      from: "2026-10-20",
      to: "2026-10-26",
      timezone: "Asia/Ho_Chi_Minh",
      totalMinutes: 120,
      activeDays: 2,
      days: [{ date: "2026-10-26", totalMinutes: 120, completedSessions: 4, intensity: 4 }],
    });
    assert.equal(heatmap.days[0].intensity, 4);

    const lb = dashboardModule.parseWeeklyLeaderboard({
      weekStart: "2026-10-26",
      weekEnd: "2026-11-01",
      timezone: "Asia/Ho_Chi_Minh",
      entries: [
        {
          rank: 1,
          userId: VALID_UUID,
          displayName: "Tiên",
          avatarKey: null,
          totalMinutes: 250,
          completedSessions: 10,
          level: 3,
          levelTitle: "Focus Pro",
          currentStreak: 5,
          currentUser: true,
        },
      ],
      currentUserEntry: null,
    });
    assert.equal(lb.entries[0].rank, 1);
    assert.equal(lb.entries[0].currentUser, true);
  });

  it("rejects out-of-range heatmap intensity or invalid payload", () => {
    assert.throws(() =>
      dashboardModule.parseDashboardHeatmap({
        from: "2026-10-20",
        to: "2026-10-26",
        timezone: "UTC",
        totalMinutes: 0,
        activeDays: 0,
        days: [{ date: "2026-10-26", totalMinutes: 10, completedSessions: 1, intensity: 5 }],
      }),
    );
    assert.throws(() => dashboardModule.parseDashboardSummary(null));
  });

  it("formats short dates, hour ranges and progress percentages", () => {
    assert.equal(dashboardModule.formatShortDate("2026-10-26"), "26/10");
    assert.equal(dashboardModule.formatHourRange(23), "23:00 – 00:00");
    assert.equal(dashboardModule.computeProgressPercent(30, 60), 50);
    assert.equal(dashboardModule.computeProgressPercent(120, 60), 100);
    assert.equal(dashboardModule.computeProgressPercent(10, 0), 0);
  });
});

describe("dashboardQueries", () => {
  beforeEach(() => {
    globalThis.__DASHBOARD_TEST_API__ = undefined;
  });

  it("fetches study time, heatmap, leaderboard and updates daily goal", async () => {
    const calls = [];
    globalThis.__DASHBOARD_TEST_API__ = async (path, init) => {
      calls.push({ path, method: init?.method ?? "GET" });
      if (path.startsWith("/dashboard/study-time")) {
        return jsonResponse({
          from: "2026-10-20",
          to: "2026-10-26",
          timezone: "UTC",
          totalMinutes: 50,
          completedSessions: 2,
          totalXpEarned: 50,
          daily: [{ date: "2026-10-26", totalMinutes: 50, completedSessions: 2, xpEarned: 50 }],
          favoriteRoom: null,
          peakHour: null,
        });
      }
      if (path.startsWith("/leaderboard/weekly")) {
        return jsonResponse({
          weekStart: "2026-10-26",
          weekEnd: "2026-11-01",
          timezone: "UTC",
          entries: [],
          currentUserEntry: null,
        });
      }
      if (path === "/gamification/me/goal") {
        return jsonResponse({ dailyGoalMinutes: 90 });
      }
      throw new Error(`Unexpected path: ${path}`);
    };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const studyTime = await client.fetchQuery(queriesModule.dashboardStudyTimeQuery(14, "UTC"));
    const lb = await client.fetchQuery(queriesModule.weeklyLeaderboardQuery(10, "UTC"));
    const goal = await queriesModule.updateDailyGoal(90);

    assert.equal(studyTime.totalMinutes, 50);
    assert.equal(lb.entries.length, 0);
    assert.equal(goal.dailyGoalMinutes, 90);
    assert.deepEqual(calls, [
      { path: "/dashboard/study-time?days=14&tz=UTC", method: "GET" },
      { path: "/leaderboard/weekly?limit=10&tz=UTC", method: "GET" },
      { path: "/gamification/me/goal", method: "PATCH" },
    ]);
  });
});
