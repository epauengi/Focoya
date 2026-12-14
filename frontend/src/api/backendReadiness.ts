import { ApiError, ApiNetworkError, ApiResponseError, ApiTimeoutError, apiFetchJson } from "../auth/session";
export type BackendReadinessSnapshot = {
  status: "idle" | "checking" | "slow" | "ready" | "unavailable";
};
const DEADLINE_MS = 90000;
const SLOW_AFTER_MS = 8000;
const READY_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 16;
let snapshot: BackendReadinessSnapshot = { status: "idle" };
let readyAt = 0;
let pending: Promise<boolean> | null = null;
const listeners = new Set<(snapshot: BackendReadinessSnapshot) => void>();
function publish(status: BackendReadinessSnapshot["status"]) {
  if (snapshot.status === status)
    return;
  snapshot = { status };
  listeners.forEach((listener) => listener(snapshot));
}
export function getBackendReadiness(): BackendReadinessSnapshot {
  return snapshot;
}
export function subscribeBackendReadiness(listener: (snapshot: BackendReadinessSnapshot) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function isBackendReadinessFresh(): boolean {
  return snapshot.status === "ready" && Date.now() - readyAt < READY_TTL_MS;
}
function isRoomList(value: unknown): boolean {
  const isRoom = (room: unknown) => {
    if (typeof room !== "object" || room === null)
      return false;
    const item = room as Record<string, unknown>;
    return typeof item.id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id) &&
      typeof item.name === "string" && item.name.trim().length > 0 && typeof item.theme === "string" &&
      (item.description === null || typeof item.description === "string") &&
      Number.isInteger(item.online) && (item.online as number) >= 0 &&
      Number.isInteger(item.maxSlots) && (item.maxSlots as number) >= 1 &&
      typeof item.image === "string" && (item.visibility === "PUBLIC" || item.visibility === "PRIVATE") &&
      (item.inviteCode === null || typeof item.inviteCode === "string");
  };
  return Array.isArray(value) && value.every(isRoom);
}
function retryable(error: unknown): boolean {
  return error instanceof ApiNetworkError || error instanceof ApiTimeoutError ||
    error instanceof ApiResponseError && error.startupHtml ||
    error instanceof ApiError && (error.status >= 500 || error.status === 408 || error.status === 429);
}
function startReadiness(): Promise<boolean> {
  publish("checking");
  const startedAt = Date.now();
  const slowTimer = setTimeout(() => {
    if (pending)
      publish("slow");
  }, SLOW_AFTER_MS);
  const operation = (async () => {
    let delay = 500;
    try {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const remaining = DEADLINE_MS - (Date.now() - startedAt);
        if (remaining <= 0)
          break;
        try {
          const result = await apiFetchJson("/rooms", { timeoutMs: remaining });
          if (!isRoomList(result))
            break;
          readyAt = Date.now();
          publish("ready");
          return true;
        }
        catch (error) {
          if (!retryable(error) || attempt + 1 >= MAX_ATTEMPTS)
            break;
        }
        const wait = Math.min(delay, DEADLINE_MS - (Date.now() - startedAt));
        if (wait <= 0)
          break;
        await new Promise((resolve) => setTimeout(resolve, wait));
        delay = Math.min(delay * 2, 8000);
      }
      publish("unavailable");
      return false;
    }
    finally {
      clearTimeout(slowTimer);
      pending = null;
    }
  })();
  pending = operation;
  return operation;
}
export function ensureBackendReady(): Promise<boolean> {
  if (pending)
    return pending;
  if (isBackendReadinessFresh())
    return Promise.resolve(true);
  if (snapshot.status === "unavailable")
    return Promise.resolve(false);
  return startReadiness();
}
export function retryBackendReadiness(): Promise<boolean> {
  if (pending)
    return pending;
  if (isBackendReadinessFresh())
    return Promise.resolve(true);
  return startReadiness();
}
