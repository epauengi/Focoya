import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import ts from "typescript";

const testDirectory = fs.mkdtempSync(path.join(path.dirname(fileURLToPath(import.meta.url)), ".caro-test-"));

function compileTs(relPath, outName, replacements = []) {
  let src = fs.readFileSync(new URL(relPath, import.meta.url), "utf8");
  for (const [pattern, target] of replacements) {
    src = src.replace(pattern, target);
  }
  const compiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
  }).outputText;
  const outPath = path.join(testDirectory, outName);
  fs.writeFileSync(outPath, compiled);
  return outPath;
}

const sessionStubCode = `
const listeners = new Set();
let currentSession = { status: "anonymous", user: null, error: "" };
let currentGen = 0;

export function __setTestSession(next, bumpGen = true) {
  currentSession = next;
  if (bumpGen) currentGen++;
  listeners.forEach((l) => l());
}

export function getSession() {
  return currentSession;
}

export function getSessionGeneration() {
  return currentGen;
}

export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
`;
const sessionStubPath = path.join(testDirectory, "sessionStub.mjs");
fs.writeFileSync(sessionStubPath, sessionStubCode);

const caroTypesPath = compileTs("./caroTypes.ts", "caroTypes.mjs");
const caroAccessPath = compileTs("./caroAccess.ts", "caroAccess.mjs", [
  [/from\s+['"]\.\.\/\.\.\/auth\/session['"]/g, "from './sessionStub.mjs'"],
  [/from\s+['"]\.\/caroTypes['"]/g, "from './caroTypes.mjs'"],
]);
const caroRealtimePath = compileTs("./caroRealtime.ts", "caroRealtime.mjs", [
  [/from\s+['"]\.\/caroTypes['"]/g, "from './caroTypes.mjs'"],
]);

const sessionStub = await import(pathToFileURL(sessionStubPath));
const caroTypes = await import(pathToFileURL(caroTypesPath));
const caroAccess = await import(pathToFileURL(caroAccessPath));
const caroRealtime = await import(pathToFileURL(caroRealtimePath));

after(() => fs.rmSync(testDirectory, { recursive: true, force: true }));

const ROOM_ID = "7d719321-3e10-411d-93ad-0411e2f3e984";
const OTHER_ROOM_ID = "8d719321-3e10-411d-93ad-0411e2f3e985";
const HOST_ID = "4251cc03-c9a7-42ac-a3d1-e75850417ab4";
const GUEST_ID = "df9c1a30-2d69-4e76-9c02-2eeb748341d2";
const MSG_1_ID = "11111111-1111-4111-8111-111111111111";
const CLIENT_MSG_1_ID = "22222222-2222-4222-8222-222222222222";

function emptyBoard() {
  return Array.from({ length: 15 }, () => Array(15).fill(0));
}

function makeStateEvent(overrides = {}) {
  return {
    type: "CARO_STATE",
    roomId: ROOM_ID,
    revision: 1,
    name: "Bàn Caro Test",
    visibility: "PUBLIC",
    inviteCode: "ABC123",
    rule: "VN_BLOCK_TWO_ENDS",
    turnSeconds: 30,
    status: "WAITING",
    hostUserId: HOST_ID,
    playerX: {
      userId: HOST_ID,
      displayName: "Alice",
      avatarKey: null,
      ready: false,
      connected: true,
      rematchRequested: false,
    },
    playerO: null,
    spectators: [],
    board: emptyBoard(),
    moveCount: 0,
    currentTurn: null,
    turnDeadlineEpochMs: null,
    lastMove: null,
    winner: null,
    winReason: null,
    winningLine: [],
    scoreX: 0,
    scoreO: 0,
    draws: 0,
    ...overrides,
  };
}

function makeChatMessage(overrides = {}) {
  return {
    id: MSG_1_ID,
    roomId: ROOM_ID,
    senderId: HOST_ID,
    senderDisplayName: "Alice",
    senderAvatarKey: null,
    content: "Chào bạn!",
    sentAt: "2026-12-09T01:00:00Z",
    sequence: 1,
    clientMessageId: CLIENT_MSG_1_ID,
    ...overrides,
  };
}

function parseFrame(raw) {
  const boundary = raw.indexOf("\n\n");
  assert.notEqual(boundary, -1, `Invalid STOMP frame: ${raw}`);
  const lines = raw.slice(0, boundary).split("\n");
  const headers = Object.fromEntries(lines.slice(1).map((line) => {
    const separator = line.indexOf(":");
    return [line.slice(0, separator), line.slice(separator + 1)];
  }));
  return { command: lines[0], headers, body: raw.slice(boundary + 2).replace(/\0$/, "") };
}

function serializeFrame(command, headers = {}, body = "") {
  return `${command}\n${Object.entries(headers).map(([k, v]) => `${k}:${v}`).join("\n")}\n\n${body}\0`;
}

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor() {
    this.readyState = FakeWebSocket.CONNECTING;
    this.url = "ws://localhost:8080/ws-room";
    this.protocol = "";
    this.extensions = "";
    this.binaryType = "blob";
    this.frames = [];
    this.subscriptions = new Map();
    globalThis.queueMicrotask(() => this.open());
  }

  open() {
    if (this.readyState !== FakeWebSocket.CONNECTING) return;
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.({ target: this });
  }

  send(raw) {
    if (this.readyState !== FakeWebSocket.OPEN) throw new Error("Socket is not open");
    if (raw === "\n") return;
    const frame = parseFrame(raw);
    this.frames.push(frame);
    if (frame.command === "CONNECT") {
      globalThis.queueMicrotask(() => this.receive(serializeFrame("CONNECTED", { version: "1.2", "heart-beat": "0,0" })));
    } else if (frame.command === "SUBSCRIBE") {
      this.subscriptions.set(frame.headers.id, frame.headers.destination);
    } else if (frame.command === "UNSUBSCRIBE") {
      this.subscriptions.delete(frame.headers.id);
    } else if (frame.command === "DISCONNECT" && frame.headers.receipt) {
      globalThis.queueMicrotask(() => {
        this.receive(serializeFrame("RECEIPT", { "receipt-id": frame.headers.receipt }));
        this.close();
      });
    }
  }

  receive(raw) {
    if (this.readyState === FakeWebSocket.OPEN) this.onmessage?.({ data: raw, target: this });
  }

  message(destination, body) {
    const subscription = [...this.subscriptions]
      .find(([, dest]) => dest === destination)?.[0];
    assert.ok(subscription, `No active subscription for ${destination}`);
    this.receive(serializeFrame("MESSAGE", {
      subscription,
      destination,
      "message-id": `msg-${this.frames.length}`,
    }, typeof body === "string" ? body : JSON.stringify(body)));
  }

  close(code = 1000, reason = "closed") {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
    globalThis.queueMicrotask(() => this.onclose?.({ code, reason, wasClean: true, target: this }));
  }

  terminate() {
    this.close(1006, "terminated");
  }
}

function waitFor(predicate, message, timeoutMs = 800) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (predicate()) return resolve();
      if (Date.now() - started >= timeoutMs) return reject(new Error(`Timed out: ${message}`));
      setTimeout(poll, 5);
    };
    poll();
  });
}

describe("caroTypes validation & parsers", () => {
  it("validates room ids and normalizes invite codes", () => {
    assert.equal(caroTypes.isCaroRoomId(ROOM_ID), true);
    assert.equal(caroTypes.isCaroRoomId("not-a-uuid"), false);
    assert.equal(caroTypes.normalizeCaroInviteCode(" k7p2m9 "), "K7P2M9");
    assert.throws(() => caroTypes.normalizeCaroInviteCode("ABC"), /6 chữ cái/);
    assert.throws(() => caroTypes.normalizeCaroInviteCode("AB$123"), /6 chữ cái/);
  });

  it("parses valid room summaries and server events and rejects malformed payloads", () => {
    const summary = caroTypes.parseCaroRoomSummary({
      id: ROOM_ID,
      name: "Caro",
      visibility: "PUBLIC",
      inviteCode: "K7P2M9",
      rule: "VN_BLOCK_TWO_ENDS",
      turnSeconds: 30,
      status: "WAITING",
      hostUserId: HOST_ID,
      hostDisplayName: "Alice",
      playerX: null,
      playerO: null,
      spectatorCount: 0,
      scoreX: 0,
      scoreO: 0,
      draws: 0,
      createdAt: "2026-12-09T01:00:00Z",
    });
    assert.equal(summary.id, ROOM_ID);

    assert.throws(() => caroTypes.parseCaroRoomSummary({ ...summary, inviteCode: "bad" }));
    assert.throws(() => caroTypes.parseCaroRoomSummary({ ...summary, rule: "UNKNOWN" }));

    const state = caroTypes.parseCaroServerEvent(JSON.stringify(makeStateEvent()));
    assert.equal(state.type, "CARO_STATE");
    assert.equal(state.board.length, 15);

    const badBoard = makeStateEvent({ board: [[0, 1]] });
    assert.throws(() => caroTypes.parseCaroServerEvent(JSON.stringify(badBoard)));
    assert.throws(() => caroTypes.parseCaroServerEvent(JSON.stringify({ type: "UNKNOWN" })));
  });
});

describe("caroAccess invite code retention", () => {
  afterEach(() => {
    caroAccess.clearCaroAccess();
    sessionStub.__setTestSession({ status: "anonymous", user: null, error: "" });
  });

  it("grants access for current user, retains on room path, clears on route exit or user change", () => {
    sessionStub.__setTestSession({ status: "authenticated", user: { id: HOST_ID }, error: "" });
    const gen = sessionStub.getSessionGeneration();

    caroAccess.grantCaroAccess(ROOM_ID, " ab12cd ", HOST_ID, gen);
    assert.equal(caroAccess.getCaroAccess(ROOM_ID)?.inviteCode, "AB12CD");
    assert.equal(caroAccess.getCaroAccess(OTHER_ROOM_ID), null);

    // Stays active on same room path (case-insensitive)
    caroAccess.retainCaroAccessForPath(`/games/caro/${ROOM_ID.toUpperCase()}`);
    assert.equal(caroAccess.getCaroAccess(ROOM_ID)?.inviteCode, "AB12CD");

    // Clears when navigating to another room or back to /games
    caroAccess.retainCaroAccessForPath("/games");
    assert.equal(caroAccess.getCaroAccess(ROOM_ID), null);

    // Clears immediately on logout / user switch
    caroAccess.grantCaroAccess(ROOM_ID, "XYZ789", HOST_ID, gen);
    assert.equal(caroAccess.getCaroAccess(ROOM_ID)?.inviteCode, "XYZ789");
    sessionStub.__setTestSession({ status: "authenticated", user: { id: GUEST_ID }, error: "" });
    assert.equal(caroAccess.getCaroAccess(ROOM_ID), null);
  });
});

describe("createCaroClient STOMP lifecycle", () => {
  const clients = [];
  afterEach(() => {
    while (clients.length) {
      clients.pop().disconnect();
    }
  });

  it("derives wss/ws endpoints safely", () => {
    assert.equal(caroRealtime.deriveWsUrlFromApiBase("https://api.focoya.app/api"), "wss://api.focoya.app/ws-room");
    assert.equal(caroRealtime.deriveWsUrlFromApiBase("http://localhost:8080/api"), "ws://localhost:8080/ws-room");
    assert.throws(() => caroRealtime.deriveWsUrlFromApiBase(undefined));
    assert.throws(() => caroRealtime.deriveWsUrlFromApiBase("ftp://example.com"));
  });

  it("authenticates, joins, subscribes topics after state, preserves host code, deduplicates chat, and leaves cleanly", async () => {
    let socket;
    const snapshots = [];
    const client = caroRealtime.createCaroClient({
      roomId: ROOM_ID,
      userId: HOST_ID,
      inviteCode: "SEC123",
      url: "ws://localhost:8080/ws-room",
      getToken: async () => "jwt-token-1",
      onChange: (snap) => snapshots.push(snap),
      webSocketFactory: () => {
        socket = new FakeWebSocket();
        return socket;
      },
    });
    clients.push(client);
    client.connect();

    await waitFor(
      () => socket?.frames.some((f) => f.command === "SEND" && f.headers.destination === `/app/games/caro/${ROOM_ID}/join`),
      "initial join frame",
    );

    const connectFrame = socket.frames.find((f) => f.command === "CONNECT");
    assert.equal(connectFrame.headers.Authorization, "Bearer jwt-token-1");
    assert.deepEqual([...socket.subscriptions.values()], ["/user/queue/game"]);

    const joinFrame = socket.frames.find((f) => f.command === "SEND");
    assert.deepEqual(JSON.parse(joinFrame.body), { inviteCode: "SEC123" });

    // Deliver initial personal state (revision 2) & chat history
    socket.message("/user/queue/game", makeStateEvent({
      revision: 2,
      visibility: "PRIVATE",
      inviteCode: "SEC123",
    }));
    socket.message("/user/queue/game", {
      type: "CARO_CHAT_HISTORY",
      roomId: ROOM_ID,
      messages: [makeChatMessage()],
    });

    await waitFor(
      () => socket.subscriptions.size === 3,
      "topic subscriptions after join",
    );
    assert.ok([...socket.subscriptions.values()].includes(`/topic/games/caro/${ROOM_ID}/state`));
    assert.ok([...socket.subscriptions.values()].includes(`/topic/games/caro/${ROOM_ID}/chat`));

    // Topic broadcast has inviteCode: null, host keeps knownInviteCode; older revision 1 is ignored
    socket.message(`/topic/games/caro/${ROOM_ID}/state`, makeStateEvent({
      revision: 1,
      visibility: "PRIVATE",
      inviteCode: null,
      moveCount: 99,
    }));
    socket.message(`/topic/games/caro/${ROOM_ID}/state`, makeStateEvent({
      revision: 3,
      visibility: "PRIVATE",
      inviteCode: null,
      status: "PLAYING",
      currentTurn: "X",
    }));

    const latest = snapshots.at(-1);
    assert.equal(latest.connection, "connected");
    assert.equal(latest.state.revision, 3);
    assert.equal(latest.state.inviteCode, "SEC123");
    assert.equal(latest.state.moveCount, 0);

    // Chat message deduplication (topic + user ack share same id)
    socket.message(`/topic/games/caro/${ROOM_ID}/chat`, {
      type: "CARO_CHAT_MESSAGE",
      roomId: ROOM_ID,
      message: makeChatMessage({ id: "33333333-3333-4333-8333-333333333333", sequence: 2, content: "Xin chào" }),
    });
    socket.message("/user/queue/game", {
      type: "CARO_CHAT_MESSAGE",
      roomId: ROOM_ID,
      message: makeChatMessage({ id: "33333333-3333-4333-8333-333333333333", sequence: 2, content: "Xin chào" }),
    });
    assert.equal(snapshots.at(-1).chatMessages.length, 2);

    // Non-fatal error while connected stays connected
    socket.message("/user/queue/game", {
      type: "CARO_ERROR",
      roomId: ROOM_ID,
      clientActionId: null,
      code: "NOT_YOUR_TURN",
      message: "Chưa tới lượt của bạn.",
    });
    assert.equal(snapshots.at(-1).connection, "connected");
    assert.equal(snapshots.at(-1).errorCode, "NOT_YOUR_TURN");

    client.clearError();
    assert.equal(snapshots.at(-1).errorCode, null);

    // Disconnect sends /leave
    client.disconnect();
    assert.ok(socket.frames.some((f) => f.command === "SEND" && f.headers.destination === `/app/games/caro/${ROOM_ID}/leave`));
    assert.equal(snapshots.at(-1).connection, "disconnected");
  });

  it("drops cached inviteCode for non-host private player and stops on fatal pre-join error", async () => {
    let socket;
    const snapshots = [];
    const client = caroRealtime.createCaroClient({
      roomId: ROOM_ID,
      userId: GUEST_ID,
      inviteCode: "SEC123",
      url: "ws://localhost:8080/ws-room",
      getToken: async () => "jwt-token-2",
      onChange: (snap) => snapshots.push(snap),
      webSocketFactory: () => {
        socket = new FakeWebSocket();
        return socket;
      },
    });
    clients.push(client);
    client.connect();

    await waitFor(
      () => socket?.frames.some((f) => f.command === "SEND" && f.headers.destination.endsWith("/join")),
      "join frame",
    );

    socket.message("/user/queue/game", makeStateEvent({
      revision: 1,
      visibility: "PRIVATE",
      inviteCode: null,
      hostUserId: HOST_ID,
    }));
    assert.equal(snapshots.at(-1).state.inviteCode, null);

    // Second client receiving fatal FORBIDDEN before join transitions to error
    let fatalSocket;
    const fatalSnapshots = [];
    const fatalClient = caroRealtime.createCaroClient({
      roomId: ROOM_ID,
      userId: GUEST_ID,
      url: "ws://localhost:8080/ws-room",
      getToken: async () => "jwt-token-3",
      onChange: (snap) => fatalSnapshots.push(snap),
      webSocketFactory: () => {
        fatalSocket = new FakeWebSocket();
        return fatalSocket;
      },
    });
    clients.push(fatalClient);
    fatalClient.connect();

    await waitFor(
      () => fatalSocket?.frames.some((f) => f.command === "SEND" && f.headers.destination.endsWith("/join")),
      "fatal client join frame",
    );
    fatalSocket.message("/user/queue/game", {
      type: "CARO_ERROR",
      roomId: ROOM_ID,
      clientActionId: null,
      code: "FORBIDDEN",
      message: "Bàn riêng yêu cầu mã bàn hợp lệ.",
    });

    await waitFor(() => fatalSnapshots.at(-1)?.connection === "error", "fatal error state");
    assert.equal(fatalSnapshots.at(-1).errorCode, "FORBIDDEN");
  });
});
