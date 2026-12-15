export const BOARD_SIZE = 15;
export const TURN_OPTIONS = [15, 30, 45, 60] as const;

export type CaroRule = 'VN_BLOCK_TWO_ENDS' | 'FREE_FIVE';
export type CaroVisibility = 'PUBLIC' | 'PRIVATE';
export type CaroGameStatus = 'WAITING' | 'PLAYING' | 'FINISHED';
export type CaroWinReason = 'FIVE_IN_ROW' | 'TIMEOUT' | 'RESIGN' | 'FORFEIT_DISCONNECT' | 'DRAW';
export type CaroMark = 'X' | 'O';
export type CaroSeatChoice = CaroMark | 'SPECTATOR';

export const RULE_LABELS: Record<CaroRule, { name: string; summary: string }> = {
  VN_BLOCK_TWO_ENDS: {
    name: 'Chặn 2 đầu',
    summary: '5 quân liên tiếp không bị đối thủ chặn cả 2 đầu.',
  },
  FREE_FIVE: {
    name: 'Tự do 5 quân',
    summary: 'Đủ 5 quân liên tiếp theo mọi hướng là thắng ngay.',
  },
};

export type CaroCell = {
  row: number;
  col: number;
};

export type CaroSeatInfo = {
  userId: string;
  displayName: string;
  avatarKey: string | null;
  ready: boolean;
  connected: boolean;
  rematchRequested: boolean;
};

export type CaroSpectatorInfo = {
  userId: string;
  displayName: string;
  avatarKey: string | null;
};

export type CaroLastMove = {
  row: number;
  col: number;
  mark: CaroMark;
  moveNumber: number;
  playedAt: string;
};

export type CaroRoomSummary = {
  id: string;
  name: string;
  visibility: CaroVisibility;
  inviteCode: string | null;
  rule: CaroRule;
  turnSeconds: number;
  status: CaroGameStatus;
  hostUserId: string;
  hostDisplayName: string;
  playerX: CaroSeatInfo | null;
  playerO: CaroSeatInfo | null;
  spectatorCount: number;
  scoreX: number;
  scoreO: number;
  draws: number;
  createdAt: string;
};

export type CaroStateEvent = {
  type: 'CARO_STATE';
  roomId: string;
  revision: number;
  name: string;
  visibility: CaroVisibility;
  inviteCode: string | null;
  rule: CaroRule;
  turnSeconds: number;
  status: CaroGameStatus;
  hostUserId: string;
  playerX: CaroSeatInfo | null;
  playerO: CaroSeatInfo | null;
  spectators: CaroSpectatorInfo[];
  board: number[][];
  moveCount: number;
  currentTurn: CaroMark | null;
  turnDeadlineEpochMs: number | null;
  lastMove: CaroLastMove | null;
  winner: CaroMark | null;
  winReason: CaroWinReason | null;
  winningLine: CaroCell[];
  scoreX: number;
  scoreO: number;
  draws: number;
};

export type CaroChatMessage = {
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

export type CaroErrorEvent = {
  type: 'CARO_ERROR';
  roomId: string | null;
  clientActionId: string | null;
  code: string;
  message: string;
};

export type CaroServerEvent =
  | CaroStateEvent
  | CaroErrorEvent
  | { type: 'CARO_CHAT_MESSAGE'; roomId: string; message: CaroChatMessage }
  | { type: 'CARO_CHAT_HISTORY'; roomId: string; messages: CaroChatMessage[] };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITE_CODE_REGEX = /^[A-Z0-9]{6}$/;
const RULES = new Set<CaroRule>(['VN_BLOCK_TWO_ENDS', 'FREE_FIVE']);
const VISIBILITIES = new Set<CaroVisibility>(['PUBLIC', 'PRIVATE']);
const STATUSES = new Set<CaroGameStatus>(['WAITING', 'PLAYING', 'FINISHED']);
const WIN_REASONS = new Set<CaroWinReason>(['FIVE_IN_ROW', 'TIMEOUT', 'RESIGN', 'FORFEIT_DISCONNECT', 'DRAW']);

export function isCaroRoomId(value: string | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function normalizeCaroInviteCode(value: string): string {
  const trimmed = value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(trimmed)) {
    throw new Error('Mã bàn gồm đúng 6 chữ cái A–Z hoặc chữ số 0–9.');
  }
  return trimmed;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Dữ liệu bàn chơi không hợp lệ.');
  }
  return value as Record<string, unknown>;
}

