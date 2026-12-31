import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RainOverlay } from '../../components/ambient/RainOverlay';
import { LeavesOverlay } from '../../components/ambient/LeavesOverlay';
import type { resolveRoomScene } from './roomScene';

const DUST_MOTES = [
  { id: 0, left: '14%', top: '34%', delay: '0s', duration: '9.5s' },
  { id: 1, left: '26%', top: '52%', delay: '1.8s', duration: '11.5s' },
  { id: 2, left: '38%', top: '26%', delay: '3.4s', duration: '10.2s' },
  { id: 3, left: '64%', top: '40%', delay: '0.9s', duration: '12s' },
  { id: 4, left: '78%', top: '28%', delay: '2.6s', duration: '9.8s' },
  { id: 5, left: '85%', top: '56%', delay: '4.1s', duration: '11s' },
];

const SAKURA_PETALS = [
  { id: 0, left: '10%', delay: '0s', duration: '11s', size: 9 },
  { id: 1, left: '22%', delay: '2.4s', duration: '13.5s', size: 7 },
  { id: 2, left: '35%', delay: '5.1s', duration: '12s', size: 8 },
  { id: 3, left: '68%', delay: '1.2s', duration: '10.5s', size: 9 },
  { id: 4, left: '80%', delay: '3.8s', duration: '14s', size: 7 },
  { id: 5, left: '91%', delay: '6.3s', duration: '12.5s', size: 8 },
];

const SPACE_STARS = [
  { id: 0, left: '18%', top: '16%', delay: '0s', duration: '4.8s' },
  { id: 1, left: '31%', top: '24%', delay: '1.5s', duration: '5.6s' },
  { id: 2, left: '47%', top: '14%', delay: '2.9s', duration: '6.2s' },
  { id: 3, left: '62%', top: '21%', delay: '0.7s', duration: '5.1s' },
  { id: 4, left: '76%', top: '18%', delay: '2.1s', duration: '4.6s' },
  { id: 5, left: '84%', top: '34%', delay: '3.4s', duration: '5.8s' },
  { id: 6, left: '22%', top: '42%', delay: '4.1s', duration: '6.4s' },
  { id: 7, left: '72%', top: '46%', delay: '1.1s', duration: '5.4s' },
];

type RoomSceneProps = ReturnType<typeof resolveRoomScene> & {
  compact?: boolean;
  custom?: File;
};

function watchScene(change: () => void) {
  const narrow = matchMedia('(max-width: 640px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  narrow.addEventListener('change', change);
  reduced.addEventListener('change', change);
  document.addEventListener('visibilitychange', change);
  return () => {
    narrow.removeEventListener('change', change);
    reduced.removeEventListener('change', change);
    document.removeEventListener('visibilitychange', change);
  };
}

function sceneMotion() {
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return 'off';
  return matchMedia('(max-width: 640px)').matches ? 'light' : 'full';
}

function PersonalBackdrop({ file, still, onError }: { file: File; still: boolean; onError: () => void }) {
  const [source, setSource] = useState('');
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    const media = player.current;
    if (!media) return;
    if (still) media.pause();
    else void media.play().catch(() => { /* The first frame is the fallback for blocked autoplay. */ });
  }, [source, still]);
  if (!source) return null;
  return file.type === 'video/webm'
    ? <video ref={player} src={source} playsInline muted loop preload="auto" onError={onError} />
    : <img src={source} alt="" draggable={false} decoding="async" onError={onError} />;
}

export const RoomScene = memo(function RoomScene({ image, fallback, effect, custom, compact: preview = false }: RoomSceneProps) {
  const motion = useSyncExternalStore(watchScene, sceneMotion, () => 'off');
  const compact = preview || motion !== 'full';
  const [failed, setFailed] = useState<string[]>([]);
  const [failedFile, setFailedFile] = useState<File>();
  if (custom && custom !== failedFile) {
    return (
      <div className="focus-scene focus-scene--compact" aria-hidden="true">
        <PersonalBackdrop key={custom.name + custom.lastModified} file={custom} still={motion === 'off'} onError={() => setFailedFile(custom)} />
      </div>
    );
  }
  const source = [image, fallback, '/room-assets/bg.png'].find((url) => !failed.includes(url));

  return (
    <div className={`focus-scene${compact ? ' focus-scene--compact' : ''}`} aria-hidden="true">
      {source && (
        <img
          src={source}
          alt=""
          draggable={false}
          decoding="async"
          fetchPriority="high"
          onError={() => setFailed((old) => [...old, source])}
        />
      )}
      {motion !== 'off' && effect && source && source !== '/room-assets/bg.png' && (
        <SceneEffects effect={effect} compact={compact} />
      )}
    </div>
  );
});

function SceneEffects({ effect, compact }: Pick<RoomSceneProps, 'effect' | 'compact'>) {
  return (
      <div className="focus-scene__effect" data-effect={effect}>
        {effect === 'rain' && <RainOverlay count={compact ? 10 : 18} />}
        {effect === 'forest' && <LeavesOverlay count={compact ? 5 : 8} />}
        {effect === 'sakura' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {SAKURA_PETALS.slice(0, compact ? 4 : SAKURA_PETALS.length).map((petal) => (
              <span
                key={petal.id}
                className="ambient-petal"
                style={{
                  left: petal.left,
                  width: `${petal.size}px`,
                  height: `${Math.round(petal.size * 0.68)}px`,
                  animationDelay: petal.delay,
                  animationDuration: petal.duration,
                }}
              />
            ))}
          </div>
        )}
        {(effect === 'library' || effect === 'study') && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {DUST_MOTES.slice(0, compact ? 4 : DUST_MOTES.length).map((mote) => (
              <span
                key={mote.id}
                className="ambient-mote"
                style={{
                  left: mote.left,
                  top: mote.top,
                  animationDelay: mote.delay,
                  animationDuration: mote.duration,
                }}
              />
            ))}
          </div>
        )}
        {effect === 'space' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {SPACE_STARS.slice(0, compact ? 5 : SPACE_STARS.length).map((star) => (
              <span
                key={star.id}
                className="ambient-star"
                style={{
                  left: star.left,
                  top: star.top,
                  animationDelay: star.delay,
                  animationDuration: star.duration,
                }}
              />
            ))}
          </div>
        )}
      </div>
  );
}
