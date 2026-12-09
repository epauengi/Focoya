import { useMemo, type KeyboardEvent } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

const SIZE = 9;
const EMPTY_BOARD = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));
const R = 20;
const DX = Math.sqrt(3) * R;
const DY = 1.5 * R;
const ORIGIN_X = 94;
const ORIGIN_Y = 50;

function hexCenter(r: number, c: number) {
  return {
    cx: ORIGIN_X + c * DX + r * (DX / 2),
    cy: ORIGIN_Y + r * DY,
  };
}

function hexPoints(cx: number, cy: number, radius = R - 1.6): string {
  return Array.from({ length: 6 }, (_, k) => {
    const angle = (Math.PI / 3) * k - Math.PI / 6;
    return `${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

export function HexBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[][]) : EMPTY_BOARD;
  const canSwap = Boolean(state.canSwap) && canAct;
  const lastMove = state.lastMove as { row?: number; col?: number } | null;
  const winningPath = useMemo(
    () => (Array.isArray(state.winningPath) ? (state.winningPath as { row: number; col: number }[]) : []),
    [state.winningPath],
  );

  const winSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of winningPath) set.add(`${p.row},${p.col}`);
    return set;
  }, [winningPath]);

  const topLeft = hexCenter(0, 0);
  const topRight = hexCenter(0, SIZE - 1);
  const bottomLeft = hexCenter(SIZE - 1, 0);
  const bottomRight = hexCenter(SIZE - 1, SIZE - 1);

  function handleHexKey(e: KeyboardEvent<SVGGElement>, r: number, c: number, playable: boolean) {
    if (!playable) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onAction('MOVE', { row: r, col: c });
    }
  }

  return (
    <div className="hex-wrap">
      <div className="hex-toolbar">
        <div className="hex-legend">
          <span className="hex-leg-item hex-leg-item--p1">
            <i aria-hidden="true" />
            Đỏ: Trên ↔ Dưới
          </span>
          <span className="hex-leg-item hex-leg-item--p2">
            <i aria-hidden="true" />
            Xanh: Trái ↔ Phải
          </span>
        </div>

        {canSwap && (
          <button
            type="button"
            className="hex-swap-btn"
            onClick={() => onAction('SWAP', {})}
          >
            <ArrowLeftRight size={14} aria-hidden="true" />
            <span>Đổi quân (Luật Pie)</span>
          </button>
        )}
      </div>

      <div className="hex-frame">
        <svg viewBox="0 0 605 340" className="hex-svg" role="grid" aria-label="Bàn cờ Lục Giác 9 nhân 9">
          {/* Colored Goal Rails */}
          <line
            x1={topLeft.cx - 12}
            y1={topLeft.cy - R - 10}
            x2={topRight.cx + 12}
            y2={topRight.cy - R - 10}
            className="hex-rail hex-rail--p1"
          />
          <line
            x1={bottomLeft.cx - 12}
            y1={bottomLeft.cy + R + 10}
            x2={bottomRight.cx + 12}
            y2={bottomRight.cy + R + 10}
            className="hex-rail hex-rail--p1"
          />
          <line
            x1={topLeft.cx - DX * 0.72}
            y1={topLeft.cy - 6}
            x2={bottomLeft.cx - DX * 0.72}
            y2={bottomLeft.cy + 6}
            className="hex-rail hex-rail--p2"
          />
          <line
            x1={topRight.cx + DX * 0.72}
            y1={topRight.cy - 6}
            x2={bottomRight.cx + DX * 0.72}
            y2={bottomRight.cy + 6}
            className="hex-rail hex-rail--p2"
          />

          {board.map((rowValues, r) =>
            rowValues.map((cell, c) => {
              const { cx, cy } = hexCenter(r, c);
              const playable = canAct && cell === 0;
              const isLast = lastMove?.row === r && lastMove?.col === c;
              const isWin = winSet.has(`${r},${c}`);
              const toneClass = cell === 1 ? 'is-p1' : cell === 2 ? 'is-p2' : '';

              return (
                <g
                  key={`${r}-${c}`}
                  role="gridcell"
                  tabIndex={playable ? 0 : -1}
                  aria-label={`Ô hàng ${r + 1} cột ${c + 1}${cell === 1 ? ', quân đỏ' : cell === 2 ? ', quân xanh' : ', trống'}`}
                  className={`hex-cell ${toneClass}${playable ? ' is-playable' : ''}${isLast ? ' is-last' : ''}${isWin ? ' is-win' : ''}${mySlot === 'P2' ? ' hover-p2' : ' hover-p1'}`}
                  onClick={() => {
                    if (playable) onAction('MOVE', { row: r, col: c });
                  }}
                  onKeyDown={(e) => handleHexKey(e, r, c, playable)}
                >
                  <polygon points={hexPoints(cx, cy)} className="hex-poly" />
                  {cell !== 0 && (
                    <circle cx={cx} cy={cy} r={R * 0.44} className="hex-stone" />
                  )}
                  {isLast && (
                    <circle cx={cx} cy={cy} r={R * 0.62} className="hex-last-ring" />
                  )}
                </g>
              );
            }),
          )}
        </svg>
      </div>
    </div>
  );
}
