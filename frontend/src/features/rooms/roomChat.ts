export type RoomChatErrorCode =
  | 'CHAT_EMPTY'
  | 'CHAT_TOO_LONG'
  | 'CHAT_INVALID_PAYLOAD'
  | 'CHAT_RATE_LIMITED'
  | 'CHAT_NOT_JOINED'
  | 'CHAT_UNAVAILABLE';

export type ChatNoticeCode =
  | RoomChatErrorCode
  | 'CHAT_VALIDATION'
  | 'CHAT_PENDING_TIMEOUT'
  | 'CHAT_INTERRUPTED'
  | 'CHAT_NOT_READY';

export type RoomChatMessage = {
  id: string;
  roomId: string;
  senderId: string;
  displayName: string;
  avatarKey: string | null;
  content: string;
  sentAt: string;
  sequence: number;
  clientMessageId: string;
};

export type RoomChatEvent =
  | { type: 'CHAT_MESSAGE'; roomId: string; message: RoomChatMessage }
  | { type: 'CHAT_HISTORY'; roomId: string; messages: RoomChatMessage[] }
  | {
      type: 'CHAT_ERROR';
      roomId: string;
      clientMessageId: string | null;
      code: RoomChatErrorCode;
      retryAfter: number;
    };

export type ChatPendingMessage = {
  clientMessageId: string;
  content: string;
};

export type ChatState = {
  ready: boolean;
  historySynced: boolean;
  messages: RoomChatMessage[];
  unreadCount: number;
  pending: ChatPendingMessage | null;
  lastAcceptedClientMessageId: string | null;
  lastLiveMessage: RoomChatMessage | null;
  error: string;
  errorCode: ChatNoticeCode | null;
  cooldownUntil: number;
};

export type ChatValidationResult =
  | { ok: true; content: string; codepoints: number }
  | {
      ok: false;
      code: 'CHAT_EMPTY' | 'CHAT_TOO_LONG' | 'CHAT_INVALID_PAYLOAD';
      error: string;
      codepoints: number;
    };

export const MAX_CHAT_CODEPOINTS = 200;
export const MAX_CHAT_HISTORY = 50;
export const MAX_SEEN_CHAT_IDS = 200;
export const MAX_SELF_CLIENT_IDS = 50;
export const CHAT_PENDING_TIMEOUT_MS = 10000;

export function addBoundedId(set: Set<string>, id: string, limit: number): void {
  if (set.has(id)) return;
  set.add(id);
  while (set.size > limit) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const chatErrorCodes = new Set<RoomChatErrorCode>([
  'CHAT_EMPTY',
  'CHAT_TOO_LONG',
  'CHAT_INVALID_PAYLOAD',
  'CHAT_RATE_LIMITED',
  'CHAT_NOT_JOINED',
  'CHAT_UNAVAILABLE',
]);

export const CHAT_ERRORS: Record<RoomChatErrorCode, string> = {
  CHAT_EMPTY: 'Vui lòng nhập nội dung tin nhắn.',
  CHAT_TOO_LONG: 'Tin nhắn tối đa 200 ký tự.',
  CHAT_INVALID_PAYLOAD: 'Tin nhắn chứa ký tự không hợp lệ hoặc sai định dạng.',
  CHAT_RATE_LIMITED: 'Bạn gửi tin nhắn quá nhanh. Vui lòng chờ giây lát.',
  CHAT_NOT_JOINED: 'Phiên trò chuyện chưa sẵn sàng trong phòng. Hãy đợi kết nối ổn định.',
  CHAT_UNAVAILABLE: 'Trò chuyện hiện tạm thời không khả dụng.',
};

export function countCodepoints(text: string): number {
  return Array.from(text).length;
}

export function hasUnpairedSurrogate(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
      } else {
        return true;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

export function hasUnsupportedControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x0a) continue; // LF allowed
    if (
      code <= 0x1f
      || (code >= 0x7f && code <= 0x9f)
      || code === 0x061c
      || code === 0x200e
      || code === 0x200f
      || (code >= 0x202a && code <= 0x202e)
      || (code >= 0x2066 && code <= 0x2069)
    ) {
      return true;
    }
  }
  return false;
}

export function validateChatContent(raw: string): ChatValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, code: 'CHAT_INVALID_PAYLOAD', error: CHAT_ERRORS.CHAT_INVALID_PAYLOAD, codepoints: 0 };
  }
  const trimmed = raw.trim();
  const codepoints = countCodepoints(trimmed);
  if (trimmed.length === 0) {
    return { ok: false, code: 'CHAT_EMPTY', error: CHAT_ERRORS.CHAT_EMPTY, codepoints: 0 };
  }
  if (hasUnpairedSurrogate(trimmed) || hasUnsupportedControl(trimmed)) {
    return {
      ok: false,
      code: 'CHAT_INVALID_PAYLOAD',
      error: 'Tin nhắn chứa ký tự điều khiển hoặc mã Unicode không hợp lệ.',
      codepoints,
    };
  }
  if (codepoints > MAX_CHAT_CODEPOINTS) {
    return {
      ok: false,
      code: 'CHAT_TOO_LONG',
      error: `Tin nhắn vượt quá ${MAX_CHAT_CODEPOINTS} ký tự (${codepoints}/${MAX_CHAT_CODEPOINTS}).`,
      codepoints,
    };
  }
  return { ok: true, content: trimmed, codepoints };
}

