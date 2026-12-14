import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addBoundedId,
  applyChatError,
  applyChatHistory,
  applyChatMessage,
  countCodepoints,
  initialChatState,
  MAX_CHAT_CODEPOINTS,
  MAX_CHAT_HISTORY,
  MAX_SEEN_CHAT_IDS,
  MAX_SELF_CLIENT_IDS,
  mergeChatMessages,
  parseRoomChatEvent,
  validateChatContent,
} from "./roomChat.ts";

const ROOM_ID = "6d719321-3e10-411d-93ad-0411e2f3e984";
const USER_ID = "4251cc03-c9a7-42ac-a3d1-e75850417ab4";
const OTHER_USER_ID = "df9c1a30-2d69-4e76-9c02-2eeb748341d2";

function makeMsg(overrides = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    roomId: ROOM_ID,
    senderId: OTHER_USER_ID,
    displayName: "Bình",
    avatarKey: null,
    content: "Xin chào",
    sentAt: "2026-12-05T10:00:00.000Z",
    sequence: 1,
    clientMessageId: "22222222-2222-4222-8222-222222222222",
    ...overrides,
  };
}

describe("validateChatContent & Unicode codepoints", () => {
  it("trims whitespace, allows LF newlines, counts emojis as single codepoints, and enforces 200 codepoints", () => {
    const emojis200 = "😀".repeat(MAX_CHAT_CODEPOINTS);
    assert.equal(emojis200.length, 400);
    assert.equal(countCodepoints(emojis200), 200);
    const ok200 = validateChatContent(`  ${emojis200}\n  `);
    assert.equal(ok200.ok, true);
    if (ok200.ok) {
      assert.equal(ok200.codepoints, 200);
      assert.equal(ok200.content, emojis200);
    }

    const withNewline = validateChatContent("Dòng 1\nDòng 2");
    assert.equal(withNewline.ok, true);

    const over200 = validateChatContent("😀".repeat(MAX_CHAT_CODEPOINTS + 1));
    assert.equal(over200.ok, false);
    if (!over200.ok) assert.equal(over200.code, "CHAT_TOO_LONG");
  });

  it("rejects empty, unsupported control characters, and unpaired surrogates", () => {
    for (const empty of ["", "   \n  "]) {
      const res = validateChatContent(empty);
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.code, "CHAT_EMPTY");
    }

    for (const invalid of [
      "abc\u0000def",
      "abc\tdef",
      "abc\r\ndef",
      "abc\u007fdef",
      "abc\u009fdef",
      "bad\ud800surrogate",
      "bad\udfffsurrogate",
      "\u061Cspoof",
      "\u200Espoof",
      "\u200Fspoof",
      "\u202Aspoof",
      "\u202Espoof",
      "\u2066spoof\u2069",
    ]) {
      const res = validateChatContent(invalid);
      assert.equal(res.ok, false);
      if (!res.ok) assert.equal(res.code, "CHAT_INVALID_PAYLOAD");
    }
  });
});

