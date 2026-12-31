export const SCENE_LIMIT = 15_000_000;
export const SCENE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/webm'];
export const SOUND_TYPES = ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a'];

export function validateSounds(files: File[]) {
  if (!files.length || files.length > 5) throw new Error('Chọn từ 1 đến 5 tệp âm thanh.');
  if (files.some(file => !SOUND_TYPES.includes(file.type) || !file.size)) {
    throw new Error('Chỉ nhận tệp MP3, OGG, WAV hoặc M4A có dữ liệu.');
  }
  if (files.reduce((total, file) => total + file.size, 0) > 30_000_000) {
    throw new Error('Tổng dung lượng một bộ âm thanh tối đa 30 MB.');
  }
}

export async function checkSceneHeader(file: Blob) {
  if (!file.size || file.size >= SCENE_LIMIT) throw new Error('Hình nền phải có dữ liệu và nhỏ hơn 15 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...prefix: number[]) => prefix.every((value, index) => bytes[index] === value);
  const valid = file.type === 'image/jpeg' ? starts(0xff, 0xd8, 0xff)
    : file.type === 'image/png' ? starts(137, 80, 78, 71, 13, 10, 26, 10)
    : file.type === 'image/webp' ? starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === 'WEBP'
    : file.type === 'video/webm' && starts(0x1a, 0x45, 0xdf, 0xa3);
  if (!valid) throw new Error('Chọn ảnh JPG, PNG, WebP hoặc video WebM hợp lệ.');
}

// Decode locally before replacing the previous selection. Never autoplay a file to validate it.
export async function checkScene(file: File) {
  await checkSceneHeader(file);
  const url = URL.createObjectURL(file);
  const video = file.type === 'video/webm' ? document.createElement('video') : null;
  try {
    if (video) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(reject, 10000);
        video.onloadeddata = () => { clearTimeout(timeout); resolve(); };
        video.onerror = () => { clearTimeout(timeout); reject(); };
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        video.src = url;
      });
      if (!video.videoWidth || !video.videoHeight) throw new Error();
    } else {
      const image = new Image();
      image.src = url;
      await image.decode();
    }
  } catch {
    throw new Error('Trình duyệt không mở được hình nền này. Hãy chọn tệp khác.');
  } finally {
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
    URL.revokeObjectURL(url);
  }
}

export type PersonalScene = { file: File; enabled: boolean; cloudUrl?: string };
type PersonalMedia = { scene: PersonalScene; sounds: File[] };

// One scene and one sound pack per signed-in account. Blobs stay out of localStorage.
export async function mediaStore<K extends keyof PersonalMedia>(
  owner: string, kind: K, value?: PersonalMedia[K] | null,
): Promise<PersonalMedia[K] | null> {
  if (!owner) throw new Error('Chưa đăng nhập.');
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('focoya-personal-media', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('media');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<PersonalMedia[K] | null>((resolve, reject) => {
      const transaction = db.transaction('media', value === undefined ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('media');
      const key = [owner, kind];
      const read = value === undefined ? store.get(key) : undefined;
      if (value === null) store.delete(key);
      else if (value !== undefined) store.put(value, key);
      transaction.oncomplete = () => resolve(read ? read.result ?? null : value);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function uploadScene(file: File, cloud: string, preset: string, signal: AbortSignal) {
  if (!/^[\w-]+$/.test(cloud) || !preset) throw new Error('Thiếu cấu hình Cloudinary.');
  await checkSceneHeader(file);
  const type = file.type === 'video/webm' ? 'video' : 'image';
  const body = new FormData();
  body.append('file', file, 'scene.' + file.type.split('/')[1]);
  body.append('upload_preset', preset);
  const result = await fetch('https://api.cloudinary.com/v1_1/' + cloud + '/' + type + '/upload', {
    method: 'POST', body, credentials: 'omit', redirect: 'error', signal,
  });
  if (!result.ok) throw new Error('Cloudinary không nhận tệp.');
  const data = await result.json();
  if (!isCloudScene(data.secure_url, cloud, type)) throw new Error('Đường dẫn trả về không hợp lệ.');
  return data.secure_url;
}

export function isCloudScene(value: unknown, cloud: string, type: string): value is string {
  if (typeof value !== 'string' || !cloud) return false;
  try {
    const url = new URL(value);
    return url.origin === 'https://res.cloudinary.com' && !url.username && !url.password
      && url.pathname.startsWith('/' + cloud + '/' + type + '/upload/');
  } catch {
    return false;
  }
}
