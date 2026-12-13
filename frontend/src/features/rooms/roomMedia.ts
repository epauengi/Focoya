export type MediaProvider = 'YOUTUBE' | 'SPOTIFY' | 'SOUNDCLOUD';
export type MediaType = 'VIDEO' | 'PLAYLIST' | 'TRACK' | 'ALBUM' | 'EPISODE' | 'SHOW' | 'SET';

export type MediaItem = {
  id: string;
  provider: MediaProvider;
  mediaType: MediaType;
  externalId: string;
  canonicalUrl: string;
  embedUrl: string;
  title: string;
  authorName: string;
  thumbnailUrl: string | null;
  preset: boolean;
  category: string | null;
};

export type StoredMediaState = {
  queue: MediaItem[];
  activeId: string | null;
};

export const ROOM_MEDIA_STORAGE_KEY = 'focoya:room-media:state:v1';
export const MAX_MEDIA_QUEUE_ITEMS = 30;
export const MAX_MEDIA_URL_LENGTH = 512;

const PROVIDERS = new Set<MediaProvider>(['YOUTUBE', 'SPOTIFY', 'SOUNDCLOUD']);
const MEDIA_TYPES = new Set<MediaType>(['VIDEO', 'PLAYLIST', 'TRACK', 'ALBUM', 'EPISODE', 'SHOW', 'SET']);

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);
const SPOTIFY_HOSTS = new Set(['open.spotify.com']);
const SOUNDCLOUD_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);
const SOUNDCLOUD_RESERVED = new Set([
  'discover', 'stream', 'search', 'settings', 'you', 'upload',
  'charts', 'people', 'pages', 'terms-of-use', 'privacy',
  'signin', 'signup', 'notifications', 'messages', 'pro', 'jobs',
]);
const SHORTENER_HOSTS = new Set([
  'spotify.link', 'spoti.fi', 'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'rb.gy',
]);

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_PLAYLIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const YOUTUBE_PATH_VIDEO = /^\/(?:live|shorts|embed)\/([A-Za-z0-9_-]{11})\/?$/;
const SPOTIFY_PATH = /^\/(?:intl-[a-zA-Z0-9-]+\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]{22})\/?$/;
const SOUNDCLOUD_SEGMENT = /^[a-zA-Z0-9_-]{1,120}$/;

export const FALLBACK_MEDIA_PRESETS: readonly MediaItem[] = [
  {
    id: 'youtube:video:jfKfPfyJRdk',
    provider: 'YOUTUBE',
    mediaType: 'VIDEO',
    externalId: 'jfKfPfyJRdk',
    canonicalUrl: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    embedUrl: 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0&modestbranding=1',
    title: 'lofi hip hop radio — beats to relax/study to',
    authorName: 'Lofi Girl',
    thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    preset: true,
    category: 'Lofi',
  },
  {
    id: 'youtube:video:lTRiuFIWV54',
    provider: 'YOUTUBE',
    mediaType: 'VIDEO',
    externalId: 'lTRiuFIWV54',
    canonicalUrl: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
    embedUrl: 'https://www.youtube-nocookie.com/embed/lTRiuFIWV54?rel=0&modestbranding=1',
    title: '1 A.M Study Session [lofi hip hop]',
    authorName: 'Lofi Girl',
    thumbnailUrl: 'https://i.ytimg.com/vi/lTRiuFIWV54/hqdefault.jpg',
    preset: true,
    category: 'Đêm khuya',
  },
  {
    id: 'youtube:video:4xDzrJKXOOY',
    provider: 'YOUTUBE',
    mediaType: 'VIDEO',
    externalId: '4xDzrJKXOOY',
    canonicalUrl: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    embedUrl: 'https://www.youtube-nocookie.com/embed/4xDzrJKXOOY?rel=0&modestbranding=1',
    title: 'synthwave radio — beats to chill/game to',
    authorName: 'Lofi Girl',
    thumbnailUrl: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
    preset: true,
    category: 'Synthwave',
  },
  {
    id: 'youtube:video:n61ULEU7CO0',
    provider: 'YOUTUBE',
    mediaType: 'VIDEO',
    externalId: 'n61ULEU7CO0',
    canonicalUrl: 'https://www.youtube.com/watch?v=n61ULEU7CO0',
    embedUrl: 'https://www.youtube-nocookie.com/embed/n61ULEU7CO0?rel=0&modestbranding=1',
    title: 'Best of lofi hip hop — beats to relax/study to',
    authorName: 'Lofi Girl',
    thumbnailUrl: 'https://i.ytimg.com/vi/n61ULEU7CO0/hqdefault.jpg',
    preset: true,
    category: 'Tập trung',
  },
  {
    id: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn',
    provider: 'SPOTIFY',
    mediaType: 'PLAYLIST',
    externalId: '37i9dQZF1DWWQRwui0ExPn',
    canonicalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0',
    title: 'Lofi Beats',
    authorName: 'Spotify',
    thumbnailUrl: null,
    preset: true,
    category: 'Spotify',
  },
  {
    id: 'spotify:playlist:37i9dQZF1DWZeKCadgRdKQ',
    provider: 'SPOTIFY',
    mediaType: 'PLAYLIST',
    externalId: '37i9dQZF1DWZeKCadgRdKQ',
    canonicalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
    title: 'Deep Focus',
    authorName: 'Spotify',
    thumbnailUrl: null,
    preset: true,
    category: 'Spotify',
  },
];

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

