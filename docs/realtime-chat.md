# TSK-30 — Realtime Room Chat Contract

Realtime chat rides on the existing `/ws-room` STOMP 1.2 WebSocket connection (native WebSocket, JWT in STOMP `CONNECT` `Authorization: Bearer <accessToken>`). Chat state is ephemeral in RAM with no database tables or Redis.

## Destinations

| Direction | Destination | Payload / Semantics |
| --- | --- | --- |
| Client SUBSCRIBE | `/user/queue/chat` | Session-only chat ACKs (`CHAT_MESSAGE`), history (`CHAT_HISTORY`), and recoverable errors (`CHAT_ERROR`) |
| Client SUBSCRIBE | `/topic/rooms/{roomId}/chat` | Room chat broadcast (`CHAT_MESSAGE`), only after JOIN |
| Client SEND | `/app/rooms/{roomId}/chat/send` | `{"clientMessageId":"<UUID>","content":"<string>"}` |
| Client SEND | `/app/rooms/{roomId}/chat/history` | `{}` |

- `roomId` MUST be a canonical 36-char UUID.
- Transport security (`StompSecurityInterceptor`) requires an unexpired session and `PresenceRegistry.contains(sessionId, roomId)` for both `SUBSCRIBE /topic/rooms/{roomId}/chat` and `SEND /app/rooms/{roomId}/chat/(send|history)`. Transport violations are rejected before reaching the broker or controllers.
- Business/validation chat errors NEVER go to `/user/queue/errors` and are NEVER fatal; they are delivered session-only to `/user/queue/chat` as `CHAT_ERROR`.

## Event Payloads

### `CHAT_MESSAGE`

Delivered to `/topic/rooms/{roomId}/chat` (all joined subscribers) AND session-only to `/user/queue/chat` (sender ACK so the sender confirms even if topic subscription races). Frontend deduplicates by `message.id` / `clientMessageId`.

```json
{
  "type": "CHAT_MESSAGE",
  "roomId": "6d719321-3e10-411d-93ad-0411e2f3e984",
  "message": {
    "id": "b7b0e75f-09a0-4f86-9f63-6b04d0ef9c10",
    "roomId": "6d719321-3e10-411d-93ad-0411e2f3e984",
    "senderId": "4251cc03-c9a7-42ac-a3d1-e75850417ab4",
    "displayName": "An",
    "avatarKey": null,
    "content": "Let's focus for 25m!",
    "sentAt": "2026-12-05T08:00:00.123Z",
    "sequence": 1,
    "clientMessageId": "9f8b2f4d-3c2a-4c31-91f2-1d9d61f84511"
  }
}
```

- `sequence` is a positive safe integer, strictly monotonic per room while the room bucket is retained.
- `senderId`, `displayName`, and `avatarKey` come from trusted server-side `PresenceRegistry` membership (never from client payload).

### `CHAT_HISTORY`

Delivered session-only to `/user/queue/chat` in response to `/app/rooms/{roomId}/chat/history`:

```json
{
  "type": "CHAT_HISTORY",
  "roomId": "6d719321-3e10-411d-93ad-0411e2f3e984",
  "messages": []
}
```

- Retains at most **50 messages per room**, ordered oldest-to-newest by `sequence`.

### `CHAT_ERROR`

Delivered session-only to `/user/queue/chat`:

```json
{
  "type": "CHAT_ERROR",
  "roomId": "6d719321-3e10-411d-93ad-0411e2f3e984",
  "clientMessageId": "9f8b2f4d-3c2a-4c31-91f2-1d9d61f84511",
  "code": "CHAT_RATE_LIMITED",
  "retryAfter": 4
}
```

