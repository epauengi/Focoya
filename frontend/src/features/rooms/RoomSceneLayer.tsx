import { memo, useState } from 'react';
import { RainOverlay } from '../../components/ambient/RainOverlay';
import { LeavesOverlay } from '../../components/ambient/LeavesOverlay';
import type { resolveRoomScene } from './roomScene';

const LIBRARY_MOTES = [
  { id: 0, left: '16%', top: '28%', delay: '0s', duration: '9s' },
  { id: 1, left: '29%', top: '42%', delay: '1.8s', duration: '11s' },
  { id: 2, left: '44%', top: '22%', delay: '3.4s', duration: '10s' },
  { id: 3, left: '62%', top: '36%', delay: '0.9s', duration: '12s' },
  { id: 4, left: '75%', top: '24%', delay: '2.6s', duration: '9.5s' },
  { id: 5, left: '84%', top: '48%', delay: '4.1s', duration: '11.5s' },
];

export const RoomScene = memo(function RoomScene({ image, fallback, effect }: ReturnType<typeof resolveRoomScene>) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = [image, fallback, '/room-assets/bg.png'].find((url) => !failed.includes(url));

  return (
    <div className="focus-scene" aria-hidden="true">
      {source && <img src={source} alt="" draggable={false} onError={() => setFailed((old) => [...old, source])} />}
      <div className="focus-scene__effect" data-effect={effect}>
        {effect === 'rain' && <RainOverlay count={16} />}
        {effect === 'forest' && <LeavesOverlay count={8} />}
        {effect === 'library' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {LIBRARY_MOTES.map((mote) => (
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
      </div>
    </div>
  );
});
