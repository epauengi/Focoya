import { useState } from 'react';
import type { GameBoardProps } from './boardTypes';

export function NumberRaceBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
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
      setWrongIdx(index);
      setTimeout(() => setWrongIdx((prev) => (prev === index ? null : prev)), 280);
      return;
    }
    onAction('TAP', { index });
  }

  return (
    <div className="nr-wrap">
      <div className="nr-lanes">
        <div className="nr-lane">
          <div className="nr-lane-head">
            <span>{gameState.player1?.displayName ?? 'Người chơi 1'}</span>
            <strong>{p1}/{target}</strong>
          </div>
          <div className="nr-track">
            <div className="nr-fill nr-fill--p1" style={{ width: `${(p1 / target) * 100}%` }} />
          </div>
        </div>

        <div className="nr-lane">
          <div className="nr-lane-head">
            <span>{gameState.player2?.displayName ?? 'Người chơi 2'}</span>
            <strong>{p2}/{target}</strong>
          </div>
          <div className="nr-track">
            <div className="nr-fill nr-fill--p2" style={{ width: `${(p2 / target) * 100}%` }} />
          </div>
        </div>
      </div>

      {mySlot && gameState.status === 'PLAYING' && (
        <div className="nr-next-target" role="status">
          Số tiếp theo cần tìm: <strong>{Math.min(target, nextNumber)}</strong>
        </div>
      )}

      <div className="nr-grid" role="grid" aria-label="Bảng Schulte 25 số">
        {board.map((num, idx) => {
          const isDone = Boolean(mySlot && num <= myProgress);
          const isWrong = wrongIdx === idx;
          return (
            <button
              key={`${idx}-${num}`}
              type="button"
              role="gridcell"
              className={`nr-cell${isDone ? ' is-done' : ''}${isWrong ? ' is-wrong' : ''}`}
              disabled={!canAct || !mySlot || isDone}
              onClick={() => handleTap(idx, num)}
            >
              {num}
            </button>
          );
        })}
      </div>
    </div>
  );
}
