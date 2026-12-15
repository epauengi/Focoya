import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Crown, Swords } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

const SIZE = 8;
const EMPTY_BOARD = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

type CheckersMove = {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  jump: boolean;
};

export function CheckersBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[][]) : EMPTY_BOARD;
  const legalMoves = useMemo(
    () => (Array.isArray(state.legalMoves) ? (state.legalMoves as CheckersMove[]) : []),
    [state.legalMoves],
  );
  const mustJump = Boolean(state.mustJump);
  const chainPiece = state.chainPiece as { row?: number; col?: number } | null;
  const lastMove = state.lastMove as { fromRow?: number; fromCol?: number; toRow?: number; toCol?: number } | null;

  const isP2View = mySlot === 'P2';
  const rowOrder = useMemo(
    () => (isP2View ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7]),
    [isP2View],
  );
  const displayRows = isP2View ? [...rowOrder].reverse() : rowOrder;
  const displayCols = isP2View ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const movableStarts = useMemo(() => {
    const set = new Set<string>();
    if (!canAct) return set;
    for (const m of legalMoves) set.add(`${m.fromRow},${m.fromCol}`);
    return set;
  }, [canAct, legalMoves]);

  const activeSelection = useMemo(() => {
    if (!canAct) return null;
    if (chainPiece && typeof chainPiece.row === 'number' && typeof chainPiece.col === 'number') {
      return { row: chainPiece.row, col: chainPiece.col };
    }
    if (selected && movableStarts.has(`${selected.row},${selected.col}`)) {
      return selected;
    }
    return null;
  }, [canAct, chainPiece, selected, movableStarts]);

  const targetMap = useMemo(() => {
    const map = new Map<string, CheckersMove>();
    if (!activeSelection) return map;
    for (const m of legalMoves) {
      if (m.fromRow === activeSelection.row && m.fromCol === activeSelection.col) {
        map.set(`${m.toRow},${m.toCol}`, m);
      }
    }
    return map;
  }, [activeSelection, legalMoves]);

  function belongsToMe(piece: number): boolean {
    if (mySlot === 'P1') return piece === 1 || piece === 3;
    if (mySlot === 'P2') return piece === 2 || piece === 4;
    return false;
  }

  return (
    <div className="chk-wrap">
      {canAct && mustJump && (
        <div className="chk-jump-banner" role="status">
          <Swords size={15} aria-hidden="true" />
          <span>{chainPiece ? 'Nhảy ăn liên hoàn! Chọn ô tiếp theo.' : 'Bắt buộc phải nhảy ăn quân đối thủ!'}</span>
        </div>
      )}

      <div className="chk-frame">
        <div className="chk-coords-top" aria-hidden="true">
          <span />
          {displayCols.map((c) => (
            <span key={c}>{COLS[c]}</span>
          ))}
        </div>

        <div className="chk-main">
          <div className="chk-coords-left" aria-hidden="true">
            {displayRows.map((r) => (
              <span key={r}>{8 - r}</span>
            ))}
          </div>

          <div className="chk-grid" role="grid" aria-label="Bàn cờ Đam 8 nhân 8">
            {displayRows.map((r) =>
              displayCols.map((c) => {
                const piece = board[r]?.[c] ?? 0;
                const isDark = (r + c) % 2 === 1;
                const key = `${r},${c}`;
                const isSelectable = canAct && belongsToMe(piece) && movableStarts.has(key);
                const isSelected = activeSelection?.row === r && activeSelection?.col === c;
                const moveTarget = targetMap.get(key);
                const isLast = (lastMove?.toRow === r && lastMove?.toCol === c)
                  || (lastMove?.fromRow === r && lastMove?.fromCol === c);
                const isKing = piece === 3 || piece === 4;
                const isP1Piece = piece === 1 || piece === 3;

                return (
                  <button
                    key={key}
                    type="button"
                    role="gridcell"
                    className={`chk-cell ${isDark ? 'is-dark' : 'is-light'}${isSelected ? ' is-selected' : ''}${moveTarget ? ' is-target' : ''}${isLast ? ' is-last' : ''}${isSelectable ? ' is-selectable' : ''}`}
                    disabled={!isSelectable && !moveTarget}
                    aria-label={`Ô ${COLS[c]}${8 - r}${piece === 0 ? (moveTarget ? ', nước đi hợp lệ' : ', trống') : isP1Piece ? ', quân đỏ' : ', quân ngà'}${isKing ? ' Vua' : ''}`}
                    onClick={() => {
                      if (moveTarget) {
                        onAction('MOVE', {
                          fromRow: moveTarget.fromRow,
                          fromCol: moveTarget.fromCol,
                          toRow: moveTarget.toRow,
                          toCol: moveTarget.toCol,
                        });
                        setSelected(null);
                      } else if (isSelectable) {
                        setSelected((prev) => (prev?.row === r && prev?.col === c ? null : { row: r, col: c }));
                      }
                    }}
                  >
                    {piece !== 0 && (
                      <motion.span
                        layoutId={isLast ? undefined : undefined}
                        initial={lastMove?.toRow === r && lastMove?.toCol === c ? { scale: 0.72, opacity: 0.6 } : false}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                        className={`chk-piece chk-piece--${isP1Piece ? 'p1' : 'p2'}${isKing ? ' is-king' : ''}${isSelectable ? ' is-movable' : ''}`}
                      >
                        <span className="chk-piece-ridge" aria-hidden="true">
                          {isKing && <Crown size={15} strokeWidth={2.3} />}
                        </span>
                      </motion.span>
                    )}

                    {piece === 0 && moveTarget && (
                      <span className={`chk-target-dot${moveTarget.jump ? ' is-jump' : ''}`} aria-hidden="true" />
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
