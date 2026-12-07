import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import fs from "node:fs";
import { URL } from "node:url";
import ts from "typescript";
import { describe, it } from "node:test";

const hookSource = fs.readFileSync(new URL("../api/useBackendReadiness.ts", import.meta.url), "utf8");
const hookTemplate = ts.transpileModule(
  hookSource
    .replace('import { useEffect, useSyncExternalStore } from "react";', "const { useEffect, useSyncExternalStore } = globalThis.__COLD_START_HOOKS__;")
    .replace('import { ensureBackendReady, getBackendReadiness, subscribeBackendReadiness } from "./backendReadiness";', "const { ensureBackendReady, getBackendReadiness, subscribeBackendReadiness } = globalThis.__COLD_START_READINESS__;")
    .replace(/^export function useBackendReadiness/m, "function useBackendReadiness") +
    "\nexport { useBackendReadiness };",
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } },
).outputText;

const readinessSource = fs.readFileSync(new URL("../api/backendReadiness.ts", import.meta.url), "utf8");
const readinessTemplate = ts.transpileModule(
  readinessSource
    .replace(/^import .*;\r?\n/m, "const { ApiError, ApiNetworkError, ApiResponseError, ApiTimeoutError, apiFetchJson } = globalThis.__COLD_START_SESSION__;"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } },
).outputText;

let hookModuleId = 0;
async function loadHook(readiness, harness) {
  globalThis.__COLD_START_HOOKS__ = harness;
  globalThis.__COLD_START_READINESS__ = readiness;
  return import(`data:text/javascript;base64,${Buffer.from(`${hookTemplate}\n// instance:${++hookModuleId}`).toString("base64")}`);
}

let readinessModuleId = 0;
async function loadReadiness(api) {
  globalThis.__COLD_START_SESSION__ = api;
  const code = `${readinessTemplate}\n// instance:${++readinessModuleId}`;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}

function withFakeClock() {
  const originalDateNow = Date.now;
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let now = 1_000_000;
  let nextTimerId = 0;
  const timers = new Map();
  Date.now = () => now;
  globalThis.setTimeout = (callback, delay = 0, ...args) => {
    const id = ++nextTimerId;
    timers.set(id, { at: now + Math.max(0, Number(delay) || 0), callback: () => callback(...args) });
    return id;
  };
  globalThis.clearTimeout = (id) => timers.delete(id);
  return {
    now: () => now,
    async tick(duration) {
      const target = now + duration;
      while (true) {
        const next = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, timer] = next;
        timers.delete(id);
        now = timer.at;
        timer.callback();
        await flushMicrotasks();
      }
      now = target;
      for (let index = 0; index < 12; index++) await Promise.resolve();
    },
    restore() {
      Date.now = originalDateNow;
      globalThis.setTimeout = originalSetTimeout;
      globalThis.clearTimeout = originalClearTimeout;
    },
  };
}

const validRooms = [{
  id: "63e2f130-1487-4e88-978a-d59ac0093f90",
  name: "Quiet focus",
  theme: "Study",
  online: 1,
  maxSlots: 4,
  image: "/room-assets/rainy.jpg",
  description: "A room",
  visibility: "PUBLIC",
  inviteCode: null,
}];

function readinessErrors() {
  return {
    ApiError: class ApiError extends Error { constructor(status) { super(`HTTP ${status}`); this.status = status; } },
    ApiNetworkError: class ApiNetworkError extends Error {},
    ApiResponseError: class ApiResponseError extends Error { constructor(startupHtml = false) { super("bad response"); this.startupHtml = startupHtml; } },
    ApiTimeoutError: class ApiTimeoutError extends Error {},
  };
}

async function flushMicrotasks() {
  for (let index = 0; index < 12; index++) await Promise.resolve();
}

function createHookHarness() {
  const effects = [];
  const storeUnsubscribes = [];
  let storeNotifications = 0;
  return {
    effects,
    get storeNotifications() { return storeNotifications; },
    unmountStore() {
      storeUnsubscribes.splice(0).forEach((unsubscribe) => unsubscribe());
    },
    useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) {
      assert.equal(typeof subscribe, "function");
      assert.equal(typeof getSnapshot, "function");
      assert.equal(getServerSnapshot, getSnapshot);
      storeUnsubscribes.push(subscribe(() => { storeNotifications++; }));
      return getSnapshot();
    },
    useEffect(effect, dependencies) {
      assert.deepEqual(dependencies, []);
      effects.push(effect);
    },
  };
}

