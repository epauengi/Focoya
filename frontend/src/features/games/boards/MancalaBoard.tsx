import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

const DEFAULT_PITS = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
const STONE_PALETTE = ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#a78bfa', '#f97316'];

function predictLanding(pits: number[], pit: number, isP2: boolean): { landed: number; extraTurn: boolean } | null {
  let stones = pits[pit] ?? 0;
  if (stones <= 0) return null;
  const ownStore = isP2 ? 13 : 6;
  const oppStore = isP2 ? 6 : 13;
  let idx = pit;
  while (stones > 0) {
    idx = (idx + 1) % 14;
    if (idx === oppStore) continue;
    stones--;
  }
  return { landed: idx, extraTurn: idx === ownStore };
}

function PebbleCluster({ count, seed }: { count: number; seed: number }) {
  const shown = Math.min(count, 14);
  if (shown === 0) return null;

  return (
    <div className="mc-pebbles" aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => {
        const angle = (i * 137.5 + seed * 31) * (Math.PI / 180);
        const radius = i === 0 ? 0 : Math.min(34, 12 + Math.sqrt(i) * 8);
        const left = 50 + Math.cos(angle) * radius;
        const top = 50 + Math.sin(angle) * radius;
        const color = STONE_PALETTE[(i + seed) % STONE_PALETTE.length];
        return (
          <span
            key={i}
            className="mc-pebble"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              background: `radial-gradient(circle at 32% 30%, #ffffff 0%, ${color} 42%, #0f172a 125%)`,
            }}
          />
        );
      })}
    </div>
  );
}

export function MancalaBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const [hoverPit, setHoverPit] = useState<number | null>(null);
  const state = gameState.state;
  const pits = Array.isArray(state.pits) && state.pits.length === 14
    ? (state.pits as number[])
    : DEFAULT_PITS;
  const lastPit = typeof state.lastPit === 'number' ? state.lastPit : null;
  const lastLanded = typeof state.lastLanded === 'number' ? state.lastLanded : null;
  const extraTurn = Boolean(state.extraTurn);
  const capturedCount = typeof state.capturedCount === 'number' ? state.capturedCount : 0;

  const isP2View = mySlot === 'P2';
  const topIndices = isP2View ? [5, 4, 3, 2, 1, 0] : [12, 11, 10, 9, 8, 7];
  const bottomIndices = isP2View ? [7, 8, 9, 10, 11, 12] : [0, 1, 2, 3, 4, 5];
  const leftStoreIdx = isP2View ? 6 : 13;
  const rightStoreIdx = isP2View ? 13 : 6;

  const preview = useMemo(
    () => (canAct && hoverPit !== null ? predictLanding(pits, hoverPit, isP2View) : null),
    [canAct, hoverPit, pits, isP2View],
  );

  function renderPit(pitIdx: number, interactive: boolean) {
    const count = pits[pitIdx] ?? 0;
    const playable = interactive && canAct && count > 0;
    const isLast = lastPit === pitIdx || lastLanded === pitIdx;
    const isPreviewTarget = preview?.landed === pitIdx;

    return (
      <motion.button
        key={pitIdx}
        type="button"
        whileTap={playable ? { scale: 0.94 } : undefined}
        className={`mc-pit${playable ? ' is-playable' : ''}${isLast ? ' is-last' : ''}${isPreviewTarget ? ' is-target' : ''}`}
        disabled={!playable}
        aria-label={`Ô ${pitIdx + 1}, đang có ${count} hạt`}
        onMouseEnter={() => playable && setHoverPit(pitIdx)}
        onMouseLeave={() => setHoverPit((prev) => (prev === pitIdx ? null : prev))}
        onFocus={() => playable && setHoverPit(pitIdx)}
        onBlur={() => setHoverPit((prev) => (prev === pitIdx ? null : prev))}
        onClick={() => {
          if (playable) onAction('SOW', { pit: pitIdx });
        }}
      >
        <PebbleCluster count={count} seed={pitIdx + 1} />
        <span className="mc-count">{count}</span>
      </motion.button>
    );
  }

  return (
    <div className="mc-wrap">
      {(extraTurn || capturedCount > 0 || preview?.extraTurn) && (
        <div className="mc-callout" role="status">
          <Sparkles size={15} aria-hidden="true" />
          <span>
            {preview?.extraTurn
              ? 'Nước đi dự kiến rơi vào kho: được thêm 1 lượt!'
              : capturedCount > 0
                ? `Ăn trọn ${capturedCount} hạt vào kho!`
                : 'Rơi trúng kho: được thêm 1 lượt!'}
          </span>
        </div>
      )}

      <div className="mc-board" role="group" aria-label="Bàn cờ Ô Ăn Quan">
        <div
          className={`mc-store mc-store--opp${lastLanded === leftStoreIdx ? ' is-last' : ''}`}
          aria-label={`Kho đối thủ: ${pits[leftStoreIdx]} hạt`}
        >
          <span className="mc-store-label">{isP2View ? 'Kho P1' : 'Kho P2'}</span>
          <PebbleCluster count={pits[leftStoreIdx]} seed={leftStoreIdx + 3} />
          <strong className="mc-store-count">{pits[leftStoreIdx]}</strong>
        </div>

        <div className="mc-pits-area">
          <div className="mc-row mc-row--opp">
            {topIndices.map((idx) => renderPit(idx, false))}
          </div>
          <div className="mc-row mc-row--self">
            {bottomIndices.map((idx) => renderPit(idx, Boolean(mySlot)))}
          </div>
        </div>

        <div
          className={`mc-store mc-store--self${lastLanded === rightStoreIdx ? ' is-last' : ''}${preview?.landed === rightStoreIdx ? ' is-target' : ''}`}
          aria-label={`Kho của bạn: ${pits[rightStoreIdx]} hạt`}
        >
          <span className="mc-store-label">{mySlot ? 'Kho bạn' : 'Kho P1'}</span>
          <PebbleCluster count={pits[rightStoreIdx]} seed={rightStoreIdx + 3} />
          <strong className="mc-store-count">{pits[rightStoreIdx]}</strong>
        </div>
      </div>
    </div>
  );
}
