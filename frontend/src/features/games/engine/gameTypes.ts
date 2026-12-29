export const GAME_TYPES = [
  'gomoku',
  'battleship',
  'number-race',
  'connect-four',
  'dots-and-boxes',
  'memory-match',
  'reaction-battle',
  'math-duel',
  'reversi',
  'bulls-and-cows',
  'mancala',
  'ultimate-ttt',
  'checkers',
  'hex',
  'word-duel',
  'monopoly',
  'ludo',
  'werewolf',
  'solo-arena',
] as const;

export type GameType = (typeof GAME_TYPES)[number];
export type GameMode = 'TURN_BASED' | 'SIMULTANEOUS';
export type GameVisibility = 'PUBLIC' | 'PRIVATE';
export type GameRoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED';
export const ALL_PLAYER_SLOTS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as const;
export type PlayerSlot = (typeof ALL_PLAYER_SLOTS)[number];
export const MONOPOLY_SLOTS = ['P1', 'P2', 'P3', 'P4'] as const;
export type MonopolySlot = (typeof MONOPOLY_SLOTS)[number];
export type GameSeatChoice = PlayerSlot | 'SPECTATOR';

export const GAME_EMOTE_CODES = ['WAVE', 'GG', 'THINK', 'SHOCK', 'FIRE', 'LAUGH'] as const;
export type GameEmoteCode = (typeof GAME_EMOTE_CODES)[number];

export type GameEmoteEvent = {
  type: 'GAME_EMOTE';
  roomId: string;
  senderId: string;
  senderSlot: PlayerSlot | null;
  displayName: string;
  emoteCode: GameEmoteCode;
  sentAt: string;
};

export function slotsForMaxPlayers(maxPlayers: number): PlayerSlot[] {
  if (maxPlayers <= 2) return ['P1', 'P2'];
  if (maxPlayers === 3) return ['P1', 'P2', 'P3'];
  if (maxPlayers === 4) return ['P1', 'P2', 'P3', 'P4'];
  if (maxPlayers === 5) return ['P1', 'P2', 'P3', 'P4', 'P5'];
  return ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
}
export type GameWinReason =
  | 'NORMAL'
  | 'TIMEOUT'
  | 'RESIGN'
  | 'FORFEIT_DISCONNECT'
  | 'DRAW'
  | 'SCORE_HIGHER'
  | 'ALL_SUNK'
  | 'COMPLETED_FIRST'
  | 'CODE_CRACKED'
  | 'BANKRUPTCY'
  | 'KO';

export type GameCatalogEntry = {
  id: GameType;
  name: string;
  category: string;
  shortDescription: string;
  mode: GameMode;
  estimatedDuration: string;
  hasHiddenState: boolean;
  defaultTurnSeconds: number;
  allowedTurnSeconds: number[];
  defaultConfig: Record<string, unknown>;
  minPlayers: number;
  maxPlayers: number;
};

export type BotDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export const BOT_DIFFICULTY_LABELS: Record<BotDifficulty, string> = {
  EASY: 'Dễ',
  MEDIUM: 'Vừa',
  HARD: 'Khó',
};

export type GameSeatInfo = {
  userId: string;
  displayName: string;
  avatarKey: string | null;
  ready: boolean;
  connected: boolean;
  rematchRequested: boolean;
  bot: boolean;
  botDifficulty: BotDifficulty | null;
};

export type GameSpectatorInfo = {
  userId: string;
  displayName: string;
  avatarKey: string | null;
};

export type GameRoomSummary = {
  id: string;
  gameType: GameType;
  mode: GameMode;
  name: string;
  visibility: GameVisibility;
  inviteCode: string | null;
  turnSeconds: number;
  config: Record<string, unknown>;
  status: GameRoomStatus;
  hostUserId: string;
  hostDisplayName: string;
  player1: GameSeatInfo | null;
  player2: GameSeatInfo | null;
  maxPlayers: number;
  seats: Record<PlayerSlot, GameSeatInfo | null>;
  scores: Record<PlayerSlot, number>;
  spectatorCount: number;
  scoreP1: number;
  scoreP2: number;
  draws: number;
  createdAt: string;
};

