import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "../../auth/session";
import {
  DEFAULT_HISTORY_PAGE_SIZE,
  getBrowserTimeZone,
  isIsoDate,
  isStudyStatus,
  isUuid,
  parseStudyHistoryPage,
  type StudyHistoryFilters,
  type StudySessionStatus,
} from "./history";

export type NormalizedHistoryFilters = {
  from: string;
  to: string;
  roomId: string;
  status: StudySessionStatus | "";
  tz: string;
  page: number;
  size: number;
};

export function normalizeHistoryFilters(filters: StudyHistoryFilters = {}): NormalizedHistoryFilters {
  const from = isIsoDate(filters.from) ? filters.from : "";
  const to = isIsoDate(filters.to) ? filters.to : "";
  const roomId = isUuid(filters.roomId) ? filters.roomId : "";
  const status = isStudyStatus(filters.status) ? filters.status : "";
  const tz = typeof filters.tz === "string" && filters.tz.trim() ? filters.tz.trim() : getBrowserTimeZone();
  const page = Number.isInteger(filters.page) && (filters.page as number) >= 0 ? (filters.page as number) : 0;
  const rawSize = Number.isInteger(filters.size) ? (filters.size as number) : DEFAULT_HISTORY_PAGE_SIZE;
  const size = Math.min(100, Math.max(1, rawSize));

  return { from, to, roomId, status, tz, page, size };
}

export function buildHistoryPath(filters: NormalizedHistoryFilters): string {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.roomId) params.set("roomId", filters.roomId);
  if (filters.status) params.set("status", filters.status);
  if (filters.tz) params.set("tz", filters.tz);
  params.set("page", String(filters.page));
  params.set("size", String(filters.size));
  return `/study-sessions?${params.toString()}`;
}

export const historyKeys = {
  all: ["study-history"] as const,
  list: (filters: NormalizedHistoryFilters) => ["study-history", "list", filters] as const,
};

export function studyHistoryQuery(filters: StudyHistoryFilters = {}) {
  const normalized = normalizeHistoryFilters(filters);
  return queryOptions({
    queryKey: historyKeys.list(normalized),
    queryFn: async ({ signal }) => {
      const response = await apiRequest(buildHistoryPath(normalized), { signal });
      const data: unknown = await response.json();
      return parseStudyHistoryPage(data);
    },
  });
}
