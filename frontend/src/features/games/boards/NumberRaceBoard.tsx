import { useState } from 'react';
import { motion } from 'motion/react';
import { Crown } from 'lucide-react';
import { playErrorCue, playKeyClick } from '../engine/gameSound';
import type { GameBoardProps } from './boardTypes';
import { NumberRaceTrack3D } from './NumberRaceTrack3D';

export function NumberRaceBoard({ gameState, mySlot, canAct, soundEnabled, emotesBySlot, onAction }: GameBoardProps) {
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[]) : [];
  const p1 = typeof state.progressP1 === 'number' ? state.progressP1 : 0;
  const p2 = typeof state.progressP2 === 'number' ? state.progressP2 : 0;
  const target = typeof state.target === 'number' ? state.target : 25;

  const myProgress = mySlot === 'P2' ? p2 : mySlot === 'P1' ? p1 : 0;
  const nextNumber = myProgress + 1;

  function handleTap(index: number, value: number) {
    if (!canAct || !mySlot) return;
    if (value !== nextNumber) {
      playErrorCue(soundEnabled);
      setWrongIdx(index);
      setTimeout(() => setWrongIdx((prev) => (prev === index ? null : prev)), 320);
      return;
    }
    playKeyClick(soundEnabled);
    onAction('TAP', { index });
  }

  return (
    <div className="nr-wrap">
      <NumberRaceTrack3D
        gameState={gameState}
        progressP1={p1}
        progressP2={p2}
        target={target}
        emotesBySlot={emotesBySlot}
      />
      <div className="nr-lanes">
        <div className={`nr-lane${p1 > p2 ? ' is-leading' : ''}`}>
          <div className="nr-lane-head">
            <span>
              {p1 > p2 && <Crown size={12} aria-hidden="true" />}
              {gameState.player1?.displayName ?? 'Người chơi 1'}
            </span>
            <strong>{p1}/{target}</strong>
          </div>
          <div className="nr-track">
            <div className="nr-fill nr-fill--p1" style={{ width: `${(p1 / target) * 100}%` }} />
          </div>
        </div>

        <div className={`nr-lane${p2 > p1 ? ' is-leading' : ''}`}>
          <div className="nr-lane-head">
            <span>
              {p2 > p1 && <Crown size={12} aria-hidden="true" />}
              {gameState.player2?.displayName ?? 'Người chơi 2'}
            </span>
            <strong>{p2}/{target}</strong>
          </div>
          <div className="nr-track">
            <div className="nr-fill nr-fill--p2" style={{ width: `${(p2 / target) * 100}%` }} />
          </div>
        </div>
      </div>

      {mySlot && gameState.status === 'PLAYING' && (
        <div className="nr-next-target" role="status">
          <span>Số tiếp theo cần tìm</span>
          <motion.strong
            key={Math.min(target, nextNumber)}
            initial={{ scale: 1.35, opacity: 0.5 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 480, damping: 24 }}
          >
            {Math.min(target, nextNumber)}
          </motion.strong>
        </div>
      )}

      <div className="nr-grid" role="grid" aria-label="Bảng Schulte 25 số">
        {board.map((num, idx) => {
          const isDone = Boolean(mySlot && num <= myProgress);
          const isWrong = wrongIdx === idx;
          return (
            <motion.button
              key={`${idx}-${num}`}
              type="button"
              role="gridcell"
              animate={isWrong ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
              transition={{ duration: 0.28 }}
              whileTap={!isDone && canAct && mySlot ? { y: 2, scale: 0.94 } : undefined}
              className={`nr-cell${isDone ? ' is-done' : ''}${isWrong ? ' is-wrong' : ''}`}
              disabled={!canAct || !mySlot || isDone}
              onClick={() => handleTap(idx, num)}
            >
              <span>{num}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
