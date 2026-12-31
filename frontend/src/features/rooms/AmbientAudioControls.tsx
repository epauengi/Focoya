import { memo, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CloudRain, FolderPlus, Pause, Play, Trash2, Volume2, VolumeX } from 'lucide-react';
import { mediaStore, SOUND_TYPES, validateSounds } from './personalMedia';
import { getSession } from '../../auth/session';
import { AMBIENT_PRESETS, createAmbientAudio, readAmbientVolume, type AmbientPreset, type Playback } from './ambientAudio';
import { readAmbientVolumePreference, writeAmbientVolumePreference } from './roomPreferences';
import { useRoomPreferences, type RoomPreferences } from './RoomsLayout';
import './ambient-audio.css';

const playbackLabels: Record<Playback, string> = {
  paused: '',
  starting: 'Đang bật…',
  playing: '',
  error: 'Không thể phát âm thanh. Hãy thử lại.',
};

export const AmbientAudioControls = memo(function AmbientAudioControls({ defaultPreset }: { defaultPreset: AmbientPreset }) {
  const preferences = useRoomPreferences() as RoomPreferences | null;
  const [isOpen, setIsOpen] = useState(false);
  const [selection, setSelection] = useState<AmbientPreset | null>(null);
  const [playback, setPlayback] = useState<Playback>('paused');
  const [localVolume, setLocalVolume] = useState(() => readAmbientVolumePreference());
  const [muted, setMuted] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const engine = useRef<ReturnType<typeof createAmbientAudio> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const preset = selection ?? defaultPreset;
  const owner = getSession().user?.id;
  const [sounds, setSounds] = useState<File[]>([]);
  const [track, setTrack] = useState<File | null>(null);
  const [packNotice, setPackNotice] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const version = useRef(0);
  const volume = preferences ? preferences.ambientVolume : localVolume;
  const active = playback === 'playing' || playback === 'starting';
  const isAudible = playback === 'playing' && !muted && volume > 0;
  const statusText = playbackLabels[playback];

  useEffect(() => {
    const audio = createAmbientAudio(setPlayback);
    engine.current = audio;
    return () => {
      engine.current = null;
      audio.dispose();
    };
  }, []);
  useEffect(() => { engine.current?.setPreset(preset); }, [preset]);
  useEffect(() => { engine.current?.setVolume(volume, muted); }, [volume, muted]);

  useEffect(() => {
    const request = ++version.current;
    let current = true;
    if (owner) void mediaStore(owner, 'sounds').then(files => {
      if (current && request === version.current && files?.every(file => file instanceof File)) setSounds(files);
    }).catch(() => { /* Import still works for this session. */ });
    return () => { current = false; };
  }, [owner]);

  useEffect(() => {
    const audio = player.current;
    if (!audio || !track) return;
    const url = URL.createObjectURL(track);
    audio.src = url;
    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    };
  }, [track]);
  useEffect(() => {
    if (player.current) {
      player.current.volume = (volume / 100) ** 2;
      player.current.muted = muted || volume === 0;
    }
  }, [volume, muted, track]);

  const selectTrack = (next: File | null) => {
    player.current?.pause();
    engine.current?.pause();
    setPlayback('paused');
    setTrack(next);
  };

  async function replacePack(files: File[]) {
    try {
      if (files.length) validateSounds(files);
    } catch (error) {
      setPackNotice((error as Error).message);
      return;
    }
    const request = ++version.current;
    selectTrack(files[0] ?? null);
    setSounds(files);
    setPackNotice(files.length ? 'Chọn một tệp rồi nhấn Phát.' : 'Đã xóa bộ âm thanh trên máy.');
    try {
      if (owner) await mediaStore(owner, 'sounds', files.length ? files : null);
    } catch {
      if (request === version.current) setPackNotice('Không thể lưu thay đổi trên máy. Chỉ áp dụng trong phiên này.');
    }
  }

  function togglePlayback() {
    if (!track) {
      if (active) engine.current?.pause();
      else void engine.current?.play(preset);
      return;
    }
    const audio = player.current;
    if (!audio) return;
    if (active) {
      audio.pause();
      setPlayback('paused');
      return;
    }
    setPlayback('starting');
    void audio.play().catch(error => {
      if (player.current === audio && error.name !== 'AbortError') setPlayback('error');
    });
  }

  useEffect(() => {
    if (!isOpen) return;
    function handleOutside(event: MouseEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="focus-audio">
      {track && <audio ref={player} key={sounds.indexOf(track)} loop preload="none"
        onPlaying={() => setPlayback('playing')}
        onPause={() => setPlayback('paused')}
        onError={() => setPlayback('error')} />}
      <button
        ref={toggleRef}
        type="button"
        className="focus-tool focus-audio__toggle"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label="Âm thanh nền"
        title="Âm thanh nền"
        data-playing={isAudible}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <CloudRain size={20} strokeWidth={1.85} aria-hidden="true" />
        {isAudible && <span className="focus-audio__live-dot" aria-hidden="true" />}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.section
            key="audio-panel"
            id={panelId}
            className="focus-audio__panel"
            aria-label="Âm thanh nền"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <h2>Âm thanh nền</h2>
            {(statusText || storageWarning) && (
              <p role="status">
                {statusText}
                {statusText && storageWarning ? ' · ' : ''}
                {storageWarning ? 'Không lưu được âm lượng trên trình duyệt này' : ''}
              </p>
            )}
            <label>
              Âm thanh
              <select value={track ? 'file-' + sounds.indexOf(track) : selection ?? ''} onChange={event => {
                const value = event.target.value;
                if (value.startsWith('file-')) selectTrack(sounds[Number(value.slice(5))]);
                else {
                  if (track) selectTrack(null);
                  setSelection((value || null) as AmbientPreset | null);
                }
              }}>
                <option value="">Theo phòng ({AMBIENT_PRESETS[defaultPreset].label})</option>
                {Object.entries(AMBIENT_PRESETS).map(([key, sound]) => <option key={key} value={key}>{sound.label}</option>)}
                {sounds.length > 0 && <optgroup label="Bộ âm thanh cá nhân">
                  {sounds.map((file, index) => <option key={index} value={'file-' + index}>{file.name}</option>)}
                </optgroup>}
              </select>
            </label>
            <label className="focus-audio__volume">
              <span>
                <span className="focus-audio__volume-label">
                  {muted || volume === 0 ? <VolumeX size={14} strokeWidth={1.9} aria-hidden="true" /> : <Volume2 size={14} strokeWidth={1.9} aria-hidden="true" />}
                  <span>Âm lượng</span>
                </span>
                <span aria-hidden="true">{volume}%</span>
              </span>
              <input type="range" min="0" max="100" value={volume} aria-valuetext={`${volume}%`} onChange={(event) => {
                const value = readAmbientVolume(event.target.valueAsNumber);
                if (preferences) {
                  if (!preferences.setAmbientVolume(value)) {
                    preferences.notify('Đã đổi âm lượng cho phiên này.');
                  }
                } else {
                  setLocalVolume(value);
                  setStorageWarning(!writeAmbientVolumePreference(value));
                }
              }} />
            </label>
            <div className="focus-audio__actions">
              <button type="button" onClick={togglePlayback}>
                {active ? <Pause size={15} strokeWidth={2} aria-hidden="true" /> : <Play size={15} strokeWidth={2} aria-hidden="true" />}
                <span>{active ? 'Tạm dừng' : playback === 'error' ? 'Thử lại' : 'Phát'}</span>
              </button>
              <button type="button" aria-pressed={muted} onClick={() => setMuted((value) => !value)}>
                {muted ? <Volume2 size={15} strokeWidth={2} aria-hidden="true" /> : <VolumeX size={15} strokeWidth={2} aria-hidden="true" />}
                <span>{muted ? 'Bật tiếng' : 'Tắt tiếng'}</span>
              </button>
            </div>
            <div className="focus-audio__pack">
              <input ref={picker} type="file" multiple hidden aria-label="Tệp âm thanh cá nhân" accept={SOUND_TYPES.join(',')}
                onChange={event => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = '';
                  if (files.length) void replacePack(files);
                }} />
              <button type="button" onClick={() => picker.current?.click()}>
                <FolderPlus size={16} /> {sounds.length ? 'Đổi bộ âm thanh' : 'Thêm âm thanh từ máy'}
              </button>
              {sounds.length > 0 && <button type="button" aria-label="Xóa bộ âm thanh" onClick={() => void replacePack([])}>
                <Trash2 size={16} />
              </button>}
            </div>
            <p>MP3, WAV, M4A, OGG · Tối đa 5 tệp, tổng 30 MB. {owner ? 'Chỉ lưu trên máy.' : 'Chỉ dùng trong phiên này.'}</p>
            {packNotice && <p role="status">{packNotice}</p>}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
});
