import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { GameBoardProps } from './boardTypes';

const EMPTY_BOARDS = Array.from({ length: 9 }, () => Array<number>(9).fill(0));
const EMPTY_MACRO = Array<number>(9).fill(0);

function MiniGlyph({ value, large = false }: { value: number; large?: boolean }) {
  const stroke = value === 1 ? '#60a5fa' : '#fb7185';
  return (
    <svg viewBox="0 0 60 60" className={large ? 'uttt-macro-glyph' : 'uttt-cell-glyph'} aria-hidden="true">
      {value === 1 ? (
        <>
          <line x1="14" y1="14" x2="46" y2="46" stroke={stroke} strokeWidth={large ? '7' : '8'} strokeLinecap="round" />
          <line x1="46" y1="14" x2="14" y2="46" stroke={stroke} strokeWidth={large ? '7' : '8'} strokeLinecap="round" />
        </>
      ) : (
        <circle cx="30" cy="30" r="16" fill="none" stroke={stroke} strokeWidth={large ? '7' : '8'} />
      )}
    </svg>
  );
}

export function UltimateTttBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const [hoverTargetBoard, setHoverTargetBoard] = useState<number | null>(null);
  const state = gameState.state;
  const boards = Array.isArray(state.boards) ? (state.boards as number[][]) : EMPTY_BOARDS;
  const macro = Array.isArray(state.macro) ? (state.macro as number[]) : EMPTY_MACRO;
  const activeBoard = typeof state.activeBoard === 'number' ? state.activeBoard : -1;
  const lastMove = state.lastMove as { board?: number; cell?: number } | null;
  const winningMacroLine = useMemo(
    () => new Set(Array.isArray(state.winningMacroLine) ? (state.winningMacroLine as number[]) : []),
    [state.winningMacroLine],
  );

  const myMarkVal = mySlot === 'P2' ? 2 : 1;

  return (
    <div className="uttt-wrap">
      <div className="uttt-legend" role="status">
        {gameState.status === 'PLAYING'
          ? activeBoard === -1
            ? 'Bàn tự do: có thể đánh vào bất kỳ bàn nhỏ nào còn trống'
            : `Bàn chỉ định hiện tại: ô số ${activeBoard + 1}`
          : 'Bàn cờ Caro Siêu Cấp 3×3'}
      </div>

      <div className="uttt-macro-grid" role="grid" aria-label="Bàn cờ Caro Siêu Cấp 3 nhân 3">
        {boards.map((cells, bIdx) => {
          const macroWinner = macro[bIdx] ?? 0;
          const boardOpen = macroWinner === 0;
          const isPlayableBoard = canAct && boardOpen && (activeBoard === -1 || activeBoard === bIdx);
          const isTargetActive = gameState.status === 'PLAYING' && boardOpen && (activeBoard === -1 || activeBoard === bIdx);
          const isNextTarget = hoverTargetBoard === bIdx && boardOpen;
          const isMacroWin = winningMacroLine.has(bIdx);

          return (
            <div
              key={bIdx}
              className={`uttt-mini-board${isTargetActive ? ' is-active-board' : ' is-dimmed'}${isNextTarget ? ' is-next-target' : ''}${isMacroWin ? ' is-macro-win' : ''}${macroWinner === 1 ? ' is-won-p1' : macroWinner === 2 ? ' is-won-p2' : ''}`}
            >
              <div className="uttt-mini-cells">
                {cells.map((cell, cIdx) => {
                  const isLast = lastMove?.board === bIdx && lastMove?.cell === cIdx;
                  const playable = isPlayableBoard && cell === 0;
                  return (
                    <button
                      key={cIdx}
                      type="button"
                      role="gridcell"
                      className={`uttt-cell${playable ? ' is-playable' : ''}${isLast ? ' is-last' : ''}`}
                      disabled={!playable}
                      aria-label={`Bàn ${bIdx + 1}, ô ${cIdx + 1}${cell === 1 ? ', X' : cell === 2 ? ', O' : ', trống'}`}
                      onMouseEnter={() => playable && setHoverTargetBoard(macro[cIdx] === 0 ? cIdx : -1)}
                      onMouseLeave={() => setHoverTargetBoard(null)}
                      onClick={() => {
                        if (playable) onAction('MOVE', { board: bIdx, cell: cIdx });
                      }}
                    >
                      {cell !== 0 ? (
                        <motion.span
                          initial={isLast ? { scale: 0.45, opacity: 0 } : false}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                          className="uttt-cell-mark"
                        >
                          <MiniGlyph value={cell} />
                        </motion.span>
                      ) : playable ? (
                        <span className="uttt-cell-ghost">
                          <MiniGlyph value={myMarkVal} />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {(macroWinner === 1 || macroWinner === 2) && (
                <motion.div
                  initial={{ scale: 0.55, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="uttt-macro-overlay"
                  aria-hidden="true"
                >
                  <MiniGlyph value={macroWinner} large />
                </motion.div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
