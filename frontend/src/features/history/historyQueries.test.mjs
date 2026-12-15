import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import fs from "node:fs";
import { URL } from "node:url";
import ts from "typescript";
import { QueryClient } from "@tanstack/react-query";

const historyTsSource = fs.readFileSync(new URL("./history.ts", import.meta.url), "utf8");
const transpiledHistory = ts.transpileModule(historyTsSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ESNext,
  },
}).outputText;
const historyDataUrl = `data:text/javascript;base64,${Buffer.from(transpiledHistory).toString("base64")}`;
const historyModule = await import(historyDataUrl);

const sessionStubSource = `
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest(path, init) {
  if (!globalThis.__HISTORY_QUERIES_TEST_API_REQUEST__) {
    throw new Error(\`Unexpected apiRequest call: \${path}\`);
  }
  return globalThis.__HISTORY_QUERIES_TEST_API_REQUEST__(path, init);
}
`;
const sessionStubDataUrl = `data:text/javascript;base64,${Buffer.from(sessionStubSource).toString("base64")}`;
const { ApiError } = await import(sessionStubDataUrl);

const reactQueryUrl = import.meta.resolve("@tanstack/react-query");
const historyQueriesTsSource = fs.readFileSync(new URL("./historyQueries.ts", import.meta.url), "utf8");
let transpiledHistoryQueries = ts.transpileModule(historyQueriesTsSource, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ESNext,
  },
}).outputText;

