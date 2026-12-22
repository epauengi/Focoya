import { Client, ReconnectionTimeMode, type IMessage, type StompSubscription } from '@stomp/stompjs';
import {
  addBoundedId,
  applyChatError,
  applyChatHistory,
  applyChatMessage,
  CHAT_PENDING_TIMEOUT_MS,
  createChatUuid,
  initialChatState,
  MAX_SELF_CLIENT_IDS,
  parseRoomChatEvent,
  validateChatContent,
  type ChatState,
  type RoomChatEvent,
  type RoomChatMessage,
} from './roomChat';

export type PresenceStatus = 'STUDYING' | 'BREAK' | 'IDLE';
export type PresenceUser = { userId: string; displayName: string; avatarKey: string | null; status: PresenceStatus };
export type PresenceSnapshot = { type: 'SNAPSHOT'; roomId: string; revision: number; onlineCount: number; users: PresenceUser[] };
export type RoomStickerReaction = {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  stickerId: string;
  sentAt: string;
};
export type PresenceState = {
  connection: 'disconnected' | 'connecting' | 'reconnecting' | 'connected' | 'error';
  snapshot: PresenceSnapshot | null;
  error: string;
  errorCode: string | null;
};
export type PresenceErrorCode = 'ROOM_NOT_FOUND' | 'FORBIDDEN' | 'ROOM_FULL' | 'NOT_JOINED' | 'ALREADY_IN_ROOM' | 'INVALID_INVITE_CODE' | 'INVALID_STATUS' | 'USER_NOT_FOUND' | 'UNAUTHORIZED' | 'REQUEST_REJECTED';
const errors: Record<PresenceErrorCode, string> = {
  ROOM_NOT_FOUND: 'Phòng không tồn tại hoặc đã đóng.', FORBIDDEN: 'Phòng riêng yêu cầu mã mời đúng.',
  ROOM_FULL: 'Phòng đã đầy. Vui lòng chọn phòng khác.', NOT_JOINED: 'Bạn chưa vào phòng. Hãy kết nối lại.',
  ALREADY_IN_ROOM: 'Hãy rời phòng hiện tại trước khi vào phòng khác.', INVALID_INVITE_CODE: 'Mã mời gồm 6 chữ cái hoặc chữ số.',
  INVALID_STATUS: 'Trạng thái không hợp lệ. Hãy chọn lại.', USER_NOT_FOUND: 'Tài khoản không còn tồn tại. Hãy đăng nhập lại.',
  UNAUTHORIZED: 'Phiên kết nối đã hết hạn. Hãy kết nối lại.', REQUEST_REJECTED: 'Yêu cầu bị từ chối. Hãy kết nối lại.',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = new Set(['STUDYING', 'BREAK', 'IDLE']);

export function parsePresenceSnapshot(body: string): PresenceSnapshot {
  const value = JSON.parse(body) as PresenceSnapshot;
  if (!value || value.type !== 'SNAPSHOT' || typeof value.roomId !== 'string' || !uuid.test(value.roomId)
      || !Number.isSafeInteger(value.revision) || value.revision < 0 || !Array.isArray(value.users)
      || value.onlineCount !== value.users.length || !value.users.every((user) => user
        && typeof user.userId === 'string' && uuid.test(user.userId) && typeof user.displayName === 'string'
        && (user.avatarKey === null || typeof user.avatarKey === 'string') && statuses.has(user.status))
      || new Set(value.users.map((user) => user.userId.toLowerCase())).size !== value.users.length) {
    throw new Error('Invalid presence snapshot');
  }
  return value;
}

export function createRoomPresence(options: {
  roomId: string; userId?: string; inviteCode?: string; url: string; getToken: () => Promise<string>;
  onChange: (state: PresenceState) => void;
  onChatChange?: (state: ChatState) => void;
  onReaction?: (reaction: RoomStickerReaction) => void;
  chatPendingTimeoutMs?: number;
  now?: () => number;
  // Transport injection lets tests exercise real STOMP framing without a live server.
  webSocketFactory?: () => WebSocket;
}) {
  const roomId = options.roomId.toLowerCase();
  const endpoint = new URL(options.url);
  if (!uuid.test(roomId) || !['ws:', 'wss:'].includes(endpoint.protocol)
      || endpoint.pathname !== '/ws-room' || endpoint.search || endpoint.hash || endpoint.username || endpoint.password) {
    throw new Error('Invalid presence endpoint or room');
  }
  let state: PresenceState = { connection: 'disconnected', snapshot: null, error: '', errorCode: null };
  let chatState: ChatState = initialChatState();
  let chatOpen = false;
  let stopped = false;
  let started = false;
  let epoch = 0;
  let phase: 'offline' | 'queues' | 'join' | 'topic' | 'resync' | 'ready' | 'leaving' = 'offline';
  let revision = -1;
  let desiredStatus: PresenceStatus | null = null;
  let timerStatus: PresenceStatus | null = null;
  let sentStatus: PresenceStatus | null = null;
  let subscriptions: StompSubscription[] = [];
  let commands: string[] = [];
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let chatPendingTimer: ReturnType<typeof setTimeout> | undefined;
  const seenChatIds = new Set<string>();
  const selfChatClientIds = new Set<string>();
  const preSyncLiveChat = new Map<string, RoomChatMessage>();
  const now = options.now ?? (() => Date.now());
  const chatPendingTimeoutMs = options.chatPendingTimeoutMs ?? CHAT_PENDING_TIMEOUT_MS;
  const selfUserId = options.userId?.toLowerCase();
  const app = `/app/rooms/${roomId}`;

  function emit(next: Partial<PresenceState>) {
    state = { ...state, ...next };
    options.onChange(state);
  }
  function emitChat(next: ChatState) {
    chatState = next;
    options.onChatChange?.(chatState);
  }
  function clearWait() {
    clearTimeout(timeout);
    timeout = undefined;
  }
  function clearChatPending() {
    clearTimeout(chatPendingTimer);
    chatPendingTimer = undefined;
  }
  function resetChatState(partial?: Partial<ChatState>) {
    clearChatPending();
    seenChatIds.clear();
    selfChatClientIds.clear();
    preSyncLiveChat.clear();
    emitChat({ ...initialChatState(), ...partial });
  }
  function shutdown(force = false) {
    clearWait();
    clearChatPending();
    phase = 'offline';
    epoch++;
    if (client.connected) {
      for (const subscription of subscriptions) subscription.unsubscribe();
    }
    subscriptions = [];
    const closing = client.deactivate({ force });
    if (!force) timeout = setTimeout(() => { void client.deactivate({ force: true }); }, 10000);
    void closing.then(() => clearWait());
  }
  function fail(code: PresenceErrorCode | 'PROTOCOL' | 'AUTH') {
    if (stopped) return;
    stopped = true;
    resetChatState();
    emit({ connection: 'error', snapshot: null, errorCode: code,
      error: code === 'PROTOCOL' ? 'Kết nối bị từ chối hoặc dữ liệu không hợp lệ. Hãy kết nối lại.'
        : code === 'AUTH' ? 'Không thể xác thực kết nối. Hãy đăng nhập hoặc thử lại.' : errors[code] });
    shutdown();
  }
  function waitForProgress() {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (stopped) { shutdown(true); return; }
      // Reuse STOMP's bounded backoff rather than starting a second reconnect loop.
      client.forceDisconnect();
    }, 10000);
  }
  function publish(command: string, body: unknown) {
    commands.push(command);
    client.publish({ destination: `${app}/${command}`, body: JSON.stringify(body) });
  }
  function publishChat(command: 'chat/send' | 'chat/history', body: unknown) {
    // Preserve presence ACK FIFO `commands`: never push chat commands into `commands`.
    client.publish({ destination: `${app}/${command}`, body: JSON.stringify(body) });
  }
  function handleChatMessage(frame: IMessage, fromTopic: boolean) {
    if (stopped) return;
    let event: RoomChatEvent;
    try {
      event = parseRoomChatEvent(frame.body);
    } catch {
      return;
    }
    if (event.roomId.toLowerCase() !== roomId) return;
    if (event.type === 'CHAT_HISTORY') {
      emitChat(applyChatHistory(chatState, seenChatIds, event.messages, {
        isOpen: chatOpen,
        preSyncLive: preSyncLiveChat,
      }));
      return;
    }
    if (event.type === 'CHAT_MESSAGE') {
      const result = applyChatMessage(chatState, seenChatIds, selfChatClientIds, event.message, {
        selfUserId,
        isOpen: chatOpen,
        fromTopic,
        preSyncLive: preSyncLiveChat,
      });
      if (result.acceptedPending) {
        clearChatPending();
      }
      emitChat(result.state);
      return;
    }
    if (!chatState.historySynced && event.clientMessageId === null) {
      preSyncLiveChat.clear();
    }
    const next = applyChatError(chatState, event, now());
    if (chatState.pending && next.pending === null) {
      clearChatPending();
    }
    emitChat(next);
  }
  function join() { publish('join', options.inviteCode ? { inviteCode: options.inviteCode } : {}); }
  function sendStatus() {
    if (phase !== 'ready' || !desiredStatus || sentStatus === desiredStatus) return;
    sentStatus = desiredStatus;
    publish('status', { status: desiredStatus });
  }
  function subscribe(destination: string, callback: (message: IMessage) => void, ready: () => void) {
    const current = epoch;
    subscriptions.push(client.subscribe(destination, (message) => {
      if (current === epoch) callback(message);
    }));
    // Spring simple broker has no receipts. TSK-16 serializes inbound frames;
    // SEND after SUBSCRIBE is ordered, then application SNAPSHOT acknowledges JOIN.
    if (!stopped && current === epoch) ready();
  }
  function snapshot(message: IMessage, acknowledgement: boolean) {
    if (!acknowledgement) {
      try {
        const raw = JSON.parse(message.body) as Record<string, unknown>;
        if (raw && raw.type === 'STICKER_REACTION') {
          if (
            typeof raw.roomId === 'string' && raw.roomId.toLowerCase() === roomId
            && typeof raw.id === 'string' && raw.id.length > 0
            && typeof raw.userId === 'string' && uuid.test(raw.userId)
            && typeof raw.displayName === 'string'
            && typeof raw.stickerId === 'string' && raw.stickerId.length > 0
          ) {
            options.onReaction?.({
              id: raw.id,
              roomId: raw.roomId,
              userId: raw.userId,
              displayName: raw.displayName,
              stickerId: raw.stickerId,
              sentAt: typeof raw.sentAt === 'string' ? raw.sentAt : new Date(now()).toISOString(),
            });
          }
          return;
        }
      } catch {
        // Fall through to strict snapshot parser.
      }
    }
    const command = acknowledgement ? commands.shift() : undefined;
    if (phase === 'leaving') { if (command === 'leave') shutdown(); return; }
    if (stopped) return;
    let event: PresenceSnapshot;
    try { event = parsePresenceSnapshot(message.body); } catch { fail('PROTOCOL'); return; }
    if (event.roomId.toLowerCase() !== roomId) return;
    if (event.revision >= revision) {
      revision = event.revision;
      const self = options.userId && event.users.find((user) => user.userId === options.userId);
      if (self && phase === 'ready' && timerStatus === null) desiredStatus = sentStatus = self.status;
      emit({ snapshot: event });
    }
    if (command === 'join' && phase === 'join') {
      phase = 'topic';
      waitForProgress();
      subscribe(`/topic/rooms/${roomId}/presence`, (frame) => snapshot(frame, false), () => {
        phase = 'resync';
        waitForProgress();
        join();
      });
    } else if (command === 'join' && phase === 'resync') {
      phase = 'ready';
      clearWait();
      emit({ connection: 'connected', error: '', errorCode: null });
      sendStatus();
      subscribe(`/topic/rooms/${roomId}/chat`, (frame) => handleChatMessage(frame, true), () => {
        if (phase !== 'ready') return;
        emitChat({ ...chatState, ready: true });
        publishChat('chat/history', {});
      });
    }
  }
  const client = new Client({
    brokerURL: endpoint.href, webSocketFactory: options.webSocketFactory,
    reconnectDelay: 1000, maxReconnectDelay: 30000, reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10000, heartbeatOutgoing: 10000, connectionTimeout: 10000,
    discardWebsocketOnCommFailure: true,
    debug: () => {},
    beforeConnect: async () => {
      if (stopped) { void client.deactivate(); return; }
      const current = epoch;
      try {
        const token = await options.getToken();
        if (stopped || current !== epoch) return;
        if (!token) { fail('AUTH'); return; }
        client.connectHeaders = { Authorization: `Bearer ${token}` };
      } catch { if (!stopped && current === epoch) fail('AUTH'); }
    },
    onConnect: () => {
      if (stopped) { shutdown(); return; }
      epoch++;
      revision = -1;
      sentStatus = null;
      commands = [];
      subscriptions = [];
      resetChatState();
      phase = 'queues';
      waitForProgress();
      let ready = 0;
      const queueReady = () => {
        if (++ready !== 3 || phase !== 'queues') return;
        phase = 'join';
        waitForProgress();
        join();
      };
      subscribe('/user/queue/presence', (frame) => snapshot(frame, true), queueReady);
      subscribe('/user/queue/errors', (frame) => {
        if (stopped) return;
        try {
          const value: unknown = JSON.parse(frame.body);
          const code = value && typeof value === 'object' && 'code' in value ? value.code : null;
          if (code === 'RATE_LIMITED' || code === 'INVALID_STICKER') return;
          fail(typeof code === 'string' && Object.hasOwn(errors, code) ? code as PresenceErrorCode : 'PROTOCOL');
        } catch { fail('PROTOCOL'); }
      }, queueReady);
      subscribe('/user/queue/chat', (frame) => handleChatMessage(frame, false), queueReady);
    },
    onStompError: () => fail('PROTOCOL'),
    onWebSocketClose: () => {
      clearWait();
      subscriptions = [];
      commands = [];
      epoch++;
      phase = 'offline';
      const hadPending = chatState.pending !== null;
      resetChatState(hadPending && !stopped ? {
        error: 'Kết nối gián đoạn trước khi xác nhận tin nhắn. Bạn có thể gửi lại sau khi kết nối ổn định.',
        errorCode: 'CHAT_INTERRUPTED',
      } : undefined);
      if (stopped) { void client.deactivate(); return; }
      emit({ connection: 'reconnecting', snapshot: null, error: '', errorCode: null });
    },
  });
  return {
    connect() {
      if (started || stopped) return;
      started = true;
      emit({ connection: 'connecting', snapshot: null, error: '', errorCode: null });
      client.activate();
    },
    setTimerStatus(status: PresenceStatus | null) {
      if (stopped || (status !== null && !statuses.has(status))) return;
      const previous = timerStatus;
      timerStatus = status;
      if (status !== null || previous !== null) {
        desiredStatus = status ?? 'IDLE';
        sendStatus();
      }
    },
    setStatus(status: PresenceStatus) {
      if (stopped || !statuses.has(status)) return;
      desiredStatus = status;
      sendStatus();
    },
    sendReaction(stickerId: string, clientReactionId?: string) {
      if (stopped || phase !== 'ready' || !client.connected) return false;
      const trimmed = stickerId.trim();
      if (!trimmed) return false;
      client.publish({
        destination: `${app}/reaction`,
        body: JSON.stringify(
          clientReactionId ? { stickerId: trimmed, clientReactionId } : { stickerId: trimmed },
        ),
      });
      return true;
    },
    sendChatMessage(rawContent: string) {
      if (stopped || phase !== 'ready' || !client.connected) {
        emitChat({
          ...chatState,
          error: 'Kết nối phòng chưa sẵn sàng để gửi tin nhắn.',
          errorCode: 'CHAT_NOT_READY',
        });
        return { ok: false as const };
      }
      if (!chatState.ready) {
        return { ok: false as const };
      }
      if (chatState.pending !== null) {
        return { ok: false as const };
      }
      const currentTime = now();
      if (currentTime < chatState.cooldownUntil) {
        const remaining = Math.max(1, Math.ceil((chatState.cooldownUntil - currentTime) / 1000));
        emitChat({
          ...chatState,
          error: `Bạn gửi tin nhắn quá nhanh. Vui lòng chờ ${remaining} giây.`,
          errorCode: 'CHAT_RATE_LIMITED',
        });
        return { ok: false as const };
      }
      const checked = validateChatContent(rawContent);
      if (!checked.ok) {
        emitChat({
          ...chatState,
          error: checked.error,
          errorCode: checked.code,
        });
        return { ok: false as const };
      }
      const clientMessageId = createChatUuid();
      addBoundedId(selfChatClientIds, clientMessageId.toLowerCase(), MAX_SELF_CLIENT_IDS);
      const currentEpoch = epoch;
      clearChatPending();
      emitChat({
        ...chatState,
        pending: { clientMessageId, content: checked.content },
        error: '',
        errorCode: null,
      });
      chatPendingTimer = setTimeout(() => {
        if (stopped || currentEpoch !== epoch) return;
        if (chatState.pending?.clientMessageId !== clientMessageId) return;
        emitChat({
          ...chatState,
          pending: null,
          error: 'Chưa nhận được xác nhận gửi tin nhắn. Nội dung vẫn được giữ để bạn kiểm tra và gửi lại nếu cần.',
          errorCode: 'CHAT_PENDING_TIMEOUT',
        });
      }, chatPendingTimeoutMs);
      publishChat('chat/send', { clientMessageId, content: checked.content });
      return { ok: true as const, clientMessageId };
    },
    setChatOpen(open: boolean) {
      chatOpen = open;
      if (open) {
        preSyncLiveChat.clear();
        if (chatState.unreadCount > 0) {
          emitChat({ ...chatState, unreadCount: 0 });
        }
      }
    },
    clearChatError() {
      if (!chatState.error && chatState.errorCode === null) return;
      emitChat({ ...chatState, error: '', errorCode: null });
    },
    disconnect() {
      if (stopped) return;
      stopped = true;
      resetChatState();
      emit({ connection: 'disconnected', snapshot: null, error: '', errorCode: null });
      clearWait();
      if (client.connected && ['join', 'topic', 'resync', 'ready'].includes(phase)) {
        phase = 'leaving';
        waitForProgress();
        publish('leave', {});
      } else shutdown();
    },
  };
}