export type GameStateEvent = {
  type: 'GAME_STATE';
  roomId: string;
  gameType: GameType;
  revision: number;
  name: string;
  visibility: GameVisibility;
  inviteCode: string | null;
  hiddenState: boolean;
  mode: GameMode;
  turnSeconds: number;
  config: Record<string, unknown>;
  status: GameRoomStatus;
  hostUserId: string;
  player1: GameSeatInfo | null;
  player2: GameSeatInfo | null;
  maxPlayers: number;
  seats: Record<PlayerSlot, GameSeatInfo | null>;
  scores: Record<PlayerSlot, number>;
  inMatchScores: Record<PlayerSlot, number>;
  spectators: GameSpectatorInfo[];
  currentTurn: PlayerSlot | null;
  turnDeadlineEpochMs: number | null;
  winner: PlayerSlot | null;
  winReason: GameWinReason | null;
  scoreP1: number;
  scoreP2: number;
  draws: number;
  inMatchScoreP1: number;
  inMatchScoreP2: number;
  state: Record<string, unknown>;
};

export type GameChatMessage = {
  id: string;
  roomId: string;
  senderId: string;
  senderDisplayName: string;
  senderAvatarKey: string | null;
  content: string;
  sentAt: string;
  sequence: number;
  clientMessageId: string;
};

export type GameErrorEvent = {
  type: 'GAME_ERROR';
  roomId: string | null;
  clientActionId: string | null;
  code: string;
  message: string;
};

export type GameServerEvent =
  | GameStateEvent
  | GameErrorEvent
  | GameEmoteEvent
  | { type: 'GAME_CHAT_MESSAGE'; roomId: string; message: GameChatMessage }
  | { type: 'GAME_CHAT_HISTORY'; roomId: string; messages: GameChatMessage[] };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITE_CODE_REGEX = /^[A-Z0-9]{6}$/;
const GAME_TYPE_SET = new Set<string>(GAME_TYPES);
const MODES = new Set<GameMode>(['TURN_BASED', 'SIMULTANEOUS']);
const VISIBILITIES = new Set<GameVisibility>(['PUBLIC', 'PRIVATE']);
const STATUSES = new Set<GameRoomStatus>(['WAITING', 'PLAYING', 'FINISHED']);
const WIN_REASONS = new Set<GameWinReason>([
  'NORMAL',
  'TIMEOUT',
  'RESIGN',
  'FORFEIT_DISCONNECT',
  'DRAW',
  'SCORE_HIGHER',
  'ALL_SUNK',
  'COMPLETED_FIRST',
  'CODE_CRACKED',
  'BANKRUPTCY',
  'KO',
]);

export function isGameRoomId(value: string | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function isValidGameType(value: string | undefined): value is GameType {
  return typeof value === 'string' && GAME_TYPE_SET.has(value);
}

export function normalizeGameInviteCode(value: string): string {
  const trimmed = value.trim().toUpperCase();
  if (!INVITE_CODE_REGEX.test(trimmed)) {
    throw new Error('Mã bàn gồm đúng 6 chữ cái A–Z hoặc chữ số 0–9.');
  }
  return trimmed;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Dữ liệu trò chơi không hợp lệ.');
  }
  return value as Record<string, unknown>;
}

function parseSeat(value: unknown): GameSeatInfo | null {
  if (value === null || value === undefined) return null;
  const obj = asRecord(value);
  if (typeof obj.userId !== 'string' || !UUID_REGEX.test(obj.userId)
      || typeof obj.displayName !== 'string'
      || (obj.avatarKey !== null && obj.avatarKey !== undefined && typeof obj.avatarKey !== 'string')
      || typeof obj.ready !== 'boolean'
      || typeof obj.connected !== 'boolean'
      || typeof obj.rematchRequested !== 'boolean') {
    throw new Error('Dữ liệu người chơi không hợp lệ.');
  }
  const botDiff = obj.botDifficulty === 'EASY' || obj.botDifficulty === 'MEDIUM' || obj.botDifficulty === 'HARD'
    ? (obj.botDifficulty as BotDifficulty)
    : null;
  return {
    userId: obj.userId,
    displayName: obj.displayName,
    avatarKey: obj.avatarKey ?? null,
    ready: obj.ready,
    connected: obj.connected,
    rematchRequested: obj.rematchRequested,
    bot: Boolean(obj.bot),
    botDifficulty: botDiff,
  };
}