function createReadiness() {
  let snapshot = { status: "idle" };
  const listeners = new Set();
  const ensureCalls = [];
  return {
    ensureCalls,
    getBackendReadiness: () => snapshot,
    subscribeBackendReadiness(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSnapshot(next) {
      snapshot = next;
      listeners.forEach((listener) => listener());
    },
    ensureBackendReady() {
      ensureCalls.push(snapshot.status);
      return Promise.resolve(snapshot.status === "ready");
    },
  };
}

function installSessionEnvironment() {
  class MockStorage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(String(key), String(value)); }
    removeItem(key) { this.values.delete(key); }
  }
  const previous = {
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    fetch: globalThis.fetch,
    env: globalThis.__SESSION_TEST_ENV__,
  };
  globalThis.localStorage = new MockStorage();
  globalThis.sessionStorage = new MockStorage();
  globalThis.__SESSION_TEST_ENV__ = { VITE_API_BASE_URL: "https://api.focoya.test" };
  return {
    restore() {
      for (const key of ["localStorage", "sessionStorage", "fetch", "__SESSION_TEST_ENV__"]) {
        const previousKey = key === "env" ? "__SESSION_TEST_ENV__" : key;
        const value = previous[key === "__SESSION_TEST_ENV__" ? "env" : key];
        if (value === undefined) delete globalThis[previousKey];
        else globalThis[previousKey] = value;
      }
    },
  };
}

let sessionModuleId = 0;
async function loadSession() {
  const source = fs.readFileSync(new URL("./session.ts", import.meta.url), "utf8")
    .replace(/import\.meta\.env/g, "globalThis.__SESSION_TEST_ENV__");
  const template = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(`${template}\n// instance:${++sessionModuleId}`).toString("base64")}`);
}

function fakeJwt() {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;
}

function authJsonResponse(status, body) {
  return new globalThis.Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let pageModuleId = 0;
async function loadLoginPage(pageRuntime) {
  const source = fs.readFileSync(new URL("../routes/authentication/LoginPage.tsx", import.meta.url), "utf8")
    .replace(/^import .*;\r?\n/gm, "");
  const declarations = `
