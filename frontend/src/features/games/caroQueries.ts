import { queryOptions } from '@tanstack/react-query';
import { getCaroRoom, listCaroRooms } from './caroApi';

export const caroKeys = {
  all: ['games', 'caro'] as const,
  list: () => ['games', 'caro', 'rooms'] as const,
  detail: (roomId: string | undefined) => ['games', 'caro', 'room', roomId] as const,
};

export function caroRoomsQuery() {
  return queryOptions({
    queryKey: caroKeys.list(),
    queryFn: ({ signal }) => listCaroRooms(signal),
    refetchInterval: 8000,
  });
}

export function caroRoomQuery(roomId: string | undefined) {
  return queryOptions({
    queryKey: caroKeys.detail(roomId),
    queryFn: ({ signal }) => getCaroRoom(roomId ?? '', signal),
    enabled: Boolean(roomId),
    retry: false,
  });
}