describe("parseRoomChatEvent", () => {
  it("parses valid CHAT_MESSAGE, CHAT_HISTORY, and CHAT_ERROR events", () => {
    const msg = makeMsg();
    const parsedMsg = parseRoomChatEvent(JSON.stringify({ type: "CHAT_MESSAGE", roomId: ROOM_ID, message: msg }));
    assert.equal(parsedMsg.type, "CHAT_MESSAGE");

    const parsedHistory = parseRoomChatEvent(JSON.stringify({ type: "CHAT_HISTORY", roomId: ROOM_ID, messages: [msg] }));
    assert.equal(parsedHistory.type, "CHAT_HISTORY");

    const parsedErr = parseRoomChatEvent(JSON.stringify({
      type: "CHAT_ERROR",
      roomId: ROOM_ID,
      clientMessageId: null,
      code: "CHAT_RATE_LIMITED",
      retryAfter: 5,
    }));
    assert.equal(parsedErr.type, "CHAT_ERROR");
  });

  it("rejects malformed payloads, mismatched roomId, invalid sequence, and out-of-range retryAfter", () => {
    const msg = makeMsg();
    for (const bad of [
      "{bad json",
      { type: "UNKNOWN", roomId: ROOM_ID },
      { type: "CHAT_MESSAGE", roomId: "not-uuid", message: msg },
      { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: { ...msg, roomId: OTHER_USER_ID } },
      { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: { ...msg, sequence: 0 } },
      { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: { ...msg, displayName: "   " } },
      { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: { ...msg, content: "bad\u0007bell" } },
      { type: "CHAT_MESSAGE", roomId: ROOM_ID, message: { ...msg, content: "bad\u202Abidi" } },
      { type: "CHAT_HISTORY", roomId: ROOM_ID, messages: Array.from({ length: MAX_CHAT_HISTORY + 1 }, (_, i) => makeMsg({ id: `11111111-1111-4111-8111-${String(i + 1).padStart(12, "0")}`, sequence: i + 1 })) },
      { type: "CHAT_ERROR", roomId: ROOM_ID, clientMessageId: null, code: "CHAT_UNAVAILABLE", retryAfter: 11 },
      { type: "CHAT_ERROR", roomId: ROOM_ID, clientMessageId: null, code: "CHAT_UNAVAILABLE", retryAfter: -1 },
      { type: "CHAT_ERROR", roomId: ROOM_ID, clientMessageId: "bad-uuid", code: "CHAT_EMPTY", retryAfter: 0 },
    ]) {
      assert.throws(() => parseRoomChatEvent(typeof bad === "string" ? bad : JSON.stringify(bad)));
    }
  });
});

