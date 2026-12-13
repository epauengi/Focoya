import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '../../auth/session';
import { parseMediaItem, type MediaItem } from './roomMedia';

export const mediaKeys = {
  presets: ['rooms', 'media', 'presets'] as const,
};

export function mediaPresetsQuery() {
  return queryOptions({
    queryKey: mediaKeys.presets,
    staleTime: 30 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const response = await apiRequest('/media/presets', { signal });
      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error('Danh sách nhạc gợi ý không hợp lệ.');
      }
      return data
        .map(parseMediaItem)
        .filter((item): item is MediaItem => item !== null);
    },
  });
}

export async function resolveMediaUrl(url: string, signal?: AbortSignal): Promise<MediaItem> {
  const response = await apiRequest('/media/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal,
  });
  const data: unknown = await response.json();
  const parsed = parseMediaItem(data);
  if (!parsed) {
    throw new Error('Dữ liệu bài hát trả về không hợp lệ.');
  }
  return parsed;
}
