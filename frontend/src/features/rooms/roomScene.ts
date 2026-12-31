import type { AmbientPreset } from './ambientAudio';
import type { Room } from './rooms';

export type SceneEffect = 'rain' | 'library' | 'forest' | 'ocean' | 'study' | 'sakura' | 'space';

type SceneMeta = {
  image: string;
  effect: SceneEffect;
  preset: AmbientPreset;
};

const SCENE_CATALOG: readonly SceneMeta[] = [
  { image: '/room-assets/rainy.jpg', effect: 'rain', preset: 'rain' },
  { image: '/room-assets/study-corner.jpg', effect: 'study', preset: 'library' },
  { image: '/room-assets/sakura-garden.jpg', effect: 'sakura', preset: 'forest' },
  { image: '/room-assets/space-station.jpg', effect: 'space', preset: 'library' },
  { image: '/room-assets/midnight.png', effect: 'library', preset: 'library' },
  { image: '/room-assets/autumn.png', effect: 'forest', preset: 'forest' },
  { image: '/room-assets/sunset.jpg', effect: 'ocean', preset: 'ocean' },
];

const defaultImage = '/room-assets/bg.png';

const sceneByImage = new Map<string, SceneMeta>(
  SCENE_CATALOG.map((entry) => [entry.image, entry]),
);

export function roomThumbnail(image: string) {
  if (!sceneByImage.has(image)) return image;
  return image.replace('/room-assets/', '/room-assets/thumbs/').replace(/\.\w+$/, '.webp');
}

const fallbackByTheme = new Map<string, SceneMeta>([
  ['café', SCENE_CATALOG[0]],
  ['cafe', SCENE_CATALOG[0]],
  ['study', SCENE_CATALOG[0]],
  ['rainy café', SCENE_CATALOG[0]],
  ['gaming', SCENE_CATALOG[4]],
  ['midnight library', SCENE_CATALOG[4]],
  ['nature', SCENE_CATALOG[5]],
  ['autumn forest', SCENE_CATALOG[5]],
  ['chill', SCENE_CATALOG[6]],
  ['sunset beach', SCENE_CATALOG[6]],
  ['study corner', SCENE_CATALOG[1]],
  ['sakura garden', SCENE_CATALOG[2]],
  ['space station', SCENE_CATALOG[3]],
]);

export function resolveRoomScene(room: Pick<Room, 'image' | 'theme' | 'usesFallbackImage'>, wallpaper: string) {
  const override = sceneByImage.has(wallpaper) || wallpaper === defaultImage ? wallpaper : '';
  const image = override || (!room.usesFallbackImage && /^\/room-assets\/[a-z0-9_-]+\.(?:png|jpe?g|webp)$/i.test(room.image) ? room.image : '');
  const meta = sceneByImage.get(image.toLowerCase()) ?? fallbackByTheme.get(room.theme.trim().toLowerCase());
  return {
    image: image || (meta ? meta.image : defaultImage),
    fallback: meta ? meta.image : defaultImage,
    effect: image === defaultImage ? undefined : meta?.effect,
    preset: meta?.preset ?? 'rain',
  };
}
