import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import ts from "typescript";

const testDirectory = fs.mkdtempSync(path.join(path.dirname(fileURLToPath(import.meta.url)), ".realtime-test-"));
const chatSource = fs.readFileSync(new URL("./roomChat.ts", import.meta.url), "utf8");
const compiledChat = ts.transpileModule(chatSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText;
fs.writeFileSync(path.join(testDirectory, "roomChat.mjs"), compiledChat);

const source = fs.readFileSync(new URL("./realtime.ts", import.meta.url), "utf8")
  .replace(/from ['"]\.\/roomChat['"]/g, "from './roomChat.mjs'");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText;
const modulePath = path.join(testDirectory, "realtime.mjs");
fs.writeFileSync(modulePath, compiled);
const { createRoomPresence, parsePresenceSnapshot } = await import(pathToFileURL(modulePath));

after(() => fs.rmSync(testDirectory, { recursive: true, force: true }));

const ROOM_ID = "6d719321-3e10-411d-93ad-0411e2f3e984";
const USER_ID = "4251cc03-c9a7-42ac-a3d1-e75850417ab4";
const OTHER_USER_ID = "df9c1a30-2d69-4e76-9c02-2eeb748341d2";
const sessions = [];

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
  return `${command}\n${Object.entries(headers).map(([key, value]) => `${key}:${value}`).join("\n")}\n\n${body}\0`;
}

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor({ autoAcknowledgeLeave = true } = {}) {
    this.readyState = FakeWebSocket.CONNECTING;
    this.url = "ws://localhost:8080/ws-room";
    this.protocol = "";
    this.extensions = "";
    this.binaryType = "blob";
    this.autoAcknowledgeLeave = autoAcknowledgeLeave;
    this.frames = [];
    this.subscriptions = new Map();
    this.pendingCommands = [];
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
    } else if (frame.command === "SEND" && frame.headers.destination.endsWith("/leave") && this.autoAcknowledgeLeave) {
      this.pendingCommands.push("leave");
      globalThis.queueMicrotask(() => {
        let revision = 100;
        while (this.pendingCommands.length) this.message("/user/queue/presence", snapshot(revision++));
      });
    } else if (frame.command === "SEND" && frame.headers.destination.startsWith("/app/rooms/") && !frame.headers.destination.includes("/chat/")) {
      this.pendingCommands.push(frame.headers.destination.split("/").at(-1));
    } else if (frame.command === "DISCONNECT" && frame.headers.receipt) {
      globalThis.queueMicrotask(() => {
        this.receipt(frame.headers.receipt);
        this.close();
      });
    }
  }

  receive(raw) {
    if (this.readyState === FakeWebSocket.OPEN) this.onmessage?.({ data: raw, target: this });
  }

  receipt(id) {
    this.receive(serializeFrame("RECEIPT", { "receipt-id": id }));
  }

  message(destination, body) {
    const subscription = [...this.subscriptions]
      .find(([, subscribedDestination]) => subscribedDestination === destination)?.[0];
    assert.ok(subscription, `No active subscription for ${destination}`);
    if (destination === "/user/queue/presence") this.pendingCommands.shift();
    this.receive(serializeFrame("MESSAGE", {
      subscription,
      destination,
      "message-id": `message-${this.frames.length}`,
    }, typeof body === "string" ? body : JSON.stringify(body)));
  }

  close(code = 1000, reason = "closed") {
    if (this.readyState === FakeWebSocket.CLOSED) return;
    this.readyState = FakeWebSocket.CLOSED;
    globalThis.queueMicrotask(() => this.onclose?.({ code, reason, wasClean: true, target: this }));
  }

  terminate() { this.close(1006, "terminated"); }
}