function parseSeat(value: unknown): CaroSeatInfo | null {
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
  return {
    userId: obj.userId,
    displayName: obj.displayName,
    avatarKey: obj.avatarKey ?? null,
    ready: obj.ready,
    connected: obj.connected,
    rematchRequested: obj.rematchRequested,
  };
}

function parseSpectator(value: unknown): CaroSpectatorInfo {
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

function parseLastMove(value: unknown): CaroLastMove | null {
  if (value === null || value === undefined) return null;
  const obj = asRecord(value);
  if (!Number.isInteger(obj.row) || !Number.isInteger(obj.col)
      || (obj.mark !== 'X' && obj.mark !== 'O')
      || !Number.isInteger(obj.moveNumber)
      || typeof obj.playedAt !== 'string') {
    throw new Error('Dữ liệu nước đi không hợp lệ.');
  }
  return {
    row: obj.row as number,
    col: obj.col as number,
    mark: obj.mark,
    moveNumber: obj.moveNumber as number,
    playedAt: obj.playedAt,
  };
}

function parseCell(value: unknown): CaroCell {
  const obj = asRecord(value);
  if (!Number.isInteger(obj.row) || !Number.isInteger(obj.col)) {
    throw new Error('Tọa độ ô cờ không hợp lệ.');
  }
  return { row: obj.row as number, col: obj.col as number };
}

function parseBoard(value: unknown): number[][] {
  if (!Array.isArray(value) || value.length !== BOARD_SIZE) {
    throw new Error('Kích thước bàn cờ không hợp lệ.');
  }
  return value.map((row) => {
    if (!Array.isArray(row) || row.length !== BOARD_SIZE
        || !row.every((cell) => cell === 0 || cell === 1 || cell === 2)) {
      throw new Error('Dữ liệu ô cờ không hợp lệ.');
    }
    return row as number[];
  });
}

function parseChatMessage(value: unknown): CaroChatMessage {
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

export function parseCaroRoomSummary(value: unknown): CaroRoomSummary {
  const obj = asRecord(value);
  if (typeof obj.id !== 'string' || !UUID_REGEX.test(obj.id)
      || typeof obj.name !== 'string'
      || !VISIBILITIES.has(obj.visibility as CaroVisibility)
      || (obj.inviteCode !== null && obj.inviteCode !== undefined
          && (typeof obj.inviteCode !== 'string' || !INVITE_CODE_REGEX.test(obj.inviteCode)))
      || !RULES.has(obj.rule as CaroRule)
      || !Number.isInteger(obj.turnSeconds)
      || !STATUSES.has(obj.status as CaroGameStatus)
      || typeof obj.hostUserId !== 'string' || !UUID_REGEX.test(obj.hostUserId)
      || typeof obj.hostDisplayName !== 'string'
      || !Number.isInteger(obj.spectatorCount)
      || !Number.isInteger(obj.scoreX)
      || !Number.isInteger(obj.scoreO)
      || !Number.isInteger(obj.draws)
      || typeof obj.createdAt !== 'string') {
    throw new Error('Dữ liệu bàn Caro không hợp lệ.');
  }
  return {
    id: obj.id,
    name: obj.name,
    visibility: obj.visibility as CaroVisibility,
    inviteCode: obj.inviteCode ?? null,
    rule: obj.rule as CaroRule,
    turnSeconds: obj.turnSeconds as number,
    status: obj.status as CaroGameStatus,
    hostUserId: obj.hostUserId,
    hostDisplayName: obj.hostDisplayName,
    playerX: parseSeat(obj.playerX),
    playerO: parseSeat(obj.playerO),
    spectatorCount: obj.spectatorCount as number,
    scoreX: obj.scoreX as number,
    scoreO: obj.scoreO as number,
    draws: obj.draws as number,
    createdAt: obj.createdAt,
  };
}

export function parseCaroStateEvent(value: unknown): CaroStateEvent {
  const obj = asRecord(value);
  if (obj.type !== 'CARO_STATE'
      || typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)
      || !Number.isSafeInteger(obj.revision)
      || typeof obj.name !== 'string'
      || !VISIBILITIES.has(obj.visibility as CaroVisibility)
      || (obj.inviteCode !== null && obj.inviteCode !== undefined
          && (typeof obj.inviteCode !== 'string' || !INVITE_CODE_REGEX.test(obj.inviteCode)))
      || !RULES.has(obj.rule as CaroRule)
      || !Number.isInteger(obj.turnSeconds)
      || !STATUSES.has(obj.status as CaroGameStatus)
      || typeof obj.hostUserId !== 'string' || !UUID_REGEX.test(obj.hostUserId)
      || !Array.isArray(obj.spectators)
      || !Number.isInteger(obj.moveCount)
      || (obj.currentTurn !== null && obj.currentTurn !== undefined && obj.currentTurn !== 'X' && obj.currentTurn !== 'O')
      || (obj.turnDeadlineEpochMs !== null && obj.turnDeadlineEpochMs !== undefined && typeof obj.turnDeadlineEpochMs !== 'number')
      || (obj.winner !== null && obj.winner !== undefined && obj.winner !== 'X' && obj.winner !== 'O')
      || (obj.winReason !== null && obj.winReason !== undefined && !WIN_REASONS.has(obj.winReason as CaroWinReason))
      || !Array.isArray(obj.winningLine)
      || !Number.isInteger(obj.scoreX)
      || !Number.isInteger(obj.scoreO)
      || !Number.isInteger(obj.draws)) {
    throw new Error('Trạng thái ván đấu không hợp lệ.');
  }

  return {
    type: 'CARO_STATE',
    roomId: obj.roomId,
    revision: obj.revision as number,
    name: obj.name,
    visibility: obj.visibility as CaroVisibility,
    inviteCode: obj.inviteCode ?? null,
    rule: obj.rule as CaroRule,
    turnSeconds: obj.turnSeconds as number,
    status: obj.status as CaroGameStatus,
    hostUserId: obj.hostUserId,
    playerX: parseSeat(obj.playerX),
    playerO: parseSeat(obj.playerO),
    spectators: obj.spectators.map(parseSpectator),
    board: parseBoard(obj.board),
    moveCount: obj.moveCount as number,
    currentTurn: (obj.currentTurn ?? null) as CaroMark | null,
    turnDeadlineEpochMs: (obj.turnDeadlineEpochMs ?? null) as number | null,
    lastMove: parseLastMove(obj.lastMove),
    winner: (obj.winner ?? null) as CaroMark | null,
    winReason: (obj.winReason ?? null) as CaroWinReason | null,
    winningLine: obj.winningLine.map(parseCell),
    scoreX: obj.scoreX as number,
    scoreO: obj.scoreO as number,
    draws: obj.draws as number,
  };
}

export function parseCaroServerEvent(rawBody: string): CaroServerEvent {
  const parsed: unknown = JSON.parse(rawBody);
  const obj = asRecord(parsed);
  if (obj.type === 'CARO_STATE') {
    return parseCaroStateEvent(obj);
  }
  if (obj.type === 'CARO_ERROR') {
    if (typeof obj.code !== 'string' || typeof obj.message !== 'string') {
      throw new Error('Lỗi bàn chơi không hợp lệ.');
    }
    return {
      type: 'CARO_ERROR',
      roomId: typeof obj.roomId === 'string' ? obj.roomId : null,
      clientActionId: typeof obj.clientActionId === 'string' ? obj.clientActionId : null,
      code: obj.code,
      message: obj.message,
    };
  }
  if (obj.type === 'CARO_CHAT_MESSAGE') {
    if (typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId)) {
      throw new Error('Tin nhắn không hợp lệ.');
    }
    return {
      type: 'CARO_CHAT_MESSAGE',
      roomId: obj.roomId,
      message: parseChatMessage(obj.message),
    };
  }
  if (obj.type === 'CARO_CHAT_HISTORY') {
    if (typeof obj.roomId !== 'string' || !UUID_REGEX.test(obj.roomId) || !Array.isArray(obj.messages)) {
      throw new Error('Lịch sử trò chuyện không hợp lệ.');
    }
    return {
      type: 'CARO_CHAT_HISTORY',
      roomId: obj.roomId,
      messages: obj.messages.map(parseChatMessage),
    };
  }
  throw new Error('Sự kiện bàn chơi không xác định.');
}