describe("mergeChatMessages & state reducers", () => {
  it("deduplicates by id, sorts deterministically, and caps history to 50 messages", () => {
    const batch = Array.from({ length: 60 }, (_, idx) => {
      const seq = 60 - idx;
      return makeMsg({
        id: `11111111-1111-4111-8111-${String(seq).padStart(12, "0")}`,
        sequence: seq,
        content: `Tin ${seq}`,
      });
    });
    const merged = mergeChatMessages([batch[59]], batch);
    assert.equal(merged.length, MAX_CHAT_HISTORY);
    assert.equal(merged[0].sequence, 11);
    assert.equal(merged[49].sequence, 60);
  });

  it("tracks history, unread, self ack, and CHAT_ERROR cooldown without losing state", () => {
    let state = { ...initialChatState(), ready: true };
    const seenIds = new Set();
    const selfClientIds = new Set();

    const hist = makeMsg({ id: "11111111-1111-4111-8111-000000000001", sequence: 1 });
    state = applyChatHistory(state, seenIds, [hist]);
    assert.equal(state.historySynced, true);
    assert.equal(state.unreadCount, 0);

    // Duplicate of history on topic does not increment unread.
    const dup = applyChatMessage(state, seenIds, selfClientIds, hist, { selfUserId: USER_ID, isOpen: false, fromTopic: true });
    assert.equal(dup.state.unreadCount, 0);
    assert.equal(dup.isNewLive, false);

    // Pending submit -> error with retryAfter clears matching pending and sets cooldown.
    state = { ...state, pending: { clientMessageId: "33333333-3333-4333-8333-333333333333", content: "hi" } };
    state = applyChatError(state, {
      type: "CHAT_ERROR",
      roomId: ROOM_ID,
      clientMessageId: "33333333-3333-4333-8333-333333333333",
      code: "CHAT_RATE_LIMITED",
      retryAfter: 2.2,
    }, 10000);
    assert.equal(state.pending, null);
    assert.equal(state.cooldownUntil, 12200);
    assert.equal(state.errorCode, "CHAT_RATE_LIMITED");
  });

  it("caps seenIds and selfClientIds FIFO, clears timeout banner on late self ACK, settles history error, and counts pre-sync live others accurately", () => {
    const seenIds = new Set();
    for (let i = 1; i <= MAX_SEEN_CHAT_IDS + 10; i++) {
      addBoundedId(seenIds, `id-${i}`, MAX_SEEN_CHAT_IDS);
    }
    assert.equal(seenIds.size, MAX_SEEN_CHAT_IDS);
    assert.equal(seenIds.has("id-1"), false);
    assert.equal(seenIds.has("id-10"), false);
    assert.equal(seenIds.has("id-11"), true);
    assert.equal(seenIds.has(`id-${MAX_SEEN_CHAT_IDS + 10}`), true);

    const selfIds = new Set();
    for (let i = 1; i <= MAX_SELF_CLIENT_IDS + 5; i++) {
      addBoundedId(selfIds, `client-${i}`, MAX_SELF_CLIENT_IDS);
    }
    assert.equal(selfIds.size, MAX_SELF_CLIENT_IDS);
    assert.equal(selfIds.has("client-1"), false);
    assert.equal(selfIds.has(`client-${MAX_SELF_CLIENT_IDS + 5}`), true);

    // Late self ACK clears CHAT_PENDING_TIMEOUT banner.
    const lateClientId = "44444444-4444-4444-8444-444444444444";
    addBoundedId(selfIds, lateClientId, MAX_SELF_CLIENT_IDS);
    let state = {
      ...initialChatState(),
      ready: true,
      historySynced: true,
      pending: null,
      error: "Chưa nhận được xác nhận",
      errorCode: "CHAT_PENDING_TIMEOUT",
    };
    const lateAck = applyChatMessage(
      state,
      seenIds,
      selfIds,
      makeMsg({
        id: "11111111-1111-4111-8111-000000000099",
        senderId: USER_ID,
        sequence: 99,
        clientMessageId: lateClientId,
      }),
      { selfUserId: USER_ID, isOpen: false, fromTopic: false },
    );
    assert.equal(lateAck.state.error, "");
    assert.equal(lateAck.state.errorCode, null);
    assert.equal(lateAck.state.lastAcceptedClientMessageId, lateClientId);
    assert.equal(lateAck.state.unreadCount, 0);

    // History CHAT_ERROR (clientMessageId: null while unsynced) settles loading and disables ready.
    const unsynced = { ...initialChatState(), ready: true, historySynced: false };
    const settled = applyChatError(unsynced, {
      type: "CHAT_ERROR",
      roomId: ROOM_ID,
      clientMessageId: null,
      code: "CHAT_UNAVAILABLE",
      retryAfter: 0,
    }, 5000);
    assert.equal(settled.ready, false);
    assert.equal(settled.historySynced, true);
    assert.equal(settled.errorCode, "CHAT_UNAVAILABLE");

    // Pre-sync live topic messages: history-only excluded, live-only counted on sync.
    const preSyncLive = new Map();
    const preSeen = new Set();
    let syncState = { ...initialChatState(), ready: true, historySynced: false };
    const inHistMsg = makeMsg({ id: "11111111-1111-4111-8111-000000000101", sequence: 101, content: "Cả history và topic" });
    const liveOnlyMsg = makeMsg({ id: "11111111-1111-4111-8111-000000000102", sequence: 102, content: "Live mới" });
    syncState = applyChatMessage(syncState, preSeen, new Set(), inHistMsg, {
      selfUserId: USER_ID, isOpen: false, fromTopic: true, preSyncLive,
    }).state;
    syncState = applyChatMessage(syncState, preSeen, new Set(), liveOnlyMsg, {
      selfUserId: USER_ID, isOpen: false, fromTopic: true, preSyncLive,
    }).state;
    assert.equal(syncState.unreadCount, 0);
    syncState = applyChatHistory(syncState, preSeen, [inHistMsg], { isOpen: false, preSyncLive });
    assert.equal(syncState.historySynced, true);
    assert.equal(syncState.unreadCount, 1);
    assert.equal(syncState.lastLiveMessage?.id, liveOnlyMsg.id);
    assert.equal(preSyncLive.size, 0);
  });
});
