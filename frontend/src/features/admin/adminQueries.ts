import { queryOptions } from "@tanstack/react-query";
import { adminApi } from "./adminApi";

export const adminKeys = {
  all: ["admin"] as const,
  overview: (days: number) => ["admin", "overview", days] as const,
  users: (params: Record<string, unknown>) => ["admin", "users", params] as const,
  userDetail: (userId: string) => ["admin", "user-detail", userId] as const,
  rooms: (params: Record<string, unknown>) => ["admin", "rooms", params] as const,
  roomLive: (roomId: string) => ["admin", "room-live", roomId] as const,
  wishes: (params: Record<string, unknown>) => ["admin", "wishes", params] as const,
  shop: (params: Record<string, unknown>) => ["admin", "shop", params] as const,
  badges: () => ["admin", "badges"] as const,
  sessions: (params: Record<string, unknown>) => ["admin", "sessions", params] as const,
  liveGames: () => ["admin", "games-live"] as const,
  gameCatalog: () => ["admin", "games-catalog"] as const,
  media: () => ["admin", "media"] as const,
  audit: (params: Record<string, unknown>) => ["admin", "audit", params] as const,
};

export const adminOverviewQuery = (days: number) =>
  queryOptions({
    queryKey: adminKeys.overview(days),
    queryFn: ({ signal }) => adminApi.getOverview(days, signal),
    refetchInterval: 20_000,
    staleTime: 10_000,
  });

export const adminFormat = {
  dateTime(iso: string | null | undefined) {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  },
  shortDate(dateStr: string) {
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}`;
  },
  number(val: number | null | undefined) {
    return new Intl.NumberFormat("vi-VN").format(val ?? 0);
  },
  hours(minutes: number) {
    if (minutes < 60) return `${minutes} phút`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? `${h} giờ` : `${h}g ${m}p`;
  },
};
