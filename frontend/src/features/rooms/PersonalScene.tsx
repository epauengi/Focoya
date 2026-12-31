import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { checkScene, isCloudScene, mediaStore, SCENE_TYPES, uploadScene, type PersonalScene } from './personalMedia';

const cloud = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim();
const preset = import.meta.env.VITE_CLOUDINARY_SCENE_PRESET?.trim();

export function usePersonalScene(owner: string | undefined) {
  const [record, setRecord] = useState<{ owner: string; scene: PersonalScene | null }>();
  const scene = owner && record?.owner === owner ? record.scene : null;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    let current = true;
    setRecord(undefined);
    setError('');
    setBusy(false);
    if (owner) {
      void mediaStore(owner, 'scene').then(saved => {
        if (current && saved?.file instanceof File) setRecord(previous =>
          previous?.owner === owner ? previous : { owner, scene: saved });
      }).catch(() => { /* The current session can still use local files. */ });
    }
    return () => { current = false; pending.current?.abort(); };
  }, [owner]);

  const change = useCallback(async (make: (signal: AbortSignal) => Promise<PersonalScene | null>) => {
    if (!owner) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    try {
      const next = await make(signal);
      if (signal.aborted) return;
      setRecord({ owner, scene: next });
      try {
        await mediaStore(owner, 'scene', next);
      } catch {
        if (!signal.aborted) setError('Không ghi được trên thiết bị. Thay đổi chỉ có hiệu lực trong phiên này.');
      }
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof TypeError
        ? 'Không thể tải tệp. Hãy kiểm tra kết nối rồi thử lại.'
        : reason instanceof Error ? reason.message : 'Không thể thay đổi hình nền.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }, [owner]);

  const disable = useCallback(() => {
    if (scene?.enabled || busy) void change(async () => scene ? { ...scene, enabled: false } : null);
  }, [busy, change, scene]);

  return { scene, error, busy, change, disable };
}

export type SceneLibrary = ReturnType<typeof usePersonalScene>;

export function PersonalScenePicker({ library }: { library: SceneLibrary }) {
  const { scene, busy, error, change } = library;
  const input = useRef<HTMLInputElement>(null);
  const type = scene?.file.type === 'video/webm' ? 'video' : 'image';
  const uploaded = scene && isCloudScene(scene.cloudUrl, cloud, type) ? scene.cloudUrl : null;
  return (
    <section className="personal-scene" aria-label="Hình nền cá nhân" aria-busy={busy}>
      <div>
        <h5>Hình nền cá nhân</h5>
        <p>JPG, PNG, WebP hoặc WebM dưới 15 MB. Video lặp không tiếng. Tệp lưu trên thiết bị này.</p>
      </div>
      <input hidden type="file" ref={input} aria-label="Tệp hình nền" accept={SCENE_TYPES.join(',')}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void change(async () => { await checkScene(file); return { file, enabled: true }; });
        }} />
      <div className="personal-scene__actions">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus size={16} /> {scene ? 'Đổi tệp' : 'Chọn từ máy'}
        </button>
        {scene && <>
          <button type="button" disabled={busy} aria-pressed={scene.enabled}
            onClick={() => void change(async () => ({ ...scene, enabled: !scene.enabled }))}>
            {scene.enabled ? 'Dùng nền có sẵn' : 'Dùng nền cá nhân'}
          </button>
          <button type="button" disabled={busy} aria-label="Xóa hình nền trên máy"
            onClick={() => void change(async () => null)}><Trash2 size={16} /></button>
        </>}
      </div>
      {scene && <p>{scene.enabled ? 'Đang dùng' : 'Đã lưu'} · {scene.file.name}</p>}
      {scene && cloud && preset && (
        uploaded ? <p><a href={uploaded} target="_blank" rel="noreferrer">Mở bản sao Cloudinary</a> · Xóa trên máy vẫn giữ bản sao này.</p> :
          <details>
            <summary>Lưu thêm trên Cloudinary</summary>
            <p>Ai có đường dẫn cũng có thể xem bản sao. Chỉ tải lên nội dung bạn có quyền chia sẻ.</p>
            <button type="button" disabled={busy} onClick={() => void change(async signal => {
              const cloudUrl = await uploadScene(scene.file, cloud, preset, signal);
              return { ...scene, cloudUrl };
            })}><UploadCloud size={16} /> Tải bản sao lên Cloudinary</button>
          </details>
      )}
      {busy && <p role="status">Đang xử lý tệp…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
