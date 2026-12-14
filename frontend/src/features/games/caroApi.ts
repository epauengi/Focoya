import { ApiError, apiRequest } from '../../auth/session';
import {
  isCaroRoomId,
  normalizeCaroInviteCode,
  parseCaroRoomSummary,
  type CaroRoomSummary,
  type CaroRule,
  type CaroVisibility,
} from './caroTypes';

export type CreateCaroRoomInput = {
  name: string;
  visibility: CaroVisibility;
  rule: CaroRule;
  turnSeconds: number;
};

export async function listCaroRooms(signal?: AbortSignal): Promise<CaroRoomSummary[]> {
  const response = await apiRequest('/games/caro/rooms', { signal, cache: 'no-store' });
  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Danh sách bàn chơi không hợp lệ.');
  }
  return data.map(parseCaroRoomSummary);
}

export async function getCaroRoom(roomId: string, signal?: AbortSignal): Promise<CaroRoomSummary> {
  if (!isCaroRoomId(roomId)) {
    throw new ApiError(404, 'Bàn chơi không tồn tại.');
  }
  const response = await apiRequest(`/games/caro/rooms/${roomId}`, { signal, cache: 'no-store' });
  return parseCaroRoomSummary(await response.json());
}

export async function createCaroRoom(input: CreateCaroRoomInput): Promise<CaroRoomSummary> {
  const name = input.name.trim();
  if (!name || name.length > 60) {
    throw new ApiError(400, 'Tên bàn cần từ 1 đến 60 ký tự.');
  }
  const response = await apiRequest('/games/caro/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      visibility: input.visibility,
      rule: input.rule,
      turnSeconds: input.turnSeconds,
    }),
  });
  return parseCaroRoomSummary(await response.json());
}

export async function joinCaroByCode(rawCode: string): Promise<CaroRoomSummary> {
  const inviteCode = normalizeCaroInviteCode(rawCode);
  const response = await apiRequest('/games/caro/rooms/join-by-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCode }),
  });
  return parseCaroRoomSummary(await response.json());
}

export function caroApiErrorMessage(error: unknown, fallback = 'Không thể kết nối máy chủ. Vui lòng thử lại.'): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