function isValidMessage(value: unknown, expectedRoomId: string): value is RoomChatMessage {
  if (!value || typeof value !== 'object') return false;
  const msg = value as Record<string, unknown>;
  if (
    typeof msg.id !== 'string' || !uuid.test(msg.id) ||
    typeof msg.roomId !== 'string' || !uuid.test(msg.roomId) ||
    msg.roomId.toLowerCase() !== expectedRoomId.toLowerCase() ||
    typeof msg.senderId !== 'string' || !uuid.test(msg.senderId) ||
    typeof msg.displayName !== 'string' || !msg.displayName.trim() ||
    (msg.avatarKey !== null && typeof msg.avatarKey !== 'string') ||
    typeof msg.content !== 'string' ||
    typeof msg.sentAt !== 'string' || !msg.sentAt.trim() || !Number.isFinite(Date.parse(msg.sentAt)) ||
    typeof msg.sequence !== 'number' || !Number.isSafeInteger(msg.sequence) || msg.sequence <= 0 ||
    typeof msg.clientMessageId !== 'string' || !uuid.test(msg.clientMessageId)
  ) {
    return false;
  }
  const check = validateChatContent(msg.content);
  return check.ok;
}

export function parseRoomChatEvent(body: string): RoomChatEvent {
  const value = JSON.parse(body) as Record<string, unknown>;
  if (!value || typeof value !== 'object' || typeof value.roomId !== 'string' || !uuid.test(value.roomId)) {
    throw new Error('Invalid room chat event');
  }
  const roomId = value.roomId;
  if (value.type === 'CHAT_MESSAGE') {
    if (!isValidMessage(value.message, roomId)) {
      throw new Error('Invalid chat message');
    }
    return { type: 'CHAT_MESSAGE', roomId, message: value.message };
  }
  if (value.type === 'CHAT_HISTORY') {
    if (
      !Array.isArray(value.messages)
      || value.messages.length > MAX_CHAT_HISTORY
      || !value.messages.every((item) => isValidMessage(item, roomId))
    ) {
      throw new Error('Invalid chat history');
    }
    return { type: 'CHAT_HISTORY', roomId, messages: value.messages };
  }
  if (value.type === 'CHAT_ERROR') {
    const clientMessageId = value.clientMessageId;
    const code = value.code;
    const retryAfter = value.retryAfter;
    if (
      (clientMessageId !== null && (typeof clientMessageId !== 'string' || !uuid.test(clientMessageId))) ||
      typeof code !== 'string' || !chatErrorCodes.has(code as RoomChatErrorCode) ||
      typeof retryAfter !== 'number' || !Number.isFinite(retryAfter) || retryAfter < 0 || retryAfter > 10
    ) {
      throw new Error('Invalid chat error');
    }
    return {
      type: 'CHAT_ERROR',
      roomId,
      clientMessageId,
      code: code as RoomChatErrorCode,
      retryAfter,
    };
  }
  throw new Error('Unknown chat event type');
}

export function createChatUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  // ponytail: fallback only if environment lacks crypto.randomUUID.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function initialChatState(): ChatState {
  return {
    ready: false,
    historySynced: false,
    messages: [],
    unreadCount: 0,
    pending: null,
    lastAcceptedClientMessageId: null,
    lastLiveMessage: null,
    error: '',
    errorCode: null,
    cooldownUntil: 0,
  };
}