function parseSpectator(value: unknown): GameSpectatorInfo {
  const obj = asRecord(value);
  if (typeof obj.userId !== 'string' || !UUID_REGEX.test(obj.userId)
      || typeof obj.displayName !== 'string'
      || (obj.avatarKey !== null && obj.avatarKey !== undefined && typeof obj.avatarKey !== 'string')) {
    throw new Error('Dữ liệu khán giả không hợp lệ.');
  }
  return {
    userId: obj.userId,
    displayName: obj.displayName,
    avatarKey: obj.avatarKey ?? null,
  };
}

function parseChatMessage(value: unknown): GameChatMessage {
  const obj = asRecord(value);
  if (typeof obj.id !== 'string' || !UUID_REGEX.test(obj.id)
      || typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)
      || typeof obj.senderId !== 'string' || !UUID_REGEX.test(obj.senderId)
      || typeof obj.senderDisplayName !== 'string'
      || (obj.senderAvatarKey !== null && obj.senderAvatarKey !== undefined && typeof obj.senderAvatarKey !== 'string')
      || typeof obj.content !== 'string'
      || typeof obj.sentAt !== 'string'
      || !Number.isSafeInteger(obj.sequence)
      || typeof obj.clientMessageId !== 'string' || !UUID_REGEX.test(obj.clientMessageId)) {
    throw new Error('Tin nhắn trò chuyện không hợp lệ.');
  }
  return {
    id: obj.id,
    roomId: obj.roomId,
    senderId: obj.senderId,
    senderDisplayName: obj.senderDisplayName,
    senderAvatarKey: obj.senderAvatarKey ?? null,
    content: obj.content,
    sentAt: obj.sentAt,
    sequence: obj.sequence as number,
    clientMessageId: obj.clientMessageId,
  };
}

export function parseGameCatalogEntry(value: unknown): GameCatalogEntry {
  const obj = asRecord(value);
  if (!isValidGameType(obj.id as string)
      || typeof obj.name !== 'string'
      || typeof obj.category !== 'string'
      || typeof obj.shortDescription !== 'string'
      || !MODES.has(obj.mode as GameMode)
      || typeof obj.estimatedDuration !== 'string'
      || typeof obj.hasHiddenState !== 'boolean'
      || !Number.isInteger(obj.defaultTurnSeconds)
      || !Array.isArray(obj.allowedTurnSeconds)) {
    throw new Error('Danh mục trò chơi không hợp lệ.');
  }
  return {
    id: obj.id as GameType,
    name: obj.name,
    category: obj.category,
    shortDescription: obj.shortDescription,
    mode: obj.mode as GameMode,
    estimatedDuration: obj.estimatedDuration,
    hasHiddenState: obj.hasHiddenState,
    defaultTurnSeconds: obj.defaultTurnSeconds as number,
    allowedTurnSeconds: obj.allowedTurnSeconds.filter((n): n is number => Number.isInteger(n)),
    defaultConfig: (obj.defaultConfig && typeof obj.defaultConfig === 'object' && !Array.isArray(obj.defaultConfig))
      ? (obj.defaultConfig as Record<string, unknown>)
      : {},
    minPlayers: typeof obj.minPlayers === 'number' && Number.isInteger(obj.minPlayers) ? obj.minPlayers : 2,
    maxPlayers: typeof obj.maxPlayers === 'number' && Number.isInteger(obj.maxPlayers) ? obj.maxPlayers : 2,
  };
}

function parseSeatsMap(raw: unknown, p1: GameSeatInfo | null, p2: GameSeatInfo | null): Record<PlayerSlot, GameSeatInfo | null> {
  const result: Record<PlayerSlot, GameSeatInfo | null> = { P1: p1, P2: p2, P3: null, P4: null, P5: null, P6: null };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    for (const slot of ALL_PLAYER_SLOTS) {
      if (slot in rec) {
        result[slot] = parseSeat(rec[slot]);
      }
    }
  }
  return result;
}

function parseScoresMap(raw: unknown, s1: number, s2: number): Record<PlayerSlot, number> {
  const result: Record<PlayerSlot, number> = { P1: s1, P2: s2, P3: 0, P4: 0, P5: 0, P6: 0 };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    for (const slot of ALL_PLAYER_SLOTS) {
      if (typeof rec[slot] === 'number' && Number.isFinite(rec[slot])) {
        result[slot] = rec[slot] as number;
      }
    }
  }
  return result;
}