transpiledHistoryQueries = transpiledHistoryQueries
  .replace(/(from\s+["'])@tanstack\/react-query(["'])/g, `$1${reactQueryUrl}$2`)
  .replace(/(from\s+["'])\.\.\/\.\.\/auth\/session(["'])/g, `$1${sessionStubDataUrl}$2`)
  .replace(/(from\s+["'])\.\/history(["'])/g, `$1${historyDataUrl}$2`);

const historyQueriesDataUrl = `data:text/javascript;base64,${Buffer.from(transpiledHistoryQueries).toString("base64")}`;
const queriesModule = await import(historyQueriesDataUrl);

const VALID_SESSION_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const VALID_ROOM_ID = "c9b2e04f-6d27-4402-9993-2fb53bf1cf02";

const SAMPLE_PAGE = {
  sessions: [
    {
      id: VALID_SESSION_ID,
      roomId: VALID_ROOM_ID,
      roomName: "Rainy Paris Café",
      roomTheme: "Café",
      status: "COMPLETED",
      startedAt: "2026-10-25T17:30:00Z",
      endedAt: "2026-10-25T17:55:00Z",
      durationMinutes: 25,
      xpEarned: 10,
    },
  ],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 1,
};

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

describe("history helpers & parsers", () => {
  it("parses valid history page including IN_PROGRESS nullable fields", () => {
    const parsed = historyModule.parseStudyHistoryPage({
      ...SAMPLE_PAGE,
      sessions: [
        {
          ...SAMPLE_PAGE.sessions[0],
          roomTheme: null,
          status: "IN_PROGRESS",
          endedAt: null,
          durationMinutes: null,
          xpEarned: 0,
        },
      ],
    });
    assert.equal(parsed.sessions.length, 1);
    assert.equal(parsed.sessions[0].endedAt, null);
    assert.equal(parsed.sessions[0].durationMinutes, null);
  });

  it("rejects malformed session payloads", () => {
    assert.throws(() => historyModule.parseStudyHistoryPage(null));
    assert.throws(() =>
      historyModule.parseStudyHistoryPage({
        ...SAMPLE_PAGE,
        sessions: [{ ...SAMPLE_PAGE.sessions[0], id: "not-a-uuid" }],
      }),
    );
    assert.throws(() =>
      historyModule.parseStudyHistoryPage({
        ...SAMPLE_PAGE,
        sessions: [{ ...SAMPLE_PAGE.sessions[0], status: "PAUSED" }],
      }),
    );
  });

  it("formats duration, dates, time ranges and presets accurately", () => {
    assert.equal(historyModule.formatDuration(null), "—");
    assert.equal(historyModule.formatDuration(25), "25 phút");
    assert.equal(historyModule.formatDuration(60), "1 giờ");
    assert.equal(historyModule.formatDuration(75), "1g 15p");

    // 2026-10-25T17:30:00Z = 26/10/2026 00:30 ở Asia/Ho_Chi_Minh
    assert.equal(
      historyModule.formatSessionDate("2026-10-25T17:30:00Z", "Asia/Ho_Chi_Minh"),
      "26/10/2026",
    );
    assert.equal(
      historyModule.formatSessionTimeRange("2026-10-25T17:30:00Z", "2026-10-25T17:55:00Z", "Asia/Ho_Chi_Minh"),
      "00:30 – 00:55",
    );
    assert.equal(
      historyModule.formatSessionTimeRange("2026-10-25T17:30:00Z", null, "Asia/Ho_Chi_Minh"),
      "00:30 – Đang diễn ra",
    );

    const preset7 = historyModule.getDatePresetRange(7, new Date(2026, 9, 26));
    assert.deepEqual(preset7, { from: "2026-10-20", to: "2026-10-26" });
  });
});

describe("studyHistoryQuery", () => {
  beforeEach(() => {
    globalThis.__HISTORY_QUERIES_TEST_API_REQUEST__ = undefined;
  });

  it("normalizes filters and builds query string cleanly", () => {
    const normalized = queriesModule.normalizeHistoryFilters({
      from: "2026-10-20",
      to: "invalid-date",
      roomId: "not-a-uuid",
      status: "ALL",
      tz: "Asia/Ho_Chi_Minh",
      page: -3,
      size: 500,
    });
    assert.deepEqual(normalized, {
      from: "2026-10-20",
      to: "",
      roomId: "",
      status: "",
      tz: "Asia/Ho_Chi_Minh",
      page: 0,
      size: 100,
    });

    const path = queriesModule.buildHistoryPath({
      from: "2026-10-20",
      to: "2026-10-26",
      roomId: VALID_ROOM_ID,
      status: "COMPLETED",
      tz: "Asia/Ho_Chi_Minh",
      page: 1,
      size: 10,
    });
    assert.equal(
      path,
      `/study-sessions?from=2026-10-20&to=2026-10-26&roomId=${VALID_ROOM_ID}&status=COMPLETED&tz=Asia%2FHo_Chi_Minh&page=1&size=10`,
    );
  });

  it("fetches and parses study history via QueryClient", async () => {
    let calledPath = "";
    let receivedSignal = null;
    globalThis.__HISTORY_QUERIES_TEST_API_REQUEST__ = async (path, init) => {
      calledPath = path;
      receivedSignal = init?.signal ?? null;
      return jsonResponse(SAMPLE_PAGE);
    };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const result = await client.fetchQuery(
      queriesModule.studyHistoryQuery({
        from: "2026-10-20",
        to: "2026-10-26",
        status: "COMPLETED",
        tz: "Asia/Ho_Chi_Minh",
        page: 0,
        size: 10,
      }),
    );

    assert.equal(
      calledPath,
      "/study-sessions?from=2026-10-20&to=2026-10-26&status=COMPLETED&tz=Asia%2FHo_Chi_Minh&page=0&size=10",
    );
    assert.ok(receivedSignal instanceof AbortSignal);
    assert.equal(result.totalElements, 1);
    assert.equal(result.sessions[0].roomName, "Rainy Paris Café");
  });

  it("propagates ApiError on failed request", async () => {
    globalThis.__HISTORY_QUERIES_TEST_API_REQUEST__ = async () => {
      throw new ApiError(401, "Bạn chưa đăng nhập");
    };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await assert.rejects(
      () => client.fetchQuery(queriesModule.studyHistoryQuery({ tz: "UTC" })),
      (err) => err instanceof ApiError && err.status === 401,
    );
  });
});
