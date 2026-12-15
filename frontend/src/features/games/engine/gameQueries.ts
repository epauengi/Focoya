import { queryOptions } from '@tanstack/react-query';
import { getGameRoom, listGameCatalog, listGameRooms } from './gameApi';
import type { GameType } from './gameTypes';

export const gameKeys = {
  all: ['games', 'engine'] as const,
  catalog: () => ['games', 'engine', 'catalog'] as const,
  list: (gameType?: GameType) => ['games', 'engine', 'rooms', gameType ?? 'all'] as const,
  detail: (roomId: string | undefined) => ['games', 'engine', 'room', roomId] as const,
};

export function gameCatalogQuery() {
  return queryOptions({
    queryKey: gameKeys.catalog(),
    queryFn: ({ signal }) => listGameCatalog(signal),
    staleTime: 5 * 60 * 1000,
  });
}

export function gameRoomsQuery(gameType?: GameType) {
  return queryOptions({
    queryKey: gameKeys.list(gameType),
    queryFn: ({ signal }) => listGameRooms(gameType, signal),
    refetchInterval: 8000,
  });
}

export function gameRoomQuery(roomId: string | undefined) {
  return queryOptions({
    queryKey: gameKeys.detail(roomId),
    queryFn: ({ signal }) => getGameRoom(roomId ?? '', signal),
    enabled: Boolean(roomId),
    retry: false,
  });
}
