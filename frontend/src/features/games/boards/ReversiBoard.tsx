import { useMemo } from 'react';
import { motion } from 'motion/react';
import type { GameBoardProps } from './boardTypes';

const SIZE = 8;
const EMPTY_BOARD = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const CORNER_MARKERS = new Set(['2,2', '2,6', '6,2', '6,6']);

export function ReversiBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[][]) : EMPTY_BOARD;
  const validMoves = useMemo(
    () => (Array.isArray(state.validMoves) ? (state.validMoves as { row: number; col: number }[]) : []),
    [state.validMoves],
  );
  const lastMove = state.lastMove as { row?: number; col?: number } | null;
  const lastFlipped = useMemo(
    () => (Array.isArray(state.lastFlipped) ? (state.lastFlipped as { row: number; col: number }[]) : []),
    [state.lastFlipped],
  );
  const passedSlot = typeof state.passedSlot === 'string' ? state.passedSlot : null;

  const validSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of validMoves) s.add(`${m.row},${m.col}`);
    return s;
  }, [validMoves]);

  const flippedSet = useMemo(() => {
    const s = new Set<string>();
    for (const f of lastFlipped) s.add(`${f.row},${f.col}`);
    return s;
  }, [lastFlipped]);

  const totalDiscs = Math.max(1, gameState.inMatchScoreP1 + gameState.inMatchScoreP2);
  const p1Pct = (gameState.inMatchScoreP1 / totalDiscs) * 100;

  return (
    <div className="rev-wrap">
      <div className="rev-tally">
        <span className="rev-tally-side">
          <i className="rev-mini-disc rev-mini-disc--p1" aria-hidden="true" />
          Đen: <strong>{gameState.inMatchScoreP1}</strong>
        </span>
        <div className="rev-tally-bar" aria-hidden="true">
          <div className="rev-tally-fill" style={{ width: `${p1Pct}%` }} />
        </div>
        <span className="rev-tally-side">
          Trắng: <strong>{gameState.inMatchScoreP2}</strong>
          <i className="rev-mini-disc rev-mini-disc--p2" aria-hidden="true" />
        </span>
      </div>

      {passedSlot && (
        <div className="rev-pass-note" role="status">
          {passedSlot === mySlot ? 'Bạn không có nước đi hợp lệ nên bị mất lượt.' : 'Đối thủ không có nước đi, bạn được đi tiếp!'}
        </div>
      )}

      <div className="rev-frame">
        <div className="rev-coords-top" aria-hidden="true">
          <span />
          {COLS.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="rev-main">
          <div className="rev-coords-left" aria-hidden="true">
            {Array.from({ length: SIZE }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
          <div className="rev-grid" role="grid" aria-label="Bàn cờ Reversi 8 nhân 8">
            {board.map((rowValues, r) =>
              rowValues.map((cell, c) => {
                const key = `${r},${c}`;
                const isLegal = canAct && validSet.has(key);
                const isLast = lastMove?.row === r && lastMove?.col === c;
                const isFlipped = flippedSet.has(key);
                const flipDist = isFlipped && typeof lastMove?.row === 'number' && typeof lastMove?.col === 'number'
                  ? Math.max(Math.abs(r - lastMove.row), Math.abs(c - lastMove.col))
                  : 0;
                const hasMarker = CORNER_MARKERS.has(key);

                return (
                  <button
                    key={key}
                    type="button"
                    role="gridcell"
                    className={`rev-cell${isLegal ? ' is-legal' : ''}${isLast ? ' is-last' : ''}${isFlipped ? ' is-flipped' : ''}`}
                    disabled={!isLegal}
                    aria-label={`Ô ${COLS[c]}${r + 1}${cell === 1 ? ', quân đen' : cell === 2 ? ', quân trắng' : isLegal ? ', nước hợp lệ' : ', trống'}`}
                    onClick={() => {
                      if (isLegal) onAction('MOVE', { row: r, col: c });
                    }}
                  >
                    {hasMarker && <span className="rev-corner-dot" aria-hidden="true" />}

                    {cell !== 0 && (
                      <motion.span
                        key={`${key}-${cell}`}
                        className={`rev-disc-3d rev-disc-3d--${cell === 1 ? 'p1' : 'p2'}`}
                        initial={
                          isFlipped
                            ? { rotateY: 180, scale: 1 }
                            : isLast
                              ? { scale: 0.55, opacity: 0 }
                              : false
                        }
                        animate={
                          isFlipped
                            ? { rotateY: 0, scale: [1, 1.15, 1] }
                            : { rotateY: 0, scale: 1, opacity: 1 }
                        }
                        transition={{
                          duration: isFlipped ? 0.38 : 0.22,
                          delay: isFlipped ? Math.min(flipDist * 0.045, 0.28) : 0,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        <span className="rev-disc-face rev-disc-face--front" />
                        <span className="rev-disc-face rev-disc-face--back" />
                      </motion.span>
                    )}

                    {cell === 0 && isLegal && (
                      <>
                        <span className="rev-hint-dot" aria-hidden="true" />
                        <span
                          className={`rev-ghost-disc rev-ghost-disc--${mySlot === 'P2' ? 'p2' : 'p1'}`}
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </button>
                );
              }),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
