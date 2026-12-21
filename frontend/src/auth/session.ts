export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  avatarKey: string | null;
  role: string;
};

type AuthResponse = { accessToken: string; refreshToken: string; user: AuthUser };
type AuthState = { status: "loading" | "authenticated" | "anonymous" | "error"; user: AuthUser | null; error: string };
const STORAGE_KEY = "focoya-refresh-token";
const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL?.replace(/\/$/, "");
const DEFAULT_REQUEST_TIMEOUT_MS = 15000;
const AUTH_REQUEST_TIMEOUT_MS = 90000;
let state: AuthState = { status: "loading", user: null, error: "" };
let accessToken = "";
let expiresAt = 0;
let generation = 0;
let refreshPending: Promise<void> | null = null;
const listeners = new Set<() => void>();

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export class ApiTimeoutError extends Error {
  constructor() {
    super("Máy chủ phản hồi quá lâu. Vui lòng thử lại.");
    this.name = "ApiTimeoutError";
  }
}
export class ApiNetworkError extends Error {
  constructor() {
    super("Không thể kết nối máy chủ. Vui lòng thử lại.");
    this.name = "ApiNetworkError";
  }
}
export class ApiResponseError extends Error {
  constructor(public startupHtml: boolean) {
    super("Phản hồi máy chủ không hợp lệ.");
    this.name = "ApiResponseError";
  }
}
export const getSession = () => state;
export const getSessionGeneration = () => generation;
export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function updateSessionAvatarKey(avatarKey: string | null) {
  if (state.status !== "authenticated" || !state.user) return;
  if (state.user.avatarKey === avatarKey) return;
  publish({ ...state, user: { ...state.user, avatarKey } });
}

function publish(next: AuthState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function logout() {
  generation++;
  accessToken = "";
  expiresAt = 0;
  refreshPending = null;
  localStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem("focoya-demo-session");
  publish({ status: "anonymous", user: null, error: "" });
}

export type ApiRequestInit = RequestInit & {
  timeoutMs?: number;
};
async function fetchWithTimeout(path: string, init: ApiRequestInit) {
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Đường dẫn API không hợp lệ.");
  if (!API_BASE_URL)
    throw new Error("Chưa cấu hình VITE_API_BASE_URL.");
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, ...requestInit } = init;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0)
    throw new RangeError("timeoutMs phải lớn hơn 0.");
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestInit,
      signal: requestInit.signal ? AbortSignal.any([requestInit.signal, timeoutSignal]) : timeoutSignal,
    });
  }
  catch (error) {
    if (requestInit.signal?.aborted)
      throw requestInit.signal.reason ?? error;
    if (timeoutSignal.aborted)
      throw new ApiTimeoutError();
    throw new ApiNetworkError();
  }
  if (!response.ok) {
    let body: {
      message?: unknown;
    } | null;
    try {
      body = await response.json();
    }
    catch (error) {
      if (requestInit.signal?.aborted)
        throw requestInit.signal.reason ?? error;
      if (timeoutSignal.aborted)
        throw new ApiTimeoutError();
      body = null;
    }
    const message = response.status < 500 && typeof body?.message === "string"
      ? body.message : "Máy chủ gặp lỗi. Vui lòng thử lại.";
    throw new ApiError(response.status, message);
  }
  return { response, timeoutSignal, callerSignal: requestInit.signal };
}
export async function apiFetch(path: string, init: ApiRequestInit = {}) {
  return (await fetchWithTimeout(path, init)).response;
}
export async function apiFetchJson(path: string, init: ApiRequestInit = {}): Promise<unknown> {
  const { response, timeoutSignal, callerSignal } = await fetchWithTimeout(path, init);
  let text: string;
  try {
    text = await response.text();
  }
  catch (error) {
    if (callerSignal?.aborted)
      throw callerSignal.reason ?? error;
    if (timeoutSignal.aborted)
      throw new ApiTimeoutError();
    throw new ApiNetworkError();
  }
  try {
    return JSON.parse(text) as unknown;
  }
  catch {
    throw new ApiResponseError(/(?:^|\s)<(?:!doctype\s+html|html|head|body)\b/i.test(text));
  }
}
function post(path: string, body: unknown) {
  return apiFetchJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
  });
}
function acceptSession(data: AuthResponse, remember: boolean) {
  if (!data || typeof data.accessToken !== "string" || !data.accessToken ||
      typeof data.refreshToken !== "string" || !data.refreshToken ||
      !data.user || typeof data.user.id !== "string" ||
      typeof data.user.email !== "string" || typeof data.user.displayName !== "string") {
    throw new Error("Phản hồi đăng nhập không hợp lệ.");
  }
  let expiry: number;
  try {
    // JWT claims only schedule refresh; the backend verifies authentication.
    const payload = data.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    expiry = JSON.parse(atob(payload)).exp * 1000;
    if (!Number.isFinite(expiry) || expiry <= Date.now()) throw new Error();
  } catch {
    throw new Error("Access token không hợp lệ hoặc đã hết hạn.");
  }
  // ponytail: bearer-only backend; move refresh tokens to HttpOnly cookies when supported.
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(STORAGE_KEY, data.refreshToken);
  (remember ? sessionStorage : localStorage).removeItem(STORAGE_KEY);
  sessionStorage.removeItem("focoya-demo-session");
  accessToken = data.accessToken;
  expiresAt = expiry;
  publish({ status: "authenticated", user: data.user, error: "" });
}

