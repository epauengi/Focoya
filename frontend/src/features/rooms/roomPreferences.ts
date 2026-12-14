import {
  AMBIENT_VOLUME_KEY,
  DEFAULT_AMBIENT_VOLUME,
  readAmbientVolume,
} from './ambientAudio';

export const ROOM_WALLPAPER_KEY = 'focoya:room:wallpaper:v1';
export const DEFAULT_WALLPAPER = '';

export type WallpaperOption = {
  id: string;
  name: string;
  src: string;
  preview: string;
};

export const BUNDLED_WALLPAPERS: readonly WallpaperOption[] = [
  { id: 'room', name: 'Theo phòng', src: '', preview: '' },
  { id: 'default', name: 'Mặc định', src: '/room-assets/bg.png', preview: '/room-assets/bg.png' },
  { id: 'rainy', name: 'Mưa', src: '/room-assets/rainy.jpg', preview: '/room-assets/rainy.jpg' },
  { id: 'autumn', name: 'Mùa thu', src: '/room-assets/autumn.png', preview: '/room-assets/autumn.png' },
  { id: 'midnight', name: 'Đêm', src: '/room-assets/midnight.png', preview: '/room-assets/midnight.png' },
  { id: 'sunset', name: 'Hoàng hôn', src: '/room-assets/sunset.jpg', preview: '/room-assets/sunset.jpg' },
];

const ALLOWED_WALLPAPERS = new Set<string>(BUNDLED_WALLPAPERS.map((item) => item.src));

export type RoomStoredPreferences = {
  wallpaper: string;
  ambientVolume: number;
};

export const DEFAULT_ROOM_PREFERENCES: RoomStoredPreferences = {
  wallpaper: DEFAULT_WALLPAPER,
  ambientVolume: DEFAULT_AMBIENT_VOLUME,
};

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

export function isValidWallpaper(value: unknown): value is string {
  return typeof value === 'string' && ALLOWED_WALLPAPERS.has(value);
}

export function validateWallpaper(value: unknown): string {
  return isValidWallpaper(value) ? value : DEFAULT_WALLPAPER;
}

export function readWallpaperPreference(
  storage: StorageLike | null = getDefaultStorage(),
): string {
  if (!storage) return DEFAULT_WALLPAPER;
  try {
    return validateWallpaper(storage.getItem(ROOM_WALLPAPER_KEY));
  } catch {
    return DEFAULT_WALLPAPER;
  }
}

export function writeWallpaperPreference(
  wallpaper: unknown,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ROOM_WALLPAPER_KEY, validateWallpaper(wallpaper));
    return true;
  } catch {
    return false;
  }
}

export function readAmbientVolumePreference(
  storage: StorageLike | null = getDefaultStorage(),
): number {
  if (!storage) return DEFAULT_AMBIENT_VOLUME;
  try {
    return readAmbientVolume(storage.getItem(AMBIENT_VOLUME_KEY));
  } catch {
    return DEFAULT_AMBIENT_VOLUME;
  }
}

export function writeAmbientVolumePreference(
  volume: unknown,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const safe = readAmbientVolume(volume);
    storage.setItem(AMBIENT_VOLUME_KEY, String(safe));
    return true;
  } catch {
    return false;
  }
}

export function readRoomPreferences(
  storage: StorageLike | null = getDefaultStorage(),
): RoomStoredPreferences {
  return {
    wallpaper: readWallpaperPreference(storage),
    ambientVolume: readAmbientVolumePreference(storage),
  };
}

export function resetRoomPreferences(
  storage: StorageLike | null = getDefaultStorage(),
): { ok: boolean; preferences: RoomStoredPreferences } {
  const preferences: RoomStoredPreferences = { ...DEFAULT_ROOM_PREFERENCES };
  const wallpaperSaved = writeWallpaperPreference(preferences.wallpaper, storage);
  const volumeSaved = writeAmbientVolumePreference(preferences.ambientVolume, storage);
  return {
    ok: wallpaperSaved && volumeSaved,
    preferences,
  };
}
