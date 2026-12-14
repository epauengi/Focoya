import { memo, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CloudRain, Pause, Play, Volume2, VolumeX } from 'lucide-react';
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
              <select value={selection ?? ''} onChange={(event) => setSelection((event.target.value || null) as AmbientPreset | null)}>
                <option value="">Theo phòng ({AMBIENT_PRESETS[defaultPreset].label})</option>
                {Object.entries(AMBIENT_PRESETS).map(([key, sound]) => <option key={key} value={key}>{sound.label}</option>)}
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
              <button type="button" onClick={() => {
                if (active) engine.current?.pause();
                else void engine.current?.play(preset);
              }}>
                {active ? <Pause size={15} strokeWidth={2} aria-hidden="true" /> : <Play size={15} strokeWidth={2} aria-hidden="true" />}
                <span>{active ? 'Tạm dừng' : playback === 'error' ? 'Thử lại' : 'Phát'}</span>
              </button>
              <button type="button" aria-pressed={muted} onClick={() => setMuted((value) => !value)}>
                {muted ? <Volume2 size={15} strokeWidth={2} aria-hidden="true" /> : <VolumeX size={15} strokeWidth={2} aria-hidden="true" />}
                <span>{muted ? 'Bật tiếng' : 'Tắt tiếng'}</span>
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
});