export async function login(email: string, password: string, remember: boolean) {
  const version = ++generation;
  const data = await post("/auth/login", { email: email.trim(), password }) as AuthResponse;
  if (version === generation) acceptSession(data, remember);
}

export async function register(displayName: string, email: string, password: string) {
  // Registration returns tokens, but this flow deliberately requires login next.
  await post("/auth/register", { displayName: displayName.trim(), email: email.trim(), password });
}

export function refreshSession(): Promise<void> {
  if (refreshPending) return refreshPending;
  const version = generation;
  const remembered = localStorage.getItem(STORAGE_KEY);
  const refreshToken = remembered ?? sessionStorage.getItem(STORAGE_KEY);
  if (!refreshToken) {
    logout();
    return Promise.resolve();
  }
  const pending = (async () => {
    try {
      const data = await post("/auth/refresh", { refreshToken }) as AuthResponse;
      if (version === generation) acceptSession(data, remembered !== null);
    } catch (error) {
      if (version !== generation) return;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        logout();
      } else {
        accessToken = "";
        expiresAt = 0;
        publish({ status: "error", user: null, error: error instanceof Error ? error.message : "Không thể khôi phục phiên đăng nhập." });
      }
    }
  })().finally(() => {
    if (refreshPending === pending) refreshPending = null;
  });
  refreshPending = pending;
  return pending;
}

export function ensureSession() {
  if (accessToken && expiresAt > Date.now() + 30000) return Promise.resolve();
  return refreshSession();
}

/** In-memory access token for authenticated transports; never persist it or put it in a URL. */
export async function getAccessToken(): Promise<string> {
  const version = generation;
  await ensureSession();
  if (version !== generation || state.status !== "authenticated" || !accessToken) {
    throw new ApiError(401, "Vui lòng đăng nhập lại.");
  }
  return accessToken;
}

export function sessionRefreshDelay() {
  return Math.max(1000, expiresAt - Date.now() - 30000);
}

/** Paths are relative to VITE_API_BASE_URL; never forward bearer tokens to arbitrary URLs. */
export async function apiRequest(path: string, init: ApiRequestInit = {}, expectedUserId?: string) {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Đường dẫn API không hợp lệ.");
  const version = generation;
  const sameUser = () => expectedUserId === undefined || (version === generation && state.user?.id === expectedUserId);
  await ensureSession();
  if (!accessToken || !sameUser()) throw new ApiError(401, "Vui lòng đăng nhập lại.");
  const requestVersion = generation;
  const sentToken = accessToken;
  const send = () => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    return apiFetch(path, { ...init, headers });
  };
  try {
    return await send();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (requestVersion !== generation || !sameUser()) throw error;
    if (sentToken === accessToken) await refreshSession();
    if (!accessToken || requestVersion !== generation || !sameUser()) throw error;
    try {
      return await send();
    } catch (retryError) {
      if (requestVersion === generation && sameUser() && retryError instanceof ApiError && retryError.status === 401) logout();
      throw retryError;
    }
  }
}
