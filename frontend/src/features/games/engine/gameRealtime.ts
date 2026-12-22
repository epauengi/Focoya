import { Client, ReconnectionTimeMode, type IMessage, type StompSubscription } from '@stomp/stompjs';
import {
  parseGameServerEvent,
  type BotDifficulty,
  type GameChatMessage,
  type GameEmoteCode,
  type GameEmoteEvent,
  type GameSeatChoice,
  type GameStateEvent,
  type PlayerSlot,
} from './gameTypes';

export type GameConnectionStatus = 'disconnected' | 'connecting' | 'reconnecting' | 'connected' | 'error';

export type GameClientSnapshot = {
  connection: GameConnectionStatus;
  state: GameStateEvent | null;
  chatMessages: GameChatMessage[];
  emotesBySlot: Partial<Record<PlayerSlot, { code: GameEmoteCode; seq: number; displayName: string; at: number }>>;
  error: string;
  errorCode: string | null;
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

export function deriveWsUrlFromApiBase(apiBase: string | undefined): string {
  if (!apiBase) {
    throw new Error('Chưa cấu hình VITE_API_BASE_URL.');
  }
  const endpoint = new URL(apiBase);
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
    throw new Error('Địa chỉ máy chủ không hợp lệ.');
  }
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
  endpoint.pathname = '/ws-room';
  endpoint.search = '';
  endpoint.hash = '';
  return endpoint.href;
}

