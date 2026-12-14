import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import type { GameBoardProps } from './boardTypes';

const ROWS = 6;
const COLS = 7;
const EMPTY_GRID = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));

export function ConnectFourBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[][]>(
    Array.from({ length: ROWS }, () => Array<HTMLButtonElement | null>(COLS).fill(null)),
  );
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

  function handleCellKeyDown(event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = Math.max(0, col - 1);
      setHoverCol(next);
      cellRefs.current[row]?.[next]?.focus();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = Math.min(COLS - 1, col + 1);
      setHoverCol(next);
      cellRefs.current[row]?.[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.max(0, row - 1);
      cellRefs.current[next]?.[col]?.focus();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = Math.min(ROWS - 1, row + 1);
      cellRefs.current[next]?.[col]?.focus();
    }
  }

  return (
    <div className="c4-frame">
      <div className="c4-preview-row" aria-hidden="true">
        {Array.from({ length: COLS }, (_, col) => {
          const active = canAct && hoverCol === col && isColOpen(col);
          return (
            <div key={col} className="c4-preview-slot">
              {active && (
                <motion.span
                  initial={{ y: -8, scale: 0.85, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 0.88 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  className={`c4-disc c4-disc--${mySlot === 'P2' ? 'p2' : 'p1'} c4-disc--ghost`}
                >
                  <span className="c4-disc-inner" />
                </motion.span>
              )}
            </div>
          );
        })}
      </div>

      <div
        className="c4-board"
        role="grid"
        aria-label="Bàn cờ Nối 4 gồm 7 cột 6 hàng"
        onMouseLeave={() => setHoverCol(null)}
      >
        {board.map((rowValues, r) =>
          rowValues.map((cell, c) => {
            const isWin = winSet.has(`${r},${c}`);
            const isLast = lastMove?.row === r && lastMove?.col === c;
            const playable = canAct && isColOpen(c);
            const colActive = canAct && hoverCol === c && isColOpen(c);
            return (
              <button
                key={`${r}-${c}`}
                ref={(el) => {
                  cellRefs.current[r][c] = el;
                }}
                type="button"
                role="gridcell"
                className={`c4-cell${playable ? ' is-playable' : ''}${colActive ? ' is-col-hover' : ''}${isWin ? ' is-win' : ''}`}
                aria-label={`Cột ${c + 1}, hàng ${r + 1}${cell === 1 ? ', quân đỏ' : cell === 2 ? ', quân vàng' : ', trống'}`}
                disabled={!playable}
                onMouseEnter={() => setHoverCol(c)}
                onFocus={() => setHoverCol(c)}
                onKeyDown={(e) => handleCellKeyDown(e, r, c)}
                onClick={() => {
                  if (playable) onAction('DROP', { col: c });
                }}
              >
                <span className="c4-hole">
                  {cell !== 0 && (
                    <motion.span
                      className={`c4-disc c4-disc--${cell === 1 ? 'p1' : 'p2'}${isLast ? ' is-last' : ''}${isWin ? ' is-win' : ''}`}
                      initial={isLast ? { y: -(r + 1.4) * 66, scale: 0.96 } : false}
                      animate={{ y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 19, mass: 0.9 }}
                    >
                      <span className="c4-disc-inner" />
                    </motion.span>
                  )}
                </span>
              </button>
            );
          }),
        )}
      </div>

      <div className="c4-stand" aria-hidden="true">
        <span className="c4-stand-foot" />
        <span className="c4-stand-rail" />
        <span className="c4-stand-foot" />
      </div>
    </div>
  );
}