function snapshot(revision, users = [{ userId: USER_ID, displayName: "An", avatarKey: null, status: "IDLE" }]) {
  return { type: "SNAPSHOT", roomId: ROOM_ID, revision, onlineCount: users.length, users };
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

function makePresence({ autoAcknowledgeLeave = true, token = async () => "access-token", ...options } = {}) {
  const sockets = [];
  const states = [];
  const chatStates = [];
  const presence = createRoomPresence({
    roomId: ROOM_ID,
    url: "ws://localhost:8080/ws-room",
    getToken: token,
    onChange: (state) => states.push(state),
    onChatChange: (chatState) => chatStates.push(chatState),
    webSocketFactory: () => {
      const socket = new FakeWebSocket({ autoAcknowledgeLeave });
      sockets.push(socket);
      return socket;
    },
    ...options,
  });
  sessions.push(presence);
  return {
    presence,
    sockets,
    states,
    chatStates,
    get state() { return states.at(-1); },
    get chatState() { return chatStates.at(-1); },
  };
}

async function waitForSocket(session, index = 0, timeoutMs = 800) {
  await waitFor(() => session.sockets.length > index, `socket ${index + 1} created`, timeoutMs);
  const socket = session.sockets[index];
  await waitFor(() => socket.frames.some((frame) => frame.command === "CONNECT"), "CONNECT sent");
  return socket;
}

async function establish(session, socket, firstRevision = 1, secondRevision = 2) {
  await waitFor(() => socket.frames.filter((frame) => frame.command === "SUBSCRIBE").length >= 3,
    "all user queue subscriptions sent");
  await waitFor(() => socket.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/join")).length === 1,
    "initial JOIN sent");
  socket.message("/user/queue/presence", snapshot(firstRevision));
  await waitFor(() => socket.frames.some((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination === `/topic/rooms/${ROOM_ID}/presence`),
    "room topic subscription sent");
  await waitFor(() => socket.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/join")).length === 2,
    "resync JOIN sent");
  socket.message("/user/queue/presence", snapshot(secondRevision));
  await waitFor(() => session.state?.connection === "connected"
    && socket.frames.some((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination === `/topic/rooms/${ROOM_ID}/chat`)
    && socket.frames.some((frame) => frame.command === "SEND" && frame.headers.destination === `/app/rooms/${ROOM_ID}/chat/history`),
    "presence and chat ready");
}

afterEach(async () => {
  for (const session of sessions.splice(0)) session.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 5));
});

describe("parsePresenceSnapshot", () => {
  it("accepts complete snapshots and rejects malformed, inconsistent, or duplicate users", () => {
    const valid = snapshot(0, [
      { userId: USER_ID, displayName: "An", avatarKey: null, status: "IDLE" },
      { userId: OTHER_USER_ID, displayName: "Bình", avatarKey: "avatar-2", status: "STUDYING" },
    ]);
    assert.deepEqual(parsePresenceSnapshot(JSON.stringify(valid)), valid);
    for (const invalid of [
      "{not json",
      { ...valid, roomId: "room-1" },
      { ...valid, revision: -1 },
      { ...valid, onlineCount: 3 },
      { ...valid, users: [{ ...valid.users[0], status: "PAUSED" }] },
      { ...valid, users: [{ ...valid.users[0], avatarKey: 42 }] },
      { ...valid, users: [valid.users[0], { ...valid.users[0], userId: USER_ID.toUpperCase() }] },
    ]) {
      assert.throws(() => parsePresenceSnapshot(typeof invalid === "string" ? invalid : JSON.stringify(invalid)));
    }
  });
});

describe("createRoomPresence STOMP session", () => {
  it("authenticates CONNECT and orders subscriptions and JOIN snapshots without broker receipts", async () => {
    const session = makePresence({ inviteCode: "ABC123" });
    session.presence.connect();
    session.presence.connect();
    const socket = await waitForSocket(session);

    assert.equal(socket.frames.filter((frame) => frame.command === "CONNECT").length, 1);
    assert.equal(socket.frames.find((frame) => frame.command === "CONNECT").headers.Authorization, "Bearer access-token");
    await waitFor(() => socket.frames.filter((frame) => frame.command === "SUBSCRIBE").length === 3, "three user subscriptions");
    assert.deepEqual(socket.frames.filter((frame) => frame.command === "SUBSCRIBE").map((frame) => frame.headers.destination).sort(),
      ["/user/queue/chat", "/user/queue/errors", "/user/queue/presence"]);
    const userSubscribes = socket.frames.filter((frame) => frame.command === "SUBSCRIBE");
    assert.ok(userSubscribes.every((frame) => !("receipt" in frame.headers)), "simple broker subscriptions do not request unsupported receipts");
    const firstJoinIndex = socket.frames.findIndex((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/join"));
    assert.ok(userSubscribes.every((frame) => socket.frames.indexOf(frame) < firstJoinIndex),
      "user subscriptions precede JOIN on the ordered STOMP connection");
    const firstJoin = socket.frames.find((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/join"));
    assert.equal(firstJoin.headers.destination, `/app/rooms/${ROOM_ID}/join`);
    assert.deepEqual(JSON.parse(firstJoin.body), { inviteCode: "ABC123" });
    assert.equal(socket.frames.some((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination.startsWith("/topic/")), false,
      "room topic waits for first JOIN snapshot");

    socket.message("/user/queue/presence", snapshot(4));
    await waitFor(() => socket.frames.some((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination.startsWith("/topic/")), "topic SUBSCRIBE");
    const topic = socket.frames.find((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination.startsWith("/topic/"));
    const secondJoinIndex = socket.frames.findIndex((frame, index) => index > firstJoinIndex && frame.command === "SEND" && frame.headers.destination.endsWith("/join"));
    assert.ok(socket.frames.indexOf(topic) < secondJoinIndex, "topic SUBSCRIBE precedes the ordered resync JOIN");
    assert.equal("receipt" in topic.headers, false);
    socket.message("/user/queue/presence", snapshot(5));
    await waitFor(() => session.state.connection === "connected", "connected after second JOIN snapshot");
    await waitFor(() => socket.frames.some((frame) => frame.command === "SEND" && frame.headers.destination === `/app/rooms/${ROOM_ID}/chat/history`), "chat history requested after resync");
    const chatTopic = socket.frames.find((frame) => frame.command === "SUBSCRIBE" && frame.headers.destination === `/topic/rooms/${ROOM_ID}/chat`);
    const historySend = socket.frames.find((frame) => frame.command === "SEND" && frame.headers.destination === `/app/rooms/${ROOM_ID}/chat/history`);
    assert.ok(chatTopic && historySend);
    assert.ok(socket.frames.indexOf(chatTopic) < socket.frames.indexOf(historySend), "chat topic SUBSCRIBE precedes chat history request");
    assert.equal(socket.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/join")).length, 2);
  });

  it("replaces room state with full snapshots, discards stale revisions, and sends each desired status once", async () => {
    const session = makePresence({ userId: USER_ID });
    session.presence.setStatus("STUDYING");
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket, 10, 11);

    const statusSends = () => socket.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/status"));
    assert.equal(statusSends().length, 1, "pre-connect status sent once after ready");
    assert.deepEqual(JSON.parse(statusSends()[0].body), { status: "STUDYING" });
    session.presence.setStatus("STUDYING");
    assert.equal(statusSends().length, 1, "repeated status does not publish again");

    const fullSnapshot = snapshot(12, [
      { userId: OTHER_USER_ID, displayName: "Bình", avatarKey: "avatar-2", status: "BREAK" },
      { userId: USER_ID, displayName: "An", avatarKey: null, status: "STUDYING" },
    ]);
    socket.message(`/topic/rooms/${ROOM_ID}/presence`, fullSnapshot);
    assert.deepEqual(session.state.snapshot, fullSnapshot, "snapshot replaces the complete user list");
    socket.message(`/topic/rooms/${ROOM_ID}/presence`, snapshot(9, []));
    assert.deepEqual(session.state.snapshot, fullSnapshot, "older room revision is ignored");

    session.presence.setStatus("BREAK");
    session.presence.setStatus("BREAK");
    assert.equal(statusSends().length, 2);
    assert.deepEqual(JSON.parse(statusSends()[1].body), { status: "BREAK" });
    socket.message(`/topic/rooms/${ROOM_ID}/presence`, snapshot(13, [
      { userId: USER_ID, displayName: "An", avatarKey: null, status: "IDLE" },
    ]));
    session.presence.setStatus("BREAK");
    assert.equal(statusSends().length, 3, "same status from the prior tab choice can be selected after another tab changes self status");
    assert.deepEqual(JSON.parse(statusSends()[2].body), { status: "BREAK" });
  });

  it("keeps latest timer intent across snapshots and reconnect without status loops", async () => {
    const session = makePresence({ userId: USER_ID });
    session.presence.connect();
    const first = await waitForSocket(session);
    await establish(session, first);
    const sends = (socket) => socket.frames.filter((frame) => frame.command === 'SEND' && frame.headers.destination.endsWith('/status'));
    session.presence.setTimerStatus('STUDYING');
    for (let i = 0; i < 20; i++) session.presence.setTimerStatus('STUDYING');
    assert.equal(sends(first).length, 1);
    first.message(`/topic/rooms/${ROOM_ID}/presence`, snapshot(3, [{ userId: USER_ID, displayName: 'An', avatarKey: null, status: 'IDLE' }]));
    assert.equal(session.state.snapshot.users[0].status, 'IDLE', 'server snapshot remains authoritative');
    assert.equal(sends(first).length, 1, 'incoming snapshot must not provoke status fight');
    first.close(1006, 'network lost');
    await waitFor(() => session.state.connection === 'reconnecting', 'reconnecting');
    session.presence.setTimerStatus('BREAK');
    const second = await waitForSocket(session, 1, 2500);
    await establish(session, second);
    assert.deepEqual(sends(second).map((frame) => JSON.parse(frame.body)), [{ status: 'BREAK' }]);
    session.presence.setTimerStatus('IDLE');
    session.presence.setTimerStatus(null);
    assert.deepEqual(sends(second).map((frame) => JSON.parse(frame.body)), [{ status: 'BREAK' }, { status: 'IDLE' }]);
  });

  it("rejects invalid and duplicate-user snapshots as protocol errors without exposing payloads", async () => {
    const session = makePresence({ autoAcknowledgeLeave: false });
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    const secret = "private backend exception text";
    socket.message(`/topic/rooms/${ROOM_ID}/presence`, {
      ...snapshot(3),
      users: [snapshot(3).users[0], { ...snapshot(3).users[0] }],
      onlineCount: 2,
      debug: secret,
    });
    await waitFor(() => session.state.connection === "error", "protocol error state");
    assert.equal(session.state.errorCode, "PROTOCOL");
    assert.equal(session.state.error.includes(secret), false);
    assert.equal(socket.frames.some((frame) => frame.command === "DISCONNECT"), true);
  });

  it("reauthenticates and resubscribes once after reconnect, resets revisions, and replays status", async () => {
    const tokens = ["token-one", "token-two"];
    const session = makePresence({ token: async () => tokens.shift() });
    session.presence.setStatus("BREAK");
    session.presence.connect();
    const first = await waitForSocket(session);
    await establish(session, first, 98, 99);
    assert.equal(first.frames.find((frame) => frame.command === "CONNECT").headers.Authorization, "Bearer token-one");
    assert.equal(first.frames.filter((frame) => frame.command === "SUBSCRIBE").length, 5);

    first.close(1006, "network lost");
    await waitFor(() => session.state.connection === "reconnecting", "reconnecting state");
    const second = await waitForSocket(session, 1, 2500);
    assert.equal(second.frames.find((frame) => frame.command === "CONNECT").headers.Authorization, "Bearer token-two");
    await waitFor(() => second.frames.filter((frame) => frame.command === "SUBSCRIBE").length === 3, "fresh user subscriptions");
    assert.deepEqual(second.frames.filter((frame) => frame.command === "SUBSCRIBE").map((frame) => frame.headers.destination).sort(),
      ["/user/queue/chat", "/user/queue/errors", "/user/queue/presence"]);
    await establish(session, second, 1, 2);
    assert.equal(session.state.snapshot.revision, 2, "new connection accepts revisions below the previous connection");
    assert.equal(second.frames.filter((frame) => frame.command === "SUBSCRIBE").length, 5,
      "each destination subscribed once for the new connection");
    const statusSends = second.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/status"));
    assert.equal(statusSends.length, 1);
    assert.deepEqual(JSON.parse(statusSends[0].body), { status: "BREAK" });
  });

  it("cancels a pending token lookup on disconnect without opening a socket", async () => {
    let resolveToken;
    const session = makePresence({ token: () => new Promise((resolve) => { resolveToken = resolve; }) });
    session.presence.connect();
    await waitFor(() => typeof resolveToken === "function", "token lookup started");
    session.presence.disconnect();
    resolveToken("late-token");
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(session.sockets.length, 0);
    assert.equal(session.state.connection, "disconnected");
  });

  it("sends LEAVE, waits for its acknowledgement, unsubscribes, then deactivates STOMP", async () => {
    const session = makePresence({ autoAcknowledgeLeave: false });
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    session.presence.disconnect();

    await waitFor(() => socket.frames.some((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/leave")), "LEAVE sent");
    const leaveIndex = socket.frames.findIndex((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/leave"));
    assert.deepEqual(JSON.parse(socket.frames[leaveIndex].body), {});
    assert.equal(socket.frames.some((frame) => frame.command === "UNSUBSCRIBE"), false,
      "subscriptions stay until LEAVE is acknowledged");
    socket.message("/user/queue/presence", snapshot(3));
    await waitFor(() => socket.frames.some((frame) => frame.command === "DISCONNECT"), "STOMP deactivation");
    const unsubscribeIndices = socket.frames.map((frame, index) => frame.command === "UNSUBSCRIBE" ? index : -1).filter((index) => index >= 0);
    assert.equal(unsubscribeIndices.length, 5);
    assert.ok(unsubscribeIndices.every((index) => index > leaveIndex));
    assert.ok(socket.frames.findIndex((frame) => frame.command === "DISCONNECT") > unsubscribeIndices.at(-1));
    await waitFor(() => socket.readyState === FakeWebSocket.CLOSED, "transport closed");
  });

  it("ignores a pending status acknowledgement while leaving and cleans up only after the LEAVE acknowledgement", async () => {
    const session = makePresence({ autoAcknowledgeLeave: false });
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    session.presence.setStatus("STUDYING");
    assert.equal(socket.pendingCommands.at(-1), "status");

    session.presence.disconnect();
    await waitFor(() => socket.pendingCommands.at(-1) === "leave", "LEAVE queued after status");
    socket.message("/user/queue/presence", snapshot(3));
    assert.equal(socket.pendingCommands[0], "leave", "first ordered snapshot acknowledges pending status, not LEAVE");
    assert.equal(socket.frames.some((frame) => frame.command === "UNSUBSCRIBE"), false,
      "unsubscribing before LEAVE acknowledgement could retain server room membership");

    socket.message("/user/queue/presence", snapshot(4));
    await waitFor(() => socket.frames.some((frame) => frame.command === "DISCONNECT"), "LEAVE acknowledgement cleanup");
    assert.equal(socket.pendingCommands.length, 0);
    assert.equal(socket.frames.filter((frame) => frame.command === "UNSUBSCRIBE").length, 5);
  });

  it("maps business errors, hides raw details, and stops reconnect attempts", async () => {
    const session = makePresence();
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    socket.message("/user/queue/errors", { code: "ROOM_FULL", message: "secret backend stack" });
    await waitFor(() => session.state.connection === "error", "business error state");
    assert.equal(session.state.errorCode, "ROOM_FULL");
    assert.match(session.state.error, /đầy/i);
    assert.equal(session.state.error.includes("secret backend stack"), false);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(session.sockets.length, 1, "business failures do not start another connection");
  });

  it("hides STOMP protocol error details and stops reconnect attempts", async () => {
    const session = makePresence();
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    socket.receive(serializeFrame("ERROR", { message: "secret protocol details" }, "secret broker traceback"));
    await waitFor(() => session.state.connection === "error", "protocol error state");
    assert.equal(session.state.errorCode, "PROTOCOL");
    assert.equal(session.state.error.includes("secret"), false);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(session.sockets.length, 1, "protocol failures do not start another connection");
  });

  it("does not reconnect after disconnect while the transport is dropping", async () => {
    const session = makePresence({ autoAcknowledgeLeave: false });
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    session.presence.disconnect();
    await waitFor(() => socket.frames.some((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/leave")), "LEAVE sent");
    socket.close(1006, "network dropped during leave");
    await new Promise((resolve) => setTimeout(resolve, 1100));
    assert.equal(session.sockets.length, 1, "stopped sessions do not schedule reconnects after transport close");
    assert.equal(session.state.connection, "disconnected");
  });
});

function chatMessage({
  id = "11111111-1111-4111-8111-111111111111",
  roomId = ROOM_ID,
  senderId = OTHER_USER_ID,
  displayName = "Bình",
  avatarKey = null,
  content = "Chào cả phòng",
  sentAt = "2026-12-05T10:00:00.000Z",
  sequence = 1,
  clientMessageId = "22222222-2222-4222-8222-222222222222",
} = {}) {
  return { id, roomId, senderId, displayName, avatarKey, content, sentAt, sequence, clientMessageId };
}

describe("createRoomPresence room chat", () => {
  it("loads history after resync, deduplicates ack + topic broadcast, enforces single pending, and tracks unread accurately", async () => {
    const session = makePresence({ userId: USER_ID });
    assert.equal(session.presence.sendChatMessage("Quá sớm").ok, false);
    assert.equal(session.chatState.errorCode, "CHAT_NOT_READY");

    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);
    assert.equal(session.chatState.ready, true);
    assert.equal(session.chatState.historySynced, false);

    socket.message("/user/queue/chat", {
      type: "CHAT_HISTORY",
      roomId: ROOM_ID,
      messages: [
        chatMessage({ id: "11111111-1111-4111-8111-000000000001", sequence: 1, content: "Tin cũ 1" }),
        chatMessage({ id: "11111111-1111-4111-8111-000000000002", sequence: 2, content: "Tin cũ 2" }),
      ],
    });
    assert.equal(session.chatState.historySynced, true);
    assert.equal(session.chatState.messages.length, 2);
    assert.equal(session.chatState.unreadCount, 0);
    assert.equal(session.chatState.lastLiveMessage, null);

    const liveOther = chatMessage({
      id: "11111111-1111-4111-8111-000000000003",
      sequence: 3,
      content: "Mọi người học vui!",
    });
    socket.message(`/topic/rooms/${ROOM_ID}/chat`, { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: liveOther });
    assert.equal(session.chatState.unreadCount, 1);
    assert.equal(session.chatState.lastLiveMessage?.id, liveOther.id);

    // Duplicate broadcast is ignored for both message list and unread count.
    socket.message(`/topic/rooms/${ROOM_ID}/chat`, { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: liveOther });
    assert.equal(session.chatState.messages.length, 3);
    assert.equal(session.chatState.unreadCount, 1);

    // Send own message; only one pending allowed at a time.
    const send1 = session.presence.sendChatMessage("  Tập trung nào!  ");
    assert.equal(send1.ok, true);
    assert.equal(session.presence.sendChatMessage("Gửi chồng").ok, false);
    const chatSends = socket.frames.filter((frame) => frame.command === "SEND" && frame.headers.destination === `/app/rooms/${ROOM_ID}/chat/send`);
    assert.equal(chatSends.length, 1);
    assert.deepEqual(JSON.parse(chatSends[0].body), { clientMessageId: send1.clientMessageId, content: "Tập trung nào!" });
    assert.equal(session.chatState.pending?.clientMessageId, send1.clientMessageId);

    const selfMsg = chatMessage({
      id: "11111111-1111-4111-8111-000000000004",
      senderId: USER_ID,
      displayName: "An",
      content: "Tập trung nào!",
      sequence: 4,
      clientMessageId: send1.clientMessageId,
    });
    socket.message("/user/queue/chat", { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: selfMsg });
    socket.message(`/topic/rooms/${ROOM_ID}/chat`, { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: selfMsg });
    assert.equal(session.chatState.pending, null);
    assert.equal(session.chatState.lastAcceptedClientMessageId, send1.clientMessageId);
    assert.equal(session.chatState.messages.length, 4);
    assert.equal(session.chatState.unreadCount, 1, "own message does not increment unread");

    session.presence.setChatOpen(true);
    assert.equal(session.chatState.unreadCount, 0);
    socket.message(`/topic/rooms/${ROOM_ID}/chat`, {
      type: "CHAT_MESSAGE",
      roomId: ROOM_ID,
      message: chatMessage({ id: "11111111-1111-4111-8111-000000000005", sequence: 5, content: "Đang mở drawer" }),
    });
    assert.equal(session.chatState.unreadCount, 0, "live messages while open do not increment unread");
  });

  it("treats CHAT_ERROR and malformed chat frames as non-fatal and keeps presence ACK FIFO intact", async () => {
    let clock = 1000;
    const session = makePresence({ autoAcknowledgeLeave: false, userId: USER_ID, now: () => clock });
    session.presence.connect();
    const socket = await waitForSocket(session);
    await establish(session, socket);

    const sent = session.presence.sendChatMessage("Test rate limit");
    assert.equal(sent.ok, true);
    socket.message("/user/queue/chat", {
      type: "CHAT_ERROR",
      roomId: ROOM_ID,
      clientMessageId: sent.clientMessageId,
      code: "CHAT_RATE_LIMITED",
      retryAfter: 3,
    });
    assert.equal(session.state.connection, "connected", "chat error is non-fatal to presence");
    assert.equal(session.chatState.pending, null);
    assert.equal(session.chatState.errorCode, "CHAT_RATE_LIMITED");
    assert.match(session.chatState.error, /3 giây/);

    // Cooldown prevents repeated STOMP send.
    assert.equal(session.presence.sendChatMessage("Retry too fast").ok, false);
    assert.equal(socket.frames.filter((frame) => frame.headers.destination?.endsWith("/chat/send")).length, 1);

    clock += 3001;
    assert.equal(session.presence.sendChatMessage("After cooldown").ok, true);

    // Malformed payloads and wrong-roomId frames are safely ignored.
    socket.message(`/topic/rooms/${ROOM_ID}/chat`, "{broken json");
    socket.message("/user/queue/chat", {
      type: "CHAT_MESSAGE",
      roomId: OTHER_USER_ID,
      message: chatMessage({ roomId: OTHER_USER_ID }),
    });
    assert.equal(session.state.connection, "connected");

    // LEAVE ACK FIFO must not be shifted by earlier chat/history or chat/send commands.
    session.presence.disconnect();
    await waitFor(() => socket.frames.some((frame) => frame.command === "SEND" && frame.headers.destination.endsWith("/leave")), "LEAVE sent");
    assert.deepEqual(socket.pendingCommands, ["leave"]);
    socket.message("/user/queue/presence", snapshot(3));
    await waitFor(() => socket.frames.some((frame) => frame.command === "DISCONNECT"), "clean LEAVE disconnect");
  });

  it("clears pending with safe notice on timeout and resets chat state across reconnect", async () => {
    const session = makePresence({ userId: USER_ID, chatPendingTimeoutMs: 40 });
    session.presence.connect();
    const first = await waitForSocket(session);
    await establish(session, first);

    const sent = session.presence.sendChatMessage("Timeout test");
    assert.equal(sent.ok, true);
    await waitFor(() => session.chatState.pending === null && session.chatState.errorCode === "CHAT_PENDING_TIMEOUT", "pending timeout notice");
    assert.equal(session.state.connection, "connected");

    first.message("/user/queue/chat", {
      type: "CHAT_HISTORY",
      roomId: ROOM_ID,
      messages: [chatMessage({ id: "11111111-1111-4111-8111-000000000009", sequence: 9, content: "Trước khi rớt mạng" })],
    });
    assert.equal(session.chatState.messages.length, 1);

    first.close(1006, "network drop");
    await waitFor(() => session.state.connection === "reconnecting", "reconnecting");
    assert.equal(session.chatState.ready, false);
    assert.equal(session.chatState.messages.length, 0);

    const second = await waitForSocket(session, 1, 2500);
    await establish(session, second, 1, 2);
    assert.equal(session.chatState.ready, true);
    assert.equal(session.chatState.historySynced, false);
    second.message("/user/queue/chat", {
      type: "CHAT_HISTORY",
      roomId: ROOM_ID,
      messages: [chatMessage({ id: "11111111-1111-4111-8111-000000000010", sequence: 10, content: "Sau khi vào lại" })],
    });
    assert.equal(session.chatState.messages.length, 1);
    assert.equal(session.chatState.messages[0].content, "Sau khi vào lại");
  });

  it("handles unsynced history CHAT_ERROR without disconnecting presence, retries on reconnect, and clears timeout banner on late ACK", async () => {
    const session = makePresence({ userId: USER_ID, chatPendingTimeoutMs: 30 });
    session.presence.connect();
    const first = await waitForSocket(session);
    await establish(session, first);

    first.message("/user/queue/chat", {
      type: "CHAT_ERROR",
      roomId: ROOM_ID,
      clientMessageId: null,
      code: "CHAT_UNAVAILABLE",
      retryAfter: 0,
    });
    assert.equal(session.state.connection, "connected");
    assert.equal(session.chatState.ready, false);
    assert.equal(session.chatState.historySynced, true);
    assert.equal(session.chatState.errorCode, "CHAT_UNAVAILABLE");
    assert.equal(session.presence.sendChatMessage("Blocked").ok, false);

    // Reconnect retries history and restores chat readiness.
    first.close(1006, "network drop");
    await waitFor(() => session.state.connection === "reconnecting", "reconnecting");
    const second = await waitForSocket(session, 1, 2500);
    await establish(session, second, 1, 2);
    assert.equal(session.chatState.ready, true);
    assert.equal(session.chatState.historySynced, false);

    // Pre-sync live topic message before CHAT_HISTORY: history duplicate excluded, live-only counted on sync.
    const liveBeforeHistory = chatMessage({
      id: "11111111-1111-4111-8111-000000000011",
      sequence: 11,
      content: "Live trước history",
    });
    const dupHistoryMsg = chatMessage({
      id: "11111111-1111-4111-8111-000000000010",
      sequence: 10,
      content: "Trùng history",
    });
    second.message(`/topic/rooms/${ROOM_ID}/chat`, { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: dupHistoryMsg });
    second.message(`/topic/rooms/${ROOM_ID}/chat`, { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: liveBeforeHistory });
    assert.equal(session.chatState.unreadCount, 0);
    second.message("/user/queue/chat", { type: "CHAT_HISTORY", roomId: ROOM_ID, messages: [dupHistoryMsg] });
    assert.equal(session.chatState.historySynced, true);
    assert.equal(session.chatState.unreadCount, 1);

    // Late self ACK after CHAT_PENDING_TIMEOUT clears the timeout banner.
    const sent = session.presence.sendChatMessage("Late ACK message");
    assert.equal(sent.ok, true);
    await waitFor(() => session.chatState.pending === null && session.chatState.errorCode === "CHAT_PENDING_TIMEOUT", "pending timeout");
    second.message("/user/queue/chat", {
      type: "CHAT_MESSAGE",
      roomId: ROOM_ID,
      message: chatMessage({
        id: "11111111-1111-4111-8111-000000000012",
        senderId: USER_ID,
        displayName: "An",
        content: "Late ACK message",
        sequence: 12,
        clientMessageId: sent.clientMessageId,
      }),
    });
    assert.equal(session.chatState.error, "");
    assert.equal(session.chatState.errorCode, null);
    assert.equal(session.chatState.lastAcceptedClientMessageId, sent.clientMessageId);
  });

  it("ignores stale pending timeout and stale socket callbacks across reconnect", async () => {
    const session = makePresence({ userId: USER_ID, chatPendingTimeoutMs: 1600 });
    session.presence.connect();
    const first = await waitForSocket(session);
    await establish(session, first);

    const oldSend = session.presence.sendChatMessage("Old connection pending");
    assert.equal(oldSend.ok, true);

    // Drop immediately and reconnect before the 1600ms pending timer fires.
    first.close(1006, "drop");
    await waitFor(() => session.state.connection === "reconnecting", "reconnecting");
    const second = await waitForSocket(session, 1, 2500);
    await establish(session, second, 1, 2);

    const newSend = session.presence.sendChatMessage("New connection pending");
    assert.equal(newSend.ok, true);

    // Wait past the old connection's 1600ms timer (while newSend's timer is still active).
    await new Promise((resolve) => setTimeout(resolve, 650));

    // Stale frame on old socket must also be ignored.
    first.onmessage?.({
      data: serializeFrame("MESSAGE", { subscription: "sub-0", destination: "/user/queue/chat" }, JSON.stringify({
        type: "CHAT_HISTORY",
        roomId: ROOM_ID,
        messages: [chatMessage({ id: "11111111-1111-4111-8111-000000000099", sequence: 99, content: "Stale" })],
      })),
      target: first,
    });
    assert.equal(session.chatState.historySynced, false);
    assert.equal(session.chatState.pending?.clientMessageId, newSend.clientMessageId);
    assert.equal(session.chatState.errorCode, null);
  });
});