export function parseGameRoomSummary(value: unknown): GameRoomSummary {
  const obj = asRecord(value);
  if (typeof obj.id !== 'string' || !UUID_REGEX.test(obj.id)
      || !isValidGameType(obj.gameType as string)
      || !MODES.has(obj.mode as GameMode)
      || typeof obj.name !== 'string'
      || !VISIBILITIES.has(obj.visibility as GameVisibility)
      || (obj.inviteCode !== null && obj.inviteCode !== undefined
          && (typeof obj.inviteCode !== 'string' || !INVITE_CODE_REGEX.test(obj.inviteCode)))
      || !Number.isInteger(obj.turnSeconds)
      || !STATUSES.has(obj.status as GameRoomStatus)
      || typeof obj.hostUserId !== 'string' || !UUID_REGEX.test(obj.hostUserId)
      || typeof obj.hostDisplayName !== 'string'
      || !Number.isInteger(obj.spectatorCount)
      || !Number.isInteger(obj.scoreP1)
      || !Number.isInteger(obj.scoreP2)
      || !Number.isInteger(obj.draws)
      || typeof obj.createdAt !== 'string') {
    throw new Error('Dữ liệu bàn chơi không hợp lệ.');
  }
  const p1 = parseSeat(obj.player1);
  const p2 = parseSeat(obj.player2);
  const maxPlayers = typeof obj.maxPlayers === 'number' && Number.isInteger(obj.maxPlayers) && obj.maxPlayers >= 2
    ? Math.min(6, obj.maxPlayers)
    : 2;
  return {
    id: obj.id,
    gameType: obj.gameType as GameType,
    mode: obj.mode as GameMode,
    name: obj.name,
    visibility: obj.visibility as GameVisibility,
    inviteCode: obj.inviteCode ?? null,
    turnSeconds: obj.turnSeconds as number,
    config: (obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config))
      ? (obj.config as Record<string, unknown>)
      : {},
    status: obj.status as GameRoomStatus,
    hostUserId: obj.hostUserId,
    hostDisplayName: obj.hostDisplayName,
    player1: p1,
    player2: p2,
    maxPlayers,
    seats: parseSeatsMap(obj.seats, p1, p2),
    scores: parseScoresMap(obj.scores, obj.scoreP1 as number, obj.scoreP2 as number),
    spectatorCount: obj.spectatorCount as number,
    scoreP1: obj.scoreP1 as number,
    scoreP2: obj.scoreP2 as number,
    draws: obj.draws as number,
    createdAt: obj.createdAt,
  };
}

export function parseGameStateEvent(value: unknown): GameStateEvent {
  const obj = asRecord(value);
  const isValidSlot = (v: unknown) => v === null || v === undefined || ALL_PLAYER_SLOTS.includes(v as PlayerSlot);
  if (obj.type !== 'GAME_STATE'
      || typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)
      || !isValidGameType(obj.gameType as string)
      || !Number.isSafeInteger(obj.revision)
      || typeof obj.name !== 'string'
      || !VISIBILITIES.has(obj.visibility as GameVisibility)
      || (obj.inviteCode !== null && obj.inviteCode !== undefined
          && (typeof obj.inviteCode !== 'string' || !INVITE_CODE_REGEX.test(obj.inviteCode)))
      || typeof obj.hiddenState !== 'boolean'
      || !MODES.has(obj.mode as GameMode)
      || !Number.isInteger(obj.turnSeconds)
      || !STATUSES.has(obj.status as GameRoomStatus)
      || typeof obj.hostUserId !== 'string' || !UUID_REGEX.test(obj.hostUserId)
      || !Array.isArray(obj.spectators)
      || !isValidSlot(obj.currentTurn)
      || (obj.turnDeadlineEpochMs !== null && obj.turnDeadlineEpochMs !== undefined && typeof obj.turnDeadlineEpochMs !== 'number')
      || !isValidSlot(obj.winner)
      || (obj.winReason !== null && obj.winReason !== undefined && !WIN_REASONS.has(obj.winReason as GameWinReason))
      || !Number.isInteger(obj.scoreP1)
      || !Number.isInteger(obj.scoreP2)
      || !Number.isInteger(obj.draws)
      || !Number.isInteger(obj.inMatchScoreP1)
      || !Number.isInteger(obj.inMatchScoreP2)) {
    throw new Error('Trạng thái ván đấu không hợp lệ.');
  }

  const p1 = parseSeat(obj.player1);
  const p2 = parseSeat(obj.player2);
  const maxPlayers = typeof obj.maxPlayers === 'number' && Number.isInteger(obj.maxPlayers) && obj.maxPlayers >= 2
    ? Math.min(6, obj.maxPlayers)
    : 2;

  return {
    type: 'GAME_STATE',
    roomId: obj.roomId,
    gameType: obj.gameType as GameType,
    revision: obj.revision as number,
    name: obj.name,
    visibility: obj.visibility as GameVisibility,
    inviteCode: obj.inviteCode ?? null,
    hiddenState: obj.hiddenState,
    mode: obj.mode as GameMode,
    turnSeconds: obj.turnSeconds as number,
    config: (obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config))
      ? (obj.config as Record<string, unknown>)
      : {},
    status: obj.status as GameRoomStatus,
    hostUserId: obj.hostUserId,
    player1: p1,
    player2: p2,
    maxPlayers,
    seats: parseSeatsMap(obj.seats, p1, p2),
    scores: parseScoresMap(obj.scores, obj.scoreP1 as number, obj.scoreP2 as number),
    inMatchScores: parseScoresMap(obj.inMatchScores, obj.inMatchScoreP1 as number, obj.inMatchScoreP2 as number),
    spectators: obj.spectators.map(parseSpectator),
    currentTurn: (obj.currentTurn ?? null) as PlayerSlot | null,
    turnDeadlineEpochMs: (obj.turnDeadlineEpochMs ?? null) as number | null,
    winner: (obj.winner ?? null) as PlayerSlot | null,
    winReason: (obj.winReason ?? null) as GameWinReason | null,
    scoreP1: obj.scoreP1 as number,
    scoreP2: obj.scoreP2 as number,
    draws: obj.draws as number,
    inMatchScoreP1: obj.inMatchScoreP1 as number,
    inMatchScoreP2: obj.inMatchScoreP2 as number,
    state: (obj.state && typeof obj.state === 'object' && !Array.isArray(obj.state))
      ? (obj.state as Record<string, unknown>)
      : {},
  };
}

