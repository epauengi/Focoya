import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { GameBoardProps } from './boardTypes';

const ROWS = 6;
const COLS = 7;
const EMPTY_GRID = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));

export function ConnectFourBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[][]) : EMPTY_GRID;
  const lastMove = state.lastMove as { row?: number; col?: number } | null;
  const winningLine = useMemo(
    () => (Array.isArray(state.winningLine) ? (state.winningLine as { row: number; col: number }[]) : []),
    [state.winningLine],
  );

  const winSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of winningLine) s.add(`${c.row},${c.col}`);
    return s;
  }, [winningLine]);

  function isColOpen(col: number): boolean {
    return board[0]?.[col] === 0;
  }

  return (
    <div className="c4-frame">
      <div className="c4-preview-row" aria-hidden="true">
        {Array.from({ length: COLS }, (_, col) => {
          const active = canAct && hoverCol === col && isColOpen(col);
          return (
            <div key={col} className="c4-preview-slot">
              {active && (
                <span className={`c4-disc c4-disc--${mySlot === 'P2' ? 'p2' : 'p1'} c4-disc--ghost`} />
              )}
            </div>
          );
        })}
      </div>

      <div className="c4-board" role="grid" aria-label="Bàn cờ Nối 4 gồm 7 cột 6 hàng">
        {board.map((rowValues, r) =>
          rowValues.map((cell, c) => {
            const isWin = winSet.has(`${r},${c}`);
            const isLast = lastMove?.row === r && lastMove?.col === c;
            const playable = canAct && isColOpen(c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                role="gridcell"
                className={`c4-cell${playable ? ' is-playable' : ''}${isWin ? ' is-win' : ''}`}
                aria-label={`Cột ${c + 1}, hàng ${r + 1}${cell === 1 ? ', quân đỏ' : cell === 2 ? ', quân vàng' : ', trống'}`}
                disabled={!playable}
                onMouseEnter={() => setHoverCol(c)}
                onMouseLeave={() => setHoverCol((prev) => (prev === c ? null : prev))}
                onFocus={() => setHoverCol(c)}
                onClick={() => {
                  if (playable) onAction('DROP', { col: c });
                }}
              >
                <span className="c4-hole">
                  {cell !== 0 && (
                    <motion.span
                      className={`c4-disc c4-disc--${cell === 1 ? 'p1' : 'p2'}${isLast ? ' is-last' : ''}${isWin ? ' is-win' : ''}`}
                      initial={isLast ? { y: -(r + 1) * 56, opacity: 0.9 } : false}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    />
                  )}
                </span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
