import { ApiError, apiRequest } from '../../../auth/session';
import {
  isGameRoomId,
  normalizeGameInviteCode,
  parseGameCatalogEntry,
  parseGameRoomSummary,
  type BotDifficulty,
  type GameCatalogEntry,
  type GameRoomSummary,
  type GameType,
  type GameVisibility,
} from './gameTypes';

export type CreateGameRoomInput = {
  gameType: GameType;
  name: string;
  visibility: GameVisibility;
  turnSeconds?: number;
  config?: Record<string, unknown>;
  botCount?: number;
  botDifficulty?: BotDifficulty;
};

export async function listGameCatalog(signal?: AbortSignal): Promise<GameCatalogEntry[]> {
  const response = await apiRequest('/games/catalog', { signal, cache: 'no-store' });
  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Danh mục trò chơi không hợp lệ.');
  }
  return data.map(parseGameCatalogEntry);
}

export async function listGameRooms(gameType?: GameType, signal?: AbortSignal): Promise<GameRoomSummary[]> {
  const path = gameType ? `/games/rooms?gameType=${encodeURIComponent(gameType)}` : '/games/rooms';
  const response = await apiRequest(path, { signal, cache: 'no-store' });
  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Danh sách bàn chơi không hợp lệ.');
  }
  return data.map(parseGameRoomSummary);
}

export async function getGameRoom(roomId: string, signal?: AbortSignal): Promise<GameRoomSummary> {
  if (!isGameRoomId(roomId)) {
    throw new ApiError(404, 'Bàn chơi không tồn tại.');
  }
  const response = await apiRequest(`/games/rooms/${roomId}`, { signal, cache: 'no-store' });
  return parseGameRoomSummary(await response.json());
}

export async function createGameRoom(input: CreateGameRoomInput): Promise<GameRoomSummary> {
  const name = input.name.trim();
  if (!name || name.length > 60) {
    throw new ApiError(400, 'Tên bàn cần từ 1 đến 60 ký tự.');
  }
  const response = await apiRequest('/games/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      gameType: input.gameType,
      name,
      visibility: input.visibility,
      turnSeconds: input.turnSeconds,
      config: input.config ?? {},
      botCount: input.botCount,
      botDifficulty: input.botDifficulty,
    }),
  });
  return parseGameRoomSummary(await response.json());
}

export async function joinGameByCode(rawCode: string): Promise<GameRoomSummary> {
  const inviteCode = normalizeGameInviteCode(rawCode);
  const response = await apiRequest('/games/rooms/join-by-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCode }),
  });
  return parseGameRoomSummary(await response.json());
}

export function gameApiErrorMessage(error: unknown, fallback = 'Không thể kết nối máy chủ. Vui lòng thử lại.'): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