const React = globalThis.__COLD_START_PAGE__.React;
const { useEffect, useRef, useState } = React;
const { useBackendReadiness } = globalThis.__COLD_START_PAGE__;
const { ensureBackendReady, isBackendReadinessFresh } = globalThis.__COLD_START_PAGE__;
const { BackendReadinessNotice, AuthLayout, InputField, PrimaryButton, Checkbox } = globalThis.__COLD_START_PAGE__;
const { useLocation, useNavigate } = globalThis.__COLD_START_PAGE__;
const { login } = globalThis.__COLD_START_PAGE__;
`;
  const template = ts.transpileModule(declarations + source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.React },
  }).outputText;
  globalThis.__COLD_START_PAGE__ = pageRuntime;
  return import(`data:text/javascript;base64,${Buffer.from(`${template}\n// instance:${++pageModuleId}`).toString("base64")}`);
}

function createLoginPageRuntime({ readiness, fresh, ensure, login }) {
  const effects = [];
  const effectCleanups = [];
  const stateValues = [];
  let stateIndex = 0;
  const refValues = [];
  let refIndex = 0;
  let mounted = true;
  const navigateCalls = [];
  const createElement = (type, props, ...children) => ({
    type: typeof type === "function" && type.displayName ? type.displayName : type,
    props: { ...props, ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) },
  });
  const React = {
    createElement,
    useEffect(effect) { effects.push(effect); },
    useRef(initial) {
      const slot = refIndex++;
      if (!(slot in refValues)) refValues[slot] = { current: initial };
      return refValues[slot];
    },
    useState(initial) {
      const slot = stateIndex++;
      if (!(slot in stateValues)) stateValues[slot] = initial;
      return [stateValues[slot], (next) => {
        if (!mounted) throw new Error("setState after component unmount");
        stateValues[slot] = typeof next === "function" ? next(stateValues[slot]) : next;
      }];
    },
  };
  const stub = (name) => Object.assign(({ children, ...props }) => createElement(name, props, children), { displayName: name });
  const runtime = {
    React,
    useBackendReadiness: () => readiness,
    ensureBackendReady: ensure,
    isBackendReadinessFresh: fresh,
    BackendReadinessNotice: stub("BackendReadinessNotice"),
    AuthLayout: stub("AuthLayout"),
    InputField: stub("InputField"),
    PrimaryButton: stub("PrimaryButton"),
    Checkbox: stub("Checkbox"),
    useLocation: () => ({ state: { email: "user@focoya.test" } }),
    useNavigate: () => (...args) => navigateCalls.push(args),
    login,
    effects,
    navigateCalls,
    render(Component) {
      stateIndex = 0;
      refIndex = 0;
      effects.length = 0;
      return Component();
    },
    mount() {
      mounted = true;
      effects.forEach((effect) => {
        const cleanup = effect();
        if (typeof cleanup === "function") effectCleanups.push(cleanup);
      });
    },
    unmount() {
      mounted = false;
      effectCleanups.splice(0).forEach((cleanup) => cleanup());
    },
  };
  return runtime;
}

function findPageNode(root, type) {
  if (root == null || typeof root !== "object") return null;
  if (typeof root.type === "function") return findPageNode(root.type(root.props), type);
  if (root.type === type) return root;
  const children = root.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const match = findPageNode(child, type);
    if (match) return match;
  }
  return null;
}

function fillPassword(runtime, Component, form) {
  const password = (() => {
    const visit = (node) => {
      if (node == null || typeof node !== "object") return null;
      if (node.type === "InputField" && node.props.id === "password") return node;
      const children = node.props?.children;
      for (const child of Array.isArray(children) ? children : [children]) {
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(form);
  })();
  assert.ok(password, "password input present");
  password.props.onChange({ target: { value: "secret123" } });
  return findPageNode(runtime.render(Component), "form");
}

function installBrowserEvents() {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  globalThis.window = {
    addEventListener: (type, listener) => windowListeners.set(type, listener),
    removeEventListener: (type, listener) => {
      if (windowListeners.get(type) === listener) windowListeners.delete(type);
    },
  };
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: (type, listener) => documentListeners.set(type, listener),
    removeEventListener: (type, listener) => {
      if (documentListeners.get(type) === listener) documentListeners.delete(type);
    },
  };
  return {
    windowListeners,
    documentListeners,
    document: globalThis.document,
    restore() {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
      if (previousDocument === undefined) delete globalThis.document;
      else globalThis.document = previousDocument;
    },
  };
}

describe("backend readiness hook lifecycle", () => {
  it("subscribes to external snapshot and checks on mount, visible return; ignores hidden return", async () => {
    const readiness = createReadiness();
    const events = installBrowserEvents();
    try {
      const harness = createHookHarness();
      const { useBackendReadiness } = await loadHook(readiness, harness);
      assert.deepEqual(useBackendReadiness(), { status: "idle" });
      assert.equal(harness.effects.length, 1);
      const cleanup = harness.effects[0]();
      assert.equal(readiness.ensureCalls.length, 1, "mount should start readiness check");
      assert.ok(events.windowListeners.has("focus"));
      assert.ok(events.documentListeners.has("visibilitychange"));

      events.document.visibilityState = "hidden";
      events.windowListeners.get("focus")();
      events.documentListeners.get("visibilitychange")();
      assert.equal(readiness.ensureCalls.length, 1, "hidden page must not wake backend");

      events.document.visibilityState = "visible";
      events.documentListeners.get("visibilitychange")();
      assert.equal(readiness.ensureCalls.length, 2, "visible return should recheck");

      cleanup();
      assert.equal(events.windowListeners.size, 0);
      assert.equal(events.documentListeners.size, 0);
    } finally {
      events.restore();
    }
  });

  it("cleans up first StrictMode effect before second setup without duplicate listeners", async () => {
    const readiness = createReadiness();
    const events = installBrowserEvents();
    try {
      const harness = createHookHarness();
      const { useBackendReadiness } = await loadHook(readiness, harness);
      useBackendReadiness();
      const strictModeSetup = harness.effects[0];
      const cleanupFirstMount = strictModeSetup();
      cleanupFirstMount();
      const cleanupSecondMount = strictModeSetup();

      assert.equal(readiness.ensureCalls.length, 2, "each visible effect setup should request readiness");
      assert.equal(events.windowListeners.size, 1);
      assert.equal(events.documentListeners.size, 1);
      cleanupSecondMount();
      assert.equal(events.windowListeners.size, 0);
      assert.equal(events.documentListeners.size, 0);
    } finally {
      events.restore();
    }
  });

  it("reads each external-store snapshot and provides a removable subscription", async () => {
    const readiness = createReadiness();
    let notifications = 0;
    const unsubscribe = readiness.subscribeBackendReadiness(() => notifications++);
    const harness = createHookHarness();
    const { useBackendReadiness } = await loadHook(readiness, harness);

    assert.deepEqual(useBackendReadiness(), { status: "idle" });
    readiness.setSnapshot({ status: "checking" });
    assert.equal(notifications, 1);
    assert.deepEqual(useBackendReadiness(), { status: "checking" });
    unsubscribe();
    readiness.setSnapshot({ status: "ready" });
    assert.equal(notifications, 1);
  });
});

describe("backend cold-start readiness", () => {
  it("shares a slow-start check across callers, accepts valid JSON after startup, caches ready", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      let resolveFirstRequest;
      let calls = 0;
      api.apiFetchJson = (path, options) => {
        assert.equal(path, "/rooms");
        calls++;
        assert.equal(options.timeoutMs, 90000);
        return new Promise((resolve) => { resolveFirstRequest = resolve; });
      };
      const readiness = await loadReadiness(api);
      const first = readiness.ensureBackendReady();
      const concurrent = readiness.ensureBackendReady();
      assert.equal(first, concurrent, "concurrent checks share one promise");
      assert.deepEqual(readiness.getBackendReadiness(), { status: "checking" });
      await clock.tick(8000);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "slow" });
      await clock.tick(7000);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "slow" }, "startup may exceed the ordinary 15s request timeout");
      resolveFirstRequest(validRooms);
      assert.equal(await first, true);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
      assert.equal(calls, 1);
      assert.equal(await readiness.ensureBackendReady(), true);
      assert.equal(calls, 1, "fresh readiness is cached");
    } finally {
      clock.restore();
    }
  });

  it("tolerates startup HTML for 60 seconds, then becomes ready only after valid room-list JSON", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      let calls = 0;
      api.apiFetchJson = async () => {
        if (++calls <= 12) throw new api.ApiResponseError(true);
        return validRooms;
      };
      const readiness = await loadReadiness(api);
      const pending = readiness.ensureBackendReady();
      await flushMicrotasks();
      assert.equal(calls, 1);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "checking" });
      await clock.tick(72000);
      assert.equal(await pending, true);
      assert.equal(calls, 13);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
    } finally {
      clock.restore();
    }
  });

  it("caps a hanging startup probe at the 90-second deadline", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      const timeoutValues = [];
      api.apiFetchJson = (_path, options) => {
        timeoutValues.push(options.timeoutMs);
        return new Promise((_, reject) => globalThis.setTimeout(() => reject(new api.ApiTimeoutError()), options.timeoutMs));
      };
      const readiness = await loadReadiness(api);
      const pending = readiness.ensureBackendReady();
      await clock.tick(89999);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "slow" });
      await clock.tick(1);
      assert.equal(await pending, false);
      assert.deepEqual(timeoutValues, [90000]);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "unavailable" });
    } finally {
      clock.restore();
    }
  });

  it("keeps unavailable sticky until explicit retry; does not retry credential-style 4xx errors", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      let calls = 0;
      api.apiFetchJson = async () => {
        calls++;
        if (calls === 1) throw new api.ApiError(401);
        return validRooms;
      };
      const readiness = await loadReadiness(api);
      assert.equal(await readiness.ensureBackendReady(), false);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "unavailable" });
      assert.equal(await readiness.ensureBackendReady(), false);
      assert.equal(calls, 1, "normal ensure does not clear sticky unavailable state");
      assert.equal(await readiness.retryBackendReadiness(), true);
      assert.equal(calls, 2);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
    } finally {
      clock.restore();
    }
  });

  it("revalidates a stale ready cache after five idle minutes", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      let calls = 0;
      api.apiFetchJson = async () => { calls++; return validRooms; };
      const readiness = await loadReadiness(api);
      assert.equal(await readiness.ensureBackendReady(), true);
      assert.equal(readiness.isBackendReadinessFresh(), true);
      await clock.tick(5 * 60 * 1000 + 1);
      assert.equal(readiness.isBackendReadinessFresh(), false);
      assert.equal(await readiness.ensureBackendReady(), true);
      assert.equal(calls, 2);
    } finally {
      clock.restore();
    }
  });

  it("deduplicates hook mount and StrictMode replay against the shared readiness request", async () => {
    const clock = withFakeClock();
    const events = installBrowserEvents();
    try {
      const api = readinessErrors();
      let calls = 0;
      api.apiFetchJson = async () => { calls++; return validRooms; };
      const readiness = await loadReadiness(api);
      globalThis.__COLD_START_READINESS__ = readiness;
      const harness = createHookHarness();
      const { useBackendReadiness } = await loadHook(readiness, harness);
      useBackendReadiness();
      const setup = harness.effects[0];
      const cleanupFirstMount = setup();
      cleanupFirstMount();
      const cleanupReplay = setup();
      await flushMicrotasks();

      assert.equal(calls, 1, "StrictMode replay shares the in-flight HTTP probe");
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
      cleanupReplay();
    } finally {
      events.restore();
      clock.restore();
    }
  });

  it("does not notify an unmounted readiness consumer when its shared request later settles", async () => {
    const clock = withFakeClock();
    const events = installBrowserEvents();
    try {
      const api = readinessErrors();
      let resolveRequest;
      api.apiFetchJson = () => new Promise((resolve) => { resolveRequest = resolve; });
      const readiness = await loadReadiness(api);
      const harness = createHookHarness();
      const { useBackendReadiness } = await loadHook(readiness, harness);
      useBackendReadiness();
      const cleanupEffect = harness.effects[0]();
      cleanupEffect();
      harness.unmountStore();
      const notificationsBeforeUnmount = harness.storeNotifications;
      assert.equal(readiness.getBackendReadiness().status, "checking");

      resolveRequest(validRooms);
      await flushMicrotasks();
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
      assert.equal(harness.storeNotifications, notificationsBeforeUnmount, "external-store notification must not target an unmounted component");
    } finally {
      events.restore();
      clock.restore();
    }
  });

  it("recovers from a network error only after an explicit manual retry", async () => {
    const clock = withFakeClock();
    try {
      const api = readinessErrors();
      let calls = 0;
      let failing = true;
      api.apiFetchJson = async (_path, options) => {
        calls++;
        if (failing) {
          assert.equal(options.timeoutMs, 90000 - clock.now() + startedAt);
          throw new api.ApiNetworkError();
        }
        return validRooms;
      };
      const readiness = await loadReadiness(api);
      const startedAt = clock.now();
      const firstCheck = readiness.ensureBackendReady();
      await flushMicrotasks();
      await clock.tick(90000);
      assert.equal(await firstCheck, false);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "unavailable" });
      assert.equal(await readiness.ensureBackendReady(), false);
      assert.ok(calls > 9 && calls <= 16, `network failures retry within deadline; attempts=${calls}`);
      const callsBeforeRetry = calls;
      failing = false;
      assert.equal(await readiness.retryBackendReadiness(), true);
      assert.equal(calls, callsBeforeRetry + 1);
      assert.deepEqual(readiness.getBackendReadiness(), { status: "ready" });
    } finally {
      clock.restore();
    }
  });
});

describe("authentication cold-start request behavior", () => {
  it("allows a 90-second login request to finish successfully without retrying its POST", async () => {
    const environment = installSessionEnvironment();
    const clock = withFakeClock();
    const nativeTimeout = globalThis.AbortSignal.timeout;
    let configuredTimeout;
    try {
      globalThis.AbortSignal.timeout = (timeout) => {
        configuredTimeout = timeout;
        return new globalThis.AbortController().signal;
      };
      const session = await loadSession();
      let requestCount = 0;
      let sentTimeout;
      let resolveRequest;
      globalThis.fetch = (_url, init) => {
        requestCount++;
        sentTimeout = init.signal;
        return new Promise((resolve) => { resolveRequest = resolve; });
      };
      const login = session.login(" user@focoya.test ", "secret", true);
      await clock.tick(20000);
      assert.equal(configuredTimeout, 90000, "auth request gets 90s, not the default 15s, timeout");
      assert.equal(sentTimeout.aborted, false);
      resolveRequest(authJsonResponse(200, {
        accessToken: fakeJwt(),
        refreshToken: "refresh-token",
        user: { id: "user-1", email: "user@focoya.test", displayName: "User" },
      }));
      await login;
      assert.equal(requestCount, 1, "slow success must not replay an authentication POST");
      assert.equal(session.getSession().status, "authenticated");
      assert.equal(globalThis.localStorage.getItem("focoya-refresh-token"), "refresh-token");
    } finally {
      globalThis.AbortSignal.timeout = nativeTimeout;
      clock.restore();
      environment.restore();
    }
  });

  it("surfaces invalid credentials from one login POST without retry", async () => {
    const environment = installSessionEnvironment();
    try {
      const session = await loadSession();
      let requestCount = 0;
      globalThis.fetch = async () => {
        requestCount++;
        return authJsonResponse(401, { message: "Invalid credentials" });
      };
      await assert.rejects(session.login("user@focoya.test", "wrong", false), (error) =>
        error instanceof session.ApiError && error.status === 401 && error.message === "Invalid credentials");
      assert.equal(requestCount, 1);
      assert.equal(session.getSession().status, "loading");
    } finally {
      environment.restore();
    }
  });

  it("does not retry a registration POST after success", async () => {
    const environment = installSessionEnvironment();
    try {
      const session = await loadSession();
      let requestCount = 0;
      globalThis.fetch = async (url, init) => {
        requestCount++;
        assert.equal(String(url), "https://api.focoya.test/auth/register");
        assert.equal(init.method, "POST");
        return authJsonResponse(200, { accessToken: fakeJwt(), refreshToken: "ignored", user: {} });
      };
      await session.register(" User ", " user@focoya.test ", "secret");
      assert.equal(requestCount, 1);
      assert.equal(globalThis.localStorage.getItem("focoya-refresh-token"), null);
      assert.equal(globalThis.sessionStorage.getItem("focoya-refresh-token"), null);
    } finally {
      environment.restore();
    }
  });

  it("distinguishes caller cancellation from network failure and exposes startup HTML", async () => {
    const environment = installSessionEnvironment();
    try {
      const session = await loadSession();
      const controller = new globalThis.AbortController();
      const cancellation = new globalThis.DOMException("cancelled by caller", "AbortError");
      globalThis.fetch = async (_url, init) => {
        controller.abort(cancellation);
        assert.equal(init.signal.aborted, true);
        throw init.signal.reason;
      };
      await assert.rejects(session.apiFetchJson("/rooms", { signal: controller.signal }), (error) => error === cancellation);

      globalThis.fetch = async () => { throw new TypeError("offline"); };
      await assert.rejects(session.apiFetchJson("/rooms"), { name: "ApiNetworkError" });

      globalThis.fetch = async () => new globalThis.Response("<!doctype html><html><body>Starting</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      });
      await assert.rejects(session.apiFetchJson("/rooms"), (error) => error instanceof session.ApiResponseError && error.startupHtml);
    } finally {
      environment.restore();
    }
  });
});

describe("request timeout and ambiguous failures", () => {
  it("keeps normal requests at 15 seconds, accepts overrides, classifies timeouts", async () => {
    const environment = installSessionEnvironment();
    const nativeTimeout = globalThis.AbortSignal.timeout;
    const timeouts = [];
    try {
      const session = await loadSession();
      globalThis.AbortSignal.timeout = (milliseconds) => {
        timeouts.push(milliseconds);
        const controller = new globalThis.AbortController();
        controller.abort(new globalThis.DOMException("deadline", "TimeoutError"));
        return controller.signal;
      };
      globalThis.fetch = async (_url, init) => { throw init.signal.reason; };
      await assert.rejects(session.apiFetch("/rooms"), { name: "ApiTimeoutError" });
      await assert.rejects(session.apiFetch("/rooms", { timeoutMs: 90000 }), { name: "ApiTimeoutError" });
      assert.deepEqual(timeouts, [15000, 90000]);
    } finally {
      globalThis.AbortSignal.timeout = nativeTimeout;
      environment.restore();
    }
  });

  it("never replays login or registration after an ambiguous network failure", async () => {
    const environment = installSessionEnvironment();
    try {
      const session = await loadSession();
      const paths = [];
      globalThis.fetch = async (url) => { paths.push(url); throw new TypeError("connection lost"); };
      await assert.rejects(session.login("user@example.com", "secret123", false), { name: "ApiNetworkError" });
      await assert.rejects(session.register("User", "user@example.com", "secret123"), { name: "ApiNetworkError" });
      assert.deepEqual(paths.map((url) => new URL(url).pathname), ["/auth/login", "/auth/register"]);
    } finally {
      environment.restore();
    }
  });

  it("requires a valid room-list JSON payload, including an empty list", async () => {
    for (const [payload, expected] of [[[], true], [validRooms, true], [{ status: "ok" }, false], [[{ id: "invalid" }], false]]) {
      const readiness = await loadReadiness({ ...readinessErrors(), apiFetchJson: async () => payload });
      assert.equal(await readiness.ensureBackendReady(), expected);
      assert.equal(readiness.getBackendReadiness().status, expected ? "ready" : "unavailable");
    }
  });
});

describe("login page cold-start submission", () => {
  it("leaves credential controls enabled while revalidating a stale ready status", async () => {
    const loginCalls = [];
    let ensureCalls = 0;
    let resolveEnsure;
    const runtime = createLoginPageRuntime({
      readiness: { status: "ready" },
      fresh: () => false,
      ensure: () => { ensureCalls++; return new Promise((resolve) => { resolveEnsure = resolve; }); },
      login: (...args) => loginCalls.push(args),
    });
    const { LoginPage } = await loadLoginPage(runtime);
    runtime.render(LoginPage);
    runtime.mount();
    const form = fillPassword(runtime, LoginPage, findPageNode(runtime.render(LoginPage), "form"));
    const submit = form.props.onSubmit;
    const email = findPageNode(form, "InputField");
    const fields = [];
    const collect = (node) => {
      if (node == null || typeof node !== "object") return;
      if (node.type === "InputField" || node.type === "Checkbox") fields.push(node);
      const children = node.props?.children;
      for (const child of Array.isArray(children) ? children : [children]) collect(child);
    };
    collect(form);
    assert.ok(email);
    assert.equal(fields.length, 3);
    assert.ok(fields.every((field) => field.props.disabled === false));
    submit({ preventDefault() {} });
    assert.equal(ensureCalls, 1);
    assert.equal(loginCalls.length, 0, "stale cached readiness cannot submit credentials");
    assert.ok(fields.every((field) => field.props.disabled === false), "revalidation must not lock controls");
    resolveEnsure(false);
    runtime.unmount();
  });

  it("synchronously locks duplicate submits, enables fields during readiness wait, guards unmount completion", async () => {
    let resolveEnsure;
    let resolveLogin;
    let ensureCalls = 0;
    let loginCalls = 0;
    const runtime = createLoginPageRuntime({
      readiness: { status: "ready" },
      fresh: () => true,
      ensure: () => { ensureCalls++; return new Promise((resolve) => { resolveEnsure = resolve; }); },
      login: () => { loginCalls++; return new Promise((resolve) => { resolveLogin = resolve; }); },
    });
    const { LoginPage } = await loadLoginPage(runtime);
    runtime.render(LoginPage);
    runtime.mount();
    const form = fillPassword(runtime, LoginPage, findPageNode(runtime.render(LoginPage), "form"));
    const submit = form.props.onSubmit;

    submit({ preventDefault() {} });
    submit({ preventDefault() {} });
    assert.equal(ensureCalls, 1, "mutex blocks duplicate submit before first await");
    assert.equal(loginCalls, 0);

    resolveEnsure(true);
    await flushMicrotasks();
    assert.equal(loginCalls, 1);
    runtime.unmount();
    resolveLogin();
    await flushMicrotasks();
    assert.deepEqual(runtime.navigateCalls, [], "successful response after unmount must not navigate");
  });

  it("does not submit if readiness fails while login waits for startup", async () => {
    let resolveEnsure;
    let loginCalls = 0;
    const runtime = createLoginPageRuntime({
      readiness: { status: "ready" },
      fresh: () => true,
      ensure: () => new Promise((resolve) => { resolveEnsure = resolve; }),
      login: () => { loginCalls++; },
    });
    const { LoginPage } = await loadLoginPage(runtime);
    runtime.render(LoginPage);
    runtime.mount();
    const form = fillPassword(runtime, LoginPage, findPageNode(runtime.render(LoginPage), "form"));
    form.props.onSubmit({ preventDefault() {} });
    resolveEnsure(false);
    await flushMicrotasks();
    assert.equal(loginCalls, 0);
    assert.deepEqual(runtime.navigateCalls, []);
    runtime.unmount();
  });
});