export function mergeChatMessages(
  existing: readonly RoomChatMessage[],
  incoming: readonly RoomChatMessage[],
): RoomChatMessage[] {
  const byId = new Map<string, RoomChatMessage>();
  for (const item of existing) {
    byId.set(item.id.toLowerCase(), item);
  }
  for (const item of incoming) {
    byId.set(item.id.toLowerCase(), item);
  }
  const sorted = [...byId.values()].sort((a, b) => {
    if (a.sequence !== b.sequence) return a.sequence - b.sequence;
    const ta = Date.parse(a.sentAt);
    const tb = Date.parse(b.sentAt);
    if (ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });
  return sorted.length > MAX_CHAT_HISTORY ? sorted.slice(-MAX_CHAT_HISTORY) : sorted;
}

export function applyChatHistory(
  state: ChatState,
  seenIds: Set<string>,
  messages: readonly RoomChatMessage[],
  options?: { isOpen?: boolean; preSyncLive?: Map<string, RoomChatMessage> },
): ChatState {
  const historyIds = new Set<string>();
  for (const msg of messages) {
    const idKey = msg.id.toLowerCase();
    historyIds.add(idKey);
    addBoundedId(seenIds, idKey, MAX_SEEN_CHAT_IDS);
  }
  let unreadAdded = 0;
  let lastLiveMessage = state.lastLiveMessage;
  if (!state.historySynced && options?.preSyncLive && options.preSyncLive.size > 0 && !options.isOpen) {
    for (const [idKey, msg] of options.preSyncLive) {
      if (!historyIds.has(idKey)) {
        unreadAdded++;
        lastLiveMessage = msg;
      }
    }
  }
  options?.preSyncLive?.clear();
  return {
    ...state,
    historySynced: true,
    messages: mergeChatMessages(state.messages, messages),
    unreadCount: state.unreadCount + unreadAdded,
    lastLiveMessage,
  };
}

export function applyChatMessage(
  state: ChatState,
  seenIds: Set<string>,
  selfClientIds: Set<string>,
  message: RoomChatMessage,
  options: {
    selfUserId?: string;
    isOpen: boolean;
    fromTopic: boolean;
    preSyncLive?: Map<string, RoomChatMessage>;
  },
): { state: ChatState; isNewLive: boolean; acceptedPending: boolean } {
  const idKey = message.id.toLowerCase();
  const clientKey = message.clientMessageId.toLowerCase();
  const alreadySeen = seenIds.has(idKey);
  addBoundedId(seenIds, idKey, MAX_SEEN_CHAT_IDS);

  const pendingMatches = state.pending !== null
    && state.pending.clientMessageId.toLowerCase() === clientKey;
  const isKnownSelfClient = selfClientIds.has(clientKey);
  const isSelf = !options.fromTopic
    || isKnownSelfClient
    || (Boolean(options.selfUserId) && message.senderId.toLowerCase() === options.selfUserId!.toLowerCase());

  if (!state.historySynced && !alreadySeen && options.fromTopic && !isSelf && !options.isOpen && options.preSyncLive) {
    if (!options.preSyncLive.has(idKey)) {
      options.preSyncLive.set(idKey, message);
      while (options.preSyncLive.size > MAX_SEEN_CHAT_IDS) {
        const oldest = options.preSyncLive.keys().next().value;
        if (oldest === undefined) break;
        options.preSyncLive.delete(oldest);
      }
    }
  }

  const shouldCountUnread = !alreadySeen && state.historySynced && !options.isOpen && !isSelf;
  const isNewLive = !alreadySeen && state.historySynced;
  const acceptedSelfClient = isKnownSelfClient ? message.clientMessageId : state.lastAcceptedClientMessageId;
  const shouldClearError = pendingMatches || (isKnownSelfClient && state.errorCode === 'CHAT_PENDING_TIMEOUT');
  const nextMessages = mergeChatMessages(state.messages, [message]);

  return {
    state: {
      ...state,
      messages: nextMessages,
      pending: pendingMatches ? null : state.pending,
      lastAcceptedClientMessageId: acceptedSelfClient,
      lastLiveMessage: isNewLive ? message : state.lastLiveMessage,
      error: shouldClearError ? '' : state.error,
      errorCode: shouldClearError ? null : state.errorCode,
      unreadCount: shouldCountUnread ? state.unreadCount + 1 : state.unreadCount,
    },
    isNewLive,
    acceptedPending: pendingMatches,
  };
}

export function formatChatError(code: RoomChatErrorCode, retryAfter = 0): string {
  if (code === 'CHAT_RATE_LIMITED' && retryAfter > 0) {
    const seconds = Math.ceil(retryAfter);
    return `Bạn gửi tin nhắn quá nhanh. Vui lòng chờ ${seconds} giây.`;
  }
  return CHAT_ERRORS[code];
}

export function applyChatError(
  state: ChatState,
  event: Extract<RoomChatEvent, { type: 'CHAT_ERROR' }>,
  nowMs: number,
): ChatState {
  const pendingMatches = state.pending !== null && (
    event.clientMessageId === null
    || event.clientMessageId.toLowerCase() === state.pending.clientMessageId.toLowerCase()
  );
  const historyFailed = !state.historySynced && event.clientMessageId === null;
  const cooldownMs = event.retryAfter > 0 ? Math.ceil(event.retryAfter * 1000) : 0;
  const nextCooldown = cooldownMs > 0 ? Math.max(state.cooldownUntil, nowMs + cooldownMs) : state.cooldownUntil;
  return {
    ...state,
    ready: historyFailed ? false : state.ready,
    historySynced: historyFailed ? true : state.historySynced,
    pending: pendingMatches ? null : state.pending,
    error: formatChatError(event.code, event.retryAfter),
    errorCode: event.code,
    cooldownUntil: nextCooldown,
  };
}