export function isAllowedEmbedUrl(url: string, provider: MediaProvider): boolean {
  if (typeof url !== 'string' || !url || url.length > 1024) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    return false;
  }
  switch (provider) {
    case 'YOUTUBE':
      return parsed.hostname === 'www.youtube-nocookie.com' && parsed.pathname.startsWith('/embed/');
    case 'SPOTIFY':
      return parsed.hostname === 'open.spotify.com' && parsed.pathname.startsWith('/embed/');
    case 'SOUNDCLOUD':
      return parsed.hostname === 'w.soundcloud.com' && parsed.pathname.startsWith('/player/');
    default:
      return false;
  }
}

function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 1024) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseMediaItem(raw: unknown): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.id !== 'string' || !candidate.id.trim() ||
    typeof candidate.provider !== 'string' || !PROVIDERS.has(candidate.provider as MediaProvider) ||
    typeof candidate.mediaType !== 'string' || !MEDIA_TYPES.has(candidate.mediaType as MediaType) ||
    typeof candidate.externalId !== 'string' || !candidate.externalId.trim() ||
    typeof candidate.canonicalUrl !== 'string' || !isSafeHttpsUrl(candidate.canonicalUrl) ||
    typeof candidate.embedUrl !== 'string' ||
    !isAllowedEmbedUrl(candidate.embedUrl, candidate.provider as MediaProvider) ||
    typeof candidate.title !== 'string' || !candidate.title.trim() ||
    typeof candidate.authorName !== 'string' || !candidate.authorName.trim()
  ) {
    return null;
  }

  const thumbnailUrl = isSafeHttpsUrl(candidate.thumbnailUrl) ? candidate.thumbnailUrl : null;
  const category = typeof candidate.category === 'string' && candidate.category.trim()
    ? candidate.category.trim()
    : null;

  return {
    id: candidate.id.trim(),
    provider: candidate.provider as MediaProvider,
    mediaType: candidate.mediaType as MediaType,
    externalId: candidate.externalId.trim(),
    canonicalUrl: candidate.canonicalUrl,
    embedUrl: candidate.embedUrl,
    title: candidate.title.trim(),
    authorName: candidate.authorName.trim(),
    thumbnailUrl,
    preset: Boolean(candidate.preset),
    category,
  };
}

export function clientParseMediaUrl(rawUrl: string): { ok: true; url: string; provider: MediaProvider } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng dán đường dẫn YouTube, Spotify hoặc SoundCloud.' };
  }
  if (trimmed.length > MAX_MEDIA_URL_LENGTH) {
    return { ok: false, error: `Đường dẫn quá dài (tối đa ${MAX_MEDIA_URL_LENGTH} ký tự).` };
  }
  if (/\s/.test(trimmed)) {
    return { ok: false, error: 'Đường dẫn không được chứa khoảng trắng.' };
  }

  let uri: URL;
  try {
    uri = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Đường dẫn không hợp lệ. Hãy dán URL bắt đầu bằng https://.' };
  }

  if (uri.protocol !== 'https:' && uri.protocol !== 'http:') {
    return { ok: false, error: 'Chỉ hỗ trợ đường dẫn http:// hoặc https://.' };
  }
  if (uri.username || uri.password || uri.port) {
    return { ok: false, error: 'Đường dẫn chứa thông tin không hợp lệ.' };
  }

  const host = uri.hostname.toLowerCase();
  if (SHORTENER_HOSTS.has(host)) {
    return { ok: false, error: 'Không hỗ trợ link rút gọn. Hãy mở link và sao chép URL đầy đủ từ thanh địa chỉ.' };
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (host === 'youtu.be') {
      const id = uri.pathname.replace(/^\/+|\/+$/g, '');
      if (YOUTUBE_VIDEO_ID.test(id)) return { ok: true, url: trimmed, provider: 'YOUTUBE' };
      return { ok: false, error: 'Link youtu.be không chứa mã video hợp lệ.' };
    }
    if (YOUTUBE_PATH_VIDEO.test(uri.pathname)) {
      return { ok: true, url: trimmed, provider: 'YOUTUBE' };
    }
    if (uri.pathname === '/watch' || uri.pathname === '/watch/') {
      const v = uri.searchParams.get('v');
      const list = uri.searchParams.get('list');
      if ((v && YOUTUBE_VIDEO_ID.test(v)) || (!v && list && YOUTUBE_PLAYLIST_ID.test(list))) {
        return { ok: true, url: trimmed, provider: 'YOUTUBE' };
      }
    }
    if (uri.pathname === '/playlist' || uri.pathname === '/playlist/') {
      const list = uri.searchParams.get('list');
      if (list && YOUTUBE_PLAYLIST_ID.test(list)) {
        return { ok: true, url: trimmed, provider: 'YOUTUBE' };
      }
    }
    return { ok: false, error: 'Link YouTube cần trỏ tới video, live stream hoặc playlist cụ thể.' };
  }

  if (SPOTIFY_HOSTS.has(host)) {
    if (SPOTIFY_PATH.test(uri.pathname)) {
      return { ok: true, url: trimmed, provider: 'SPOTIFY' };
    }
    return { ok: false, error: 'Link Spotify chỉ hỗ trợ track, album, playlist, episode hoặc show.' };
  }

  if (SOUNDCLOUD_HOSTS.has(host)) {
    const segments = uri.pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    const valid =
      (segments.length === 2 &&
        SOUNDCLOUD_SEGMENT.test(segments[0]) &&
        SOUNDCLOUD_SEGMENT.test(segments[1]) &&
        !SOUNDCLOUD_RESERVED.has(segments[0].toLowerCase()) &&
        segments[1].toLowerCase() !== 'sets') ||
      (segments.length === 3 &&
        SOUNDCLOUD_SEGMENT.test(segments[0]) &&
        segments[1].toLowerCase() === 'sets' &&
        SOUNDCLOUD_SEGMENT.test(segments[2]) &&
        !SOUNDCLOUD_RESERVED.has(segments[0].toLowerCase()));
    if (valid) return { ok: true, url: trimmed, provider: 'SOUNDCLOUD' };
    return { ok: false, error: 'Link SoundCloud cần trỏ tới bài hát hoặc playlist (sets) cụ thể.' };
  }

  return { ok: false, error: 'Chỉ hỗ trợ đường dẫn trực tiếp từ YouTube, Spotify hoặc SoundCloud.' };
}

