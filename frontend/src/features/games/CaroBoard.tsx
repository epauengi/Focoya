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
  const strokePaint = mark === 'X' ? 'url(#caro-x-grad)' : 'url(#caro-o-grad)';
  const specular = mark === 'X' ? '#93c5fd' : '#fda4af';
  const commonProps = {
    viewBox: '0 0 100 100',
    className: `caro-stone${ghost ? ' caro-stone--ghost' : ''}`,
    'aria-hidden': true as const,
  };

  const inner = mark === 'X' ? (
    <>
      <g stroke="rgba(15, 23, 42, 0.25)" strokeWidth="14" strokeLinecap="round" transform="translate(0, 3)">
        <line x1="25" y1="25" x2="75" y2="75" />
        <line x1="75" y1="25" x2="25" y2="75" />
      </g>
      <line x1="25" y1="25" x2="75" y2="75" stroke={strokePaint} strokeWidth="13.5" strokeLinecap="round" />
      <line x1="75" y1="25" x2="25" y2="75" stroke={strokePaint} strokeWidth="13.5" strokeLinecap="round" />
      <line x1="28" y1="25" x2="72" y2="69" stroke={specular} strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="72" y1="25" x2="28" y2="69" stroke={specular} strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ) : (
    <>
      <circle cx="50" cy="53" r="27" fill="none" stroke="rgba(15, 23, 42, 0.24)" strokeWidth="12.5" />
      <circle cx="50" cy="50" r="27" fill="none" stroke={strokePaint} strokeWidth="12.5" />
      <circle cx="50" cy="48.5" r="24" fill="none" stroke={specular} strokeOpacity="0.38" strokeWidth="2" />
    </>
  );

  if (!animated) {
    return <svg {...commonProps}>{inner}</svg>;
  }

  return (
    <motion.svg
      {...commonProps}
      initial={{ scale: 0.45, y: -5, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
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
      color: winner === 'O' ? '#e11d48' : '#2563eb',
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
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      >
        <defs>
          <linearGradient id="caro-x-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1e40af" />
          </linearGradient>
          <linearGradient id="caro-o-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#be123c" />
          </linearGradient>
        </defs>
      </svg>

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
                    {isLast && <span className="caro-last-ring" aria-hidden="true" />}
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
                strokeOpacity="0.3"
                strokeWidth="38"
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