export function createGameClient(options: {
  roomId: string;
  userId?: string;
  inviteCode?: string;
  url: string;
  getToken: () => Promise<string>;
  onChange: (snapshot: GameClientSnapshot) => void;
  webSocketFactory?: () => WebSocket;
}) {
  const roomId = options.roomId.toLowerCase();
  const endpoint = new URL(options.url);
  if (!UUID_REGEX.test(roomId) || !['ws:', 'wss:'].includes(endpoint.protocol)
      || endpoint.pathname !== '/ws-room') {
    throw new Error('Invalid game endpoint or room ID');
  }

  let snapshot: GameClientSnapshot = {
    connection: 'disconnected',
    state: null,
    chatMessages: [],
    emotesBySlot: {},
    error: '',
    errorCode: null,
  };
  let nextEmoteSeq = 1;

  let started = false;
  let stopped = false;
  let epoch = 0;
  let joined = false;
  let highestRevision = -1;
  let knownInviteCode: string | null = options.inviteCode ?? null;
  let subscriptions: StompSubscription[] = [];
  let joinTimeout: ReturnType<typeof setTimeout> | undefined;
  const seenChatIds = new Set<string>();
  const appPrefix = `/app/games/${roomId}`;

  function emit(patch: Partial<GameClientSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    options.onChange(snapshot);
  }

  function clearJoinTimeout() {
    clearTimeout(joinTimeout);
    joinTimeout = undefined;
  }

  function unsubscribeAll() {
    for (const sub of subscriptions) {
      try {
        sub.unsubscribe();
      } catch {
        // Ignore cleanup errors.
      }
    }
    subscriptions = [];
  }

  function shutdown(force = false) {
    clearJoinTimeout();
    epoch++;
    joined = false;
    unsubscribeAll();
    void client.deactivate({ force });
  }

  function failFatal(code: string, message: string) {
    if (stopped) return;
    stopped = true;
    emit({ connection: 'error', errorCode: code, error: message });
    shutdown(true);
  }

  function handleStateEvent(nextState: GameStateEvent) {
    if (nextState.roomId.toLowerCase() !== roomId) return;
    if (nextState.inviteCode) {
      knownInviteCode = nextState.inviteCode;
    } else if (nextState.visibility === 'PRIVATE' && options.userId && nextState.hostUserId !== options.userId) {
      knownInviteCode = null;
    }

    const effectiveInviteCode = nextState.inviteCode
      ?? (nextState.visibility === 'PUBLIC' || (options.userId && nextState.hostUserId === options.userId)
        ? knownInviteCode
        : null);

    if (nextState.revision >= highestRevision) {
      highestRevision = nextState.revision;
      const merged: GameStateEvent = { ...nextState, inviteCode: effectiveInviteCode };
      if (!joined) {
        joined = true;
        clearJoinTimeout();
        subscribeRoomTopics();
        emit({ connection: 'connected', state: merged, error: '', errorCode: null });
      } else {
        emit({ state: merged, error: '', errorCode: null });
      }
    }
  }

  function handleChatMessage(message: GameChatMessage) {
    if (seenChatIds.has(message.id)) return;
    seenChatIds.add(message.id);
    const next = [...snapshot.chatMessages, message];
    if (next.length > 100) {
      next.splice(0, next.length - 100);
    }
    emit({ chatMessages: next });
  }

  function handleEmoteEvent(event: GameEmoteEvent) {
    if (!event.senderSlot) return;
    const next = {
      ...snapshot.emotesBySlot,
      [event.senderSlot]: {
        code: event.emoteCode,
        seq: nextEmoteSeq++,
        displayName: event.displayName,
        at: Date.now(),
      },
    };
    emit({ emotesBySlot: next });
  }

  function handleFrame(frame: IMessage) {
    if (stopped) return;
    let event;
    try {
      event = parseGameServerEvent(frame.body);
    } catch {
      return;
    }

    if (event.type === 'GAME_STATE') {
      handleStateEvent(event);
      return;
    }

    if (event.type === 'GAME_CHAT_HISTORY') {
      if (event.roomId.toLowerCase() !== roomId) return;
      seenChatIds.clear();
      for (const msg of event.messages) {
        seenChatIds.add(msg.id);
      }
      emit({ chatMessages: event.messages });
      return;
    }

    if (event.type === 'GAME_CHAT_MESSAGE') {
      if (event.roomId.toLowerCase() !== roomId) return;
      handleChatMessage(event.message);
      return;
    }

    if (event.type === 'GAME_EMOTE') {
      if (event.roomId.toLowerCase() !== roomId) return;
      handleEmoteEvent(event);
      return;
    }

    if (event.type === 'GAME_ERROR') {
      if (!joined && ['FORBIDDEN', 'ROOM_NOT_FOUND', 'ROOM_FULL', 'ALREADY_IN_ROOM', 'INVALID_INVITE_CODE', 'UNAUTHORIZED', 'UNSUPPORTED_GAME'].includes(event.code)) {
        failFatal(event.code, event.message);
        return;
      }
      emit({ error: event.message, errorCode: event.code });
    }
  }

  function subscribeRoomTopics() {
    const currentEpoch = epoch;
    subscriptions.push(
      client.subscribe(`/topic/games/${roomId}/state`, (frame) => {
        if (currentEpoch === epoch) handleFrame(frame);
      }),
      client.subscribe(`/topic/games/${roomId}/chat`, (frame) => {
        if (currentEpoch === epoch) handleFrame(frame);
      }),
    );
  }

  function sendCommand(action: string, payload: unknown) {
    if (stopped || !client.connected || !joined) return false;
    client.publish({
      destination: `${appPrefix}/${action}`,
      body: JSON.stringify(payload),
    });
    return true;
  }

  const client = new Client({
    brokerURL: endpoint.href,
    webSocketFactory: options.webSocketFactory,
    reconnectDelay: 1000,
    maxReconnectDelay: 30000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    connectionTimeout: 10000,
    discardWebsocketOnCommFailure: true,
    debug: () => {},
    beforeConnect: async () => {
      if (stopped) {
        void client.deactivate();
        return;
      }
      const currentEpoch = epoch;
      try {
        const token = await options.getToken();
        if (stopped || currentEpoch !== epoch) return;
        if (!token) {
          failFatal('AUTH', 'Không thể xác thực kết nối. Vui lòng đăng nhập lại.');
          return;
        }
        client.connectHeaders = { Authorization: `Bearer ${token}` };
      } catch {
        if (!stopped && currentEpoch === epoch) {
          failFatal('AUTH', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        }
      }
    },
    onConnect: () => {
      if (stopped) {
        shutdown(true);
        return;
      }
      epoch++;
      joined = false;
      highestRevision = -1;
      unsubscribeAll();
      const currentEpoch = epoch;

      subscriptions.push(
        client.subscribe('/user/queue/game', (frame) => {
          if (currentEpoch === epoch) handleFrame(frame);
        }),
      );

      clearJoinTimeout();
      joinTimeout = setTimeout(() => {
        if (!stopped && currentEpoch === epoch && !joined) {
          client.forceDisconnect();
        }
      }, 10000);

      const joinCode = knownInviteCode || options.inviteCode;
      client.publish({
        destination: `${appPrefix}/join`,
        body: JSON.stringify(joinCode ? { inviteCode: joinCode } : {}),
      });
    },
    onStompError: () => {
      failFatal('PROTOCOL', 'Kết nối bị từ chối. Vui lòng thử vào lại bàn.');
    },
    onWebSocketClose: () => {
      clearJoinTimeout();
      unsubscribeAll();
      epoch++;
      joined = false;
      if (stopped) return;
      emit({ connection: 'reconnecting' });
    },
  });

  return {
    connect() {
      if (started || stopped) return;
      started = true;
      emit({ connection: 'connecting', error: '', errorCode: null });
      client.activate();
    },
    disconnect() {
      if (stopped) return;
      stopped = true;
      clearJoinTimeout();
      if (client.connected && joined) {
        try {
          client.publish({ destination: `${appPrefix}/leave`, body: '{}' });
        } catch {
          // Ignore send errors on teardown.
        }
        emit({ connection: 'disconnected' });
        setTimeout(() => shutdown(false), 60);
      } else {
        emit({ connection: 'disconnected' });
        shutdown(true);
      }
    },
    clearError() {
      if (snapshot.error || snapshot.errorCode) {
        emit({ error: '', errorCode: null });
      }
    },
    takeSeat(seat: GameSeatChoice) {
      return sendCommand('seat', { seat });
    },
    setReady(ready: boolean) {
      return sendCommand('ready', { ready });
    },
    sendAction(actionType: string, payload: Record<string, unknown> = {}) {
      return sendCommand('action', { actionType, payload, clientActionId: createActionId() });
    },
    resign() {
      return sendCommand('resign', {});
    },
    requestRematch() {
      return sendCommand('rematch', {});
    },
    sendChat(content: string) {
      return sendCommand('chat', { clientMessageId: createActionId(), content });
    },
    sendEmote(emoteCode: GameEmoteCode) {
      return sendCommand('emote', { emoteCode });
    },
    addBot(slot: PlayerSlot | null, difficulty: BotDifficulty) {
      return sendCommand('bot/add', { slot: slot ?? undefined, difficulty });
    },
    removeBot(slot: PlayerSlot) {
      return sendCommand('bot/remove', { slot });
    },
  };
}