export function normalizeStoredMediaState(raw: unknown): StoredMediaState {
  if (!raw || typeof raw !== 'object') {
    return { queue: [], activeId: null };
  }
  const obj = raw as Record<string, unknown>;
  const rawQueue = Array.isArray(obj.queue) ? obj.queue : [];
  const seen = new Set<string>();
  const queue: MediaItem[] = [];

  for (const entry of rawQueue) {
    if (queue.length >= MAX_MEDIA_QUEUE_ITEMS) break;
    const item = parseMediaItem(entry);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    queue.push(item);
  }

  const activeId = typeof obj.activeId === 'string' && seen.has(obj.activeId)
    ? obj.activeId
    : null;

  return { queue, activeId };
}

export function readStoredMediaState(storage: StorageLike | null = getDefaultStorage()): StoredMediaState {
  if (!storage) return { queue: [], activeId: null };
  try {
    const raw = storage.getItem(ROOM_MEDIA_STORAGE_KEY);
    if (!raw) return { queue: [], activeId: null };
    return normalizeStoredMediaState(JSON.parse(raw));
  } catch {
    return { queue: [], activeId: null };
  }
}

export function writeStoredMediaState(
  state: StoredMediaState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const normalized = normalizeStoredMediaState(state);
    storage.setItem(ROOM_MEDIA_STORAGE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function enqueueMediaItem(queue: readonly MediaItem[], item: MediaItem): MediaItem[] {
  const existingIndex = queue.findIndex((entry) => entry.id === item.id);
  if (existingIndex >= 0) {
    const next = [...queue];
    next[existingIndex] = item;
    return next;
  }
  if (queue.length >= MAX_MEDIA_QUEUE_ITEMS) {
    return [...queue.slice(1), item];
  }
  return [...queue, item];
}

export function removeMediaItem(
  queue: readonly MediaItem[],
  id: string,
  activeId: string | null,
): StoredMediaState {
  const index = queue.findIndex((item) => item.id === id);
  if (index === -1) {
    return { queue: [...queue], activeId };
  }
  const nextQueue = queue.filter((item) => item.id !== id);
  if (activeId !== id) {
    return { queue: nextQueue, activeId };
  }
  if (nextQueue.length === 0) {
    return { queue: nextQueue, activeId: null };
  }
  const nextIndex = Math.min(index, nextQueue.length - 1);
  return { queue: nextQueue, activeId: nextQueue[nextIndex].id };
}

export function getAdjacentMediaId(
  queue: readonly MediaItem[],
  activeId: string | null,
  direction: 'next' | 'prev',
): string | null {
  if (queue.length === 0) return null;
  if (!activeId) return queue[0].id;
  const currentIndex = queue.findIndex((item) => item.id === activeId);
  if (currentIndex === -1) return queue[0].id;
  const delta = direction === 'next' ? 1 : -1;
  const nextIndex = (currentIndex + delta + queue.length) % queue.length;
  return queue[nextIndex].id;
}
