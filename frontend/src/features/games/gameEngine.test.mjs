import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import ts from "typescript";

const testDirectory = fs.mkdtempSync(path.join(path.dirname(fileURLToPath(import.meta.url)), ".engine-test-"));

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

export function getSession() { return currentSession; }
export function getSessionGeneration() { return currentGen; }
export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
`;
const sessionStubPath = path.join(testDirectory, "sessionStub.mjs");
fs.writeFileSync(sessionStubPath, sessionStubCode);

const gameTypesPath = compileTs("./engine/gameTypes.ts", "gameTypes.mjs");
const gameCatalogPath = compileTs("./engine/gameCatalog.ts", "gameCatalog.mjs", [
  [/from\s+['"]\.\/gameTypes['"]/g, "from './gameTypes.mjs'"],
]);
const gameAccessPath = compileTs("./engine/gameAccess.ts", "gameAccess.mjs", [
  [/from\s+['"]\.\.\/\.\.\/\.\.\/auth\/session['"]/g, "from './sessionStub.mjs'"],
  [/from\s+['"]\.\/gameTypes['"]/g, "from './gameTypes.mjs'"],
]);
const gameRealtimePath = compileTs("./engine/gameRealtime.ts", "gameRealtime.mjs", [
  [/from\s+['"]\.\/gameTypes['"]/g, "from './gameTypes.mjs'"],
]);

const sessionStub = await import(pathToFileURL(sessionStubPath));
const gameTypes = await import(pathToFileURL(gameTypesPath));
const gameCatalog = await import(pathToFileURL(gameCatalogPath));
const gameAccess = await import(pathToFileURL(gameAccessPath));
const gameRealtime = await import(pathToFileURL(gameRealtimePath));

after(() => fs.rmSync(testDirectory, { recursive: true, force: true }));

const ROOM_ID = "9d719321-3e10-411d-93ad-0411e2f3e984";
const HOST_ID = "4251cc03-c9a7-42ac-a3d1-e75850417ab4";
const GUEST_ID = "df9c1a30-2d69-4e76-9c02-2eeb748341d2";
const MSG_ID = "11111111-1111-4111-8111-111111111111";
const CLIENT_MSG_ID = "22222222-2222-4222-8222-222222222222";

function makeStateEvent(overrides = {}) {
  return {
    type: "GAME_STATE",
    roomId: ROOM_ID,
    gameType: "battleship",
    revision: 1,
    name: "Hải chiến Test",
    visibility: "PUBLIC",
    inviteCode: "NAV123",
    hiddenState: true,
    mode: "TURN_BASED",
    turnSeconds: 25,
    config: {},
    status: "PLAYING",
    hostUserId: HOST_ID,
    player1: {
      userId: HOST_ID,
      displayName: "Alice",
      avatarKey: null,
      ready: true,
      connected: true,
      rematchRequested: false,
    },
    player2: {
      userId: GUEST_ID,
      displayName: "Bob",
      avatarKey: null,
      ready: true,
      connected: true,
      rematchRequested: false,
    },
    spectators: [],
    currentTurn: "P1",
    turnDeadlineEpochMs: Date.now() + 25000,
    winner: null,
    winReason: null,
    scoreP1: 0,
    scoreP2: 0,
    draws: 0,
    inMatchScoreP1: 0,
    inMatchScoreP2: 0,
    state: { phase: "SETUP", p1Ready: false, p2Ready: false },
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
    const subscription = [...this.subscriptions].find(([, d]) => d === destination)?.[0];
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
  terminate() { this.close(1006, "terminated"); }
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

describe("shared gameTypes & catalog", () => {
  it("contains all 19 games and resolves caro alias to gomoku", () => {
    assert.equal(gameCatalog.ORDERED_GAME_LIST.length, 19);
    assert.equal(gameCatalog.resolveGameSlug("solo-arena"), "solo-arena");
    assert.equal(gameCatalog.resolveGameSlug("caro"), "gomoku");
    assert.equal(gameCatalog.resolveGameSlug("connect-four"), "connect-four");
    assert.equal(gameCatalog.resolveGameSlug("mancala"), "mancala");
    assert.equal(gameCatalog.resolveGameSlug("ultimate-ttt"), "ultimate-ttt");
    assert.equal(gameCatalog.resolveGameSlug("checkers"), "checkers");
    assert.equal(gameCatalog.resolveGameSlug("hex"), "hex");
    assert.equal(gameCatalog.resolveGameSlug("word-duel"), "word-duel");
    assert.equal(gameCatalog.resolveGameSlug("monopoly"), "monopoly");
    assert.equal(gameCatalog.resolveGameSlug("ludo"), "ludo");
    assert.equal(gameCatalog.resolveGameSlug("werewolf"), "werewolf");
    assert.equal(gameCatalog.resolveGameSlug("unknown"), null);
  });

  it("supports P1..P6 slots and GAME_EMOTE parsing", () => {
    assert.deepEqual(gameTypes.slotsForMaxPlayers(6), ["P1", "P2", "P3", "P4", "P5", "P6"]);
    const emote = gameTypes.parseGameServerEvent(JSON.stringify({
      type: "GAME_EMOTE",
      roomId: ROOM_ID,
      senderId: HOST_ID,
      senderSlot: "P5",
      displayName: "Minh",
      emoteCode: "FIRE",
      sentAt: "2026-12-21T08:00:00Z",
    }));
    assert.equal(emote.type, "GAME_EMOTE");
    assert.equal(emote.senderSlot, "P5");
    assert.equal(emote.emoteCode, "FIRE");
    assert.throws(() => gameTypes.parseGameServerEvent(JSON.stringify({
      type: "GAME_EMOTE",
      roomId: ROOM_ID,
      senderId: HOST_ID,
      senderSlot: "P1",
      displayName: "Minh",
      emoteCode: "INVALID",
      sentAt: "2026-12-21T08:00:00Z",
    })));
  });

  it("parses GAME_STATE and GAME_CATALOG entries and rejects invalid payloads", () => {
    const parsed = gameTypes.parseGameServerEvent(JSON.stringify(makeStateEvent()));
    assert.equal(parsed.type, "GAME_STATE");
    assert.equal(parsed.hiddenState, true);
    assert.equal(parsed.inMatchScoreP1, 0);

    const monoParsed = gameTypes.parseGameServerEvent(JSON.stringify(makeStateEvent({
      gameType: "monopoly",
      hiddenState: false,
      status: "PLAYING",
      maxPlayers: 4,
      currentTurn: "P3",
      seats: {
        P1: { userId: HOST_ID, displayName: "An", avatarKey: null, ready: true, connected: true, rematchRequested: false, bot: false, botDifficulty: null },
        P2: { userId: GUEST_ID, displayName: "Bot Hải Âu", avatarKey: "char:v1:p1:h2:o9:a2:u2", ready: true, connected: true, rematchRequested: true, bot: true, botDifficulty: "HARD" },
        P3: { userId: "33333333-3333-4333-8333-333333333333", displayName: "Chi", avatarKey: null, ready: true, connected: true, rematchRequested: false },
        P4: null,
      },
      inMatchScores: { P1: 1500, P2: 1400, P3: 1800, P4: 0 },
    })));
    assert.equal(monoParsed.gameType, "monopoly");
    assert.equal(monoParsed.maxPlayers, 4);
    assert.equal(monoParsed.currentTurn, "P3");
    assert.equal(monoParsed.seats.P2?.bot, true);
    assert.equal(monoParsed.seats.P2?.botDifficulty, "HARD");
    assert.equal(monoParsed.seats.P3?.displayName, "Chi");
    assert.equal(monoParsed.inMatchScores.P3, 1800);

    const monoWin = gameTypes.parseGameServerEvent(JSON.stringify(makeStateEvent({
      gameType: "monopoly",
      hiddenState: false,
      status: "FINISHED",
      winner: "P1",
      winReason: "BANKRUPTCY",
    })));
    assert.equal(monoWin.winReason, "BANKRUPTCY");

    const arenaWin = gameTypes.parseGameServerEvent(JSON.stringify(makeStateEvent({
      gameType: "solo-arena",
      hiddenState: false,
      mode: "SIMULTANEOUS",
      status: "FINISHED",
      winner: "P1",
      winReason: "KO",
    })));
    assert.equal(arenaWin.gameType, "solo-arena");
    assert.equal(arenaWin.winReason, "KO");

    assert.throws(() => gameTypes.parseGameServerEvent(JSON.stringify(makeStateEvent({ gameType: "bad" }))));
    assert.throws(() => gameTypes.parseGameCatalogEntry({ id: "gomoku", name: 123 }));
  });
});

describe("gameAccess invite retention across /games/:gameType/:roomId", () => {
  afterEach(() => {
    gameAccess.clearGameAccess();
    sessionStub.__setTestSession({ status: "anonymous", user: null, error: "" });
  });

  it("retains invite code on matching game room path and clears on route leave", () => {
    sessionStub.__setTestSession({ status: "authenticated", user: { id: HOST_ID }, error: "" });
    const gen = sessionStub.getSessionGeneration();

    gameAccess.grantGameAccess(ROOM_ID, "ab12cd", HOST_ID, gen);
    assert.equal(gameAccess.getGameAccess(ROOM_ID)?.inviteCode, "AB12CD");

    gameAccess.retainGameAccessForPath(`/games/battleship/${ROOM_ID}`);
    assert.equal(gameAccess.getGameAccess(ROOM_ID)?.inviteCode, "AB12CD");

    gameAccess.retainGameAccessForPath("/games/battleship");
    assert.equal(gameAccess.getGameAccess(ROOM_ID), null);
  });
});

describe("createGameClient shared STOMP transport", () => {
  const clients = [];
  afterEach(() => {
    while (clients.length) clients.pop().disconnect();
  });

  it("handles hidden-state personal updates via /user/queue/game and sends /action payloads", async () => {
    let socket;
    const snapshots = [];
    const client = gameRealtime.createGameClient({
      roomId: ROOM_ID,
      userId: HOST_ID,
      url: "ws://localhost:8080/ws-room",
      getToken: async () => "jwt-token",
      onChange: (snap) => snapshots.push(snap),
      webSocketFactory: () => {
        socket = new FakeWebSocket();
        return socket;
      },
    });
    clients.push(client);
    client.connect();

    await waitFor(
      () => socket?.frames.some((f) => f.command === "SEND" && f.headers.destination === `/app/games/${ROOM_ID}/join`),
      "join frame",
    );

    socket.message("/user/queue/game", makeStateEvent({ revision: 1 }));
    socket.message("/user/queue/game", {
      type: "GAME_CHAT_HISTORY",
      roomId: ROOM_ID,
      messages: [
        {
          id: MSG_ID,
          roomId: ROOM_ID,
          senderId: HOST_ID,
          senderDisplayName: "Alice",
          senderAvatarKey: null,
          content: "Chúc chơi vui!",
          sentAt: "2026-12-09T02:00:00Z",
          sequence: 1,
          clientMessageId: CLIENT_MSG_ID,
        },
      ],
    });

    await waitFor(() => snapshots.at(-1)?.connection === "connected", "connected state");
    assert.ok(client.sendAction("AUTO_PLACE", {}));
    assert.ok(client.addBot("P2", "HARD"));
    assert.ok(client.removeBot("P2"));

    const addBotFrame = socket.frames.find((f) => f.command === "SEND" && f.headers.destination === `/app/games/${ROOM_ID}/bot/add`);
    assert.ok(addBotFrame);
    assert.equal(JSON.parse(addBotFrame.body).difficulty, "HARD");
    const removeBotFrame = socket.frames.find((f) => f.command === "SEND" && f.headers.destination === `/app/games/${ROOM_ID}/bot/remove`);
    assert.ok(removeBotFrame);
    assert.equal(JSON.parse(removeBotFrame.body).slot, "P2");

    const actionFrame = socket.frames.find((f) => f.command === "SEND" && f.headers.destination === `/app/games/${ROOM_ID}/action`);
    assert.ok(actionFrame);
    const body = JSON.parse(actionFrame.body);
    assert.equal(body.actionType, "AUTO_PLACE");
    assert.ok(body.clientActionId);

    // Personal update rev 2 arrives on /user/queue/game (for hidden-state games)
    socket.message("/user/queue/game", makeStateEvent({
      revision: 2,
      state: { phase: "BATTLE", p1Ready: true, p2Ready: true },
    }));
    assert.equal(snapshots.at(-1).state.state.phase, "BATTLE");

    client.disconnect();
    assert.ok(socket.frames.some((f) => f.command === "SEND" && f.headers.destination === `/app/games/${ROOM_ID}/leave`));
  });
});
