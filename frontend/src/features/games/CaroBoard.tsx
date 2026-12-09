import { useMemo, useRef, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { BOARD_SIZE, type CaroCell, type CaroLastMove, type CaroMark } from './caroTypes';

const COL_LABELS = Array.from({ length: BOARD_SIZE }, (_, i) => String.fromCharCode(65 + i));
const ROW_LABELS = Array.from({ length: BOARD_SIZE }, (_, i) => String(i + 1));
const HOSHI_KEYS = new Set(['3,3', '3,11', '7,7', '11,3', '11,11']);

function StoneGlyph({ mark, ghost = false, animated = false }: {
  mark: CaroMark;
  ghost?: boolean;
  animated?: boolean;
}) {
  const color = mark === 'X' ? '#1D4ED8' : '#D93848';
  const commonProps = {
    viewBox: '0 0 100 100',
    className: `caro-stone${ghost ? ' caro-stone--ghost' : ''}`,
    'aria-hidden': true as const,
  };

  const inner = mark === 'X' ? (
    <>
      <line x1="25" y1="25" x2="75" y2="75" stroke={color} strokeWidth="13" strokeLinecap="round" />
      <line x1="75" y1="25" x2="25" y2="75" stroke={color} strokeWidth="13" strokeLinecap="round" />
    </>
  ) : (
    <circle cx="50" cy="50" r="27" fill="none" stroke={color} strokeWidth="12" />
  );

  if (!animated) {
    return <svg {...commonProps}>{inner}</svg>;
  }

  return (
    <motion.svg
      {...commonProps}
      initial={{ scale: 0.52, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
    >
      {inner}
    </motion.svg>
  );
}

export function CaroBoard({
  board,
  canPlay,
  myMark,
  lastMove,
  winningLine,
  winner,
  onPlaceStone,
}: {
  board: number[][];
  canPlay: boolean;
  myMark: CaroMark | null;
  lastMove: CaroLastMove | null;
  winningLine: CaroCell[];
  winner: CaroMark | null;
  onPlaceStone: (row: number, col: number) => void;
}) {
  const cellRefs = useRef<(HTMLButtonElement | null)[][]>(
    Array.from({ length: BOARD_SIZE }, () => Array<HTMLButtonElement | null>(BOARD_SIZE).fill(null)),
  );

  const winningSet = useMemo(() => {
    const set = new Set<string>();
    for (const cell of winningLine) {
      set.add(`${cell.row},${cell.col}`);
    }
    return set;
  }, [winningLine]);

  const strikeCoords = useMemo(() => {
    if (winningLine.length < 5) return null;
    const first = winningLine[0];
    const last = winningLine[winningLine.length - 1];
    return {
      x1: first.col * 100 + 50,
      y1: first.row * 100 + 50,
      x2: last.col * 100 + 50,
      y2: last.row * 100 + 50,
      color: winner === 'O' ? '#D93848' : '#1D4ED8',
    };
  }, [winningLine, winner]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) {
    let nextRow = row;
    let nextCol = col;
    if (event.key === 'ArrowUp') nextRow = Math.max(0, row - 1);
    else if (event.key === 'ArrowDown') nextRow = Math.min(BOARD_SIZE - 1, row + 1);
    else if (event.key === 'ArrowLeft') nextCol = Math.max(0, col - 1);
    else if (event.key === 'ArrowRight') nextCol = Math.min(BOARD_SIZE - 1, col + 1);
    else return;

    event.preventDefault();
    cellRefs.current[nextRow]?.[nextCol]?.focus();
  }

  return (
    <div className="caro-board-frame" data-playable={canPlay}>
      <div className="caro-board-coords-top" aria-hidden="true">
        <span className="caro-coord-corner" />
        {COL_LABELS.map((label) => (
          <span key={label} className="caro-coord-label">{label}</span>
        ))}
      </div>

      <div className="caro-board-main">
        <div className="caro-board-coords-left" aria-hidden="true">
          {ROW_LABELS.map((label) => (
            <span key={label} className="caro-coord-label">{label}</span>
          ))}
        </div>

        <div
          className="caro-grid-wrap"
          role="grid"
          aria-label="Bàn cờ Caro 15 nhân 15"
        >
          <div className="caro-grid">
            {board.map((rowValues, row) =>
              rowValues.map((cell, col) => {
                const key = `${row},${col}`;
                const isLast = lastMove?.row === row && lastMove?.col === col;
                const isWin = winningSet.has(key);
                const isHoshi = HOSHI_KEYS.has(key);
                const isEmpty = cell === 0;
                const cellMark: CaroMark | null = cell === 1 ? 'X' : cell === 2 ? 'O' : null;
                const coordName = `${COL_LABELS[col]}${ROW_LABELS[row]}`;
                const label = cellMark
                  ? `Ô ${coordName}, quân ${cellMark}`
                  : canPlay
                    ? `Ô ${coordName}, trống, nhấn để đánh ${myMark ?? ''}`
                    : `Ô ${coordName}, trống`;

                return (
                  <button
                    key={key}
                    ref={(el) => {
                      cellRefs.current[row][col] = el;
                    }}
                    type="button"
                    role="gridcell"
                    className={`caro-cell${isLast ? ' caro-cell--last' : ''}${isWin ? ' caro-cell--win' : ''}${isEmpty && canPlay ? ' caro-cell--playable' : ''}`}
                    aria-label={label}
                    aria-disabled={!canPlay || !isEmpty}
                    onClick={() => {
                      if (canPlay && isEmpty) {
                        onPlaceStone(row, col);
                      }
                    }}
                    onKeyDown={(e) => handleKeyDown(e, row, col)}
                  >
                    {isHoshi && isEmpty && <span className="caro-hoshi" aria-hidden="true" />}
                    {cellMark && <StoneGlyph mark={cellMark} animated />}
                    {!cellMark && canPlay && myMark && (
                      <span className="caro-cell-ghost">
                        <StoneGlyph mark={myMark} ghost />
                      </span>
                    )}
                    {isLast && <span className="caro-last-dot" aria-hidden="true" />}
                  </button>
                );
              }),
            )}
          </div>

          {strikeCoords && (
            <svg
              className="caro-win-overlay"
              viewBox="0 0 1500 1500"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <motion.line
                x1={strikeCoords.x1}
                y1={strikeCoords.y1}
                x2={strikeCoords.x2}
                y2={strikeCoords.y2}
                stroke={strikeCoords.color}
                strokeOpacity="0.28"
                strokeWidth="36"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.line
                x1={strikeCoords.x1}
                y1={strikeCoords.y1}
                x2={strikeCoords.x2}
                y2={strikeCoords.y2}
                stroke={strikeCoords.color}
                strokeWidth="16"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