| `code` | Meaning | `retryAfter` |
| --- | --- | --- |
| `CHAT_EMPTY` | Content is empty after ECMAScript-compatible whitespace trimming | `0` |
| `CHAT_TOO_LONG` | Content exceeds `200` Unicode codepoints after trim | `0` |
| `CHAT_INVALID_PAYLOAD` | Raw payload > 4096 bytes, malformed/trailing JSON, non-string field/coercion, invalid UUID `clientMessageId`, disallowed control/bidi/unpaired-surrogate characters, or `clientMessageId` reused with mismatched content | `0` |
| `CHAT_RATE_LIMITED` | User exceeded `5` accepted messages per `10` seconds across tabs | `1..10` |
| `CHAT_NOT_JOINED` | Session expired or not joined to `roomId` | `0` |
| `CHAT_UNAVAILABLE` | Room does not exist or is closed (`active = false`) | `0` |

## Validation, Deduplication & Rate Limiting

- **Payload size & strict JSON**: Raw payload must be `<= 4096` bytes. Parsed via Jackson `JsonNode` with `FAIL_ON_TRAILING_TOKENS`; `clientMessageId` and `content` must be JSON strings (no number/boolean/null coercion).
- **Trimming, characters & length**: Trims ECMAScript `WhiteSpace`/`LineTerminator` codepoints (`0x0009..0x000D`, `0x0020`, `0x00A0`, `0x1680`, `0x2000..0x200A`, `0x2028`, `0x2029`, `0x202F`, `0x205F`, `0x3000`, `0xFEFF`) first (matching JS `String.prototype.trim()`), then validates characters on the trimmed string (rejecting unpaired UTF-16 surrogates, Unicode Bidi spoofing controls `U+061C`, `U+200E`, `U+200F`, `U+202A..U+202E`, `U+2066..U+2069`, and all ISO control characters except LF `\n`, `U+000A`—so outer `\t`/`\r` are trimmed while internal `\t`/`\r` are rejected), then enforces `1..200` Unicode codepoints (`String.codePointCount`).
- **Deduplication**: Scoped to `(senderId, roomId, clientMessageId)` within the room's retained 50-message history only. Retrying with identical content returns the original `CHAT_MESSAGE` ACK to `/user/queue/chat` without consuming rate-limit quota or rebroadcasting. Reusing a retained `clientMessageId` with different content fails with `CHAT_INVALID_PAYLOAD`.
- **Rate limit**: Sliding window of **5 accepted messages per 10 seconds per user** across all tabs/sessions. Rejected and deduplicated retries do not consume quota.

## Outbound Guard & Memory Bounds

- `OutboundPresenceGuard` guards both `/topic/rooms/{roomId}/chat` and resolved user chat queues (`/queue/chat-user<sessionId>` / `/user/queue/chat`).
- `CHAT_MESSAGE` and `CHAT_HISTORY` are dropped if the session has expired, left the room, switched rooms, or has a mismatched `roomId`.
- Sanitized `CHAT_ERROR` payloads (without `message`/`messages` fields) are allowed for unexpired sessions.
- **Memory & cleanup**: Append + broadcast are serialized under a single registry lock. Room history expires after **30 minutes** of inactivity; hard caps (`2,000` rooms with LRU eviction, `10,000` active rate-limit buckets failing closed with `CHAT_RATE_LIMITED` until expired buckets prune) prevent unbounded memory growth without allowing rate-limit bypass. Periodic cleanup runs on `webSocketHeartbeatScheduler`.
- **Single-JVM limitation**: Chat history, deduplication, and rate-limit state live in single-JVM RAM and are lost on restart; shared state/broker is required before horizontal scaling.

## Verification

From `backend/study-room-backend`:

```powershell
.\mvnw.cmd "-Dtest=RoomChatRegistryTest,RoomChatServiceTest,ChatWebSocketIntegrationTest,WebSocketSecurityTest,PresenceRegistryTest,RoomOnlineCountTest,RoomPresenceServiceTest,RoomApiSecurityRegressionTest,PresenceWebSocketIntegrationTest,JwtTokenProviderTest" test
```