export function parseGameServerEvent(rawBody: string): GameServerEvent {
  const parsed: unknown = JSON.parse(rawBody);
  const obj = asRecord(parsed);
  if (obj.type === 'GAME_STATE') {
    return parseGameStateEvent(obj);
  }
  if (obj.type === 'GAME_ERROR') {
    if (typeof obj.code !== 'string' || typeof obj.message !== 'string') {
      throw new Error('Lỗi bàn chơi không hợp lệ.');
    }
    return {
      type: 'GAME_ERROR',
      roomId: typeof obj.roomId === 'string' ? obj.roomId : null,
      clientActionId: typeof obj.clientActionId === 'string' ? obj.clientActionId : null,
      code: obj.code,
      message: obj.message,
    };
  }
  if (obj.type === 'GAME_CHAT_MESSAGE') {
    if (typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)) {
      throw new Error('Tin nhắn không hợp lệ.');
    }
    return {
      type: 'GAME_CHAT_MESSAGE',
      roomId: obj.roomId,
      message: parseChatMessage(obj.message),
    };
  }
  if (obj.type === 'GAME_CHAT_HISTORY') {
    if (typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId) || !Array.isArray(obj.messages)) {
      throw new Error('Lịch sử trò chuyện không hợp lệ.');
    }
    return {
      type: 'GAME_CHAT_HISTORY',
      roomId: obj.roomId,
      messages: obj.messages.map(parseChatMessage),
    };
  }
  if (obj.type === 'GAME_EMOTE') {
    if (typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)
        || typeof obj.senderId !== 'string' || !UUID_REGEX.test(obj.senderId)
        || typeof obj.displayName !== 'string'
        || typeof obj.emoteCode !== 'string'
        || !GAME_EMOTE_CODES.includes(obj.emoteCode as GameEmoteCode)
        || typeof obj.sentAt !== 'string') {
      throw new Error('Biểu cảm không hợp lệ.');
    }
    const senderSlot = typeof obj.senderSlot === 'string' && ALL_PLAYER_SLOTS.includes(obj.senderSlot as PlayerSlot)
      ? (obj.senderSlot as PlayerSlot)
      : null;
    return {
      type: 'GAME_EMOTE',
      roomId: obj.roomId,
      senderId: obj.senderId,
      senderSlot,
      displayName: obj.displayName,
      emoteCode: obj.emoteCode as GameEmoteCode,
      sentAt: obj.sentAt,
    };
  }
  throw new Error('Sự kiện bàn chơi không xác định.');
}
