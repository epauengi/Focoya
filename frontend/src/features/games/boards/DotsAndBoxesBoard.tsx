import { Fragment } from 'react';
import { motion } from 'motion/react';
import type { GameBoardProps } from './boardTypes';

const SIZE = 4;
const EMPTY_H = Array.from({ length: SIZE + 1 }, () => Array<number>(SIZE).fill(0));
const EMPTY_V = Array.from({ length: SIZE }, () => Array<number>(SIZE + 1).fill(0));
const EMPTY_BOXES = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(0));

export function DotsAndBoxesBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const horizontal = Array.isArray(state.horizontal) ? (state.horizontal as number[][]) : EMPTY_H;
  const vertical = Array.isArray(state.vertical) ? (state.vertical as number[][]) : EMPTY_V;
  const boxes = Array.isArray(state.boxes) ? (state.boxes as number[][]) : EMPTY_BOXES;
  const lastEdge = state.lastEdge as { orientation?: string; row?: number; col?: number } | null;

  const hoverTone = mySlot === 'P2' ? 'p2' : 'p1';

  return (
    <div className="dab-frame" data-hover-tone={hoverTone}>
      <div className="dab-grid" role="group" aria-label="Bàn cờ Nối ô vuông 5 nhân 5 chấm">
        {Array.from({ length: SIZE * 2 + 1 }, (_, gr) =>
          Array.from({ length: SIZE * 2 + 1 }, (_, gc) => {
            const isDotRow = gr % 2 === 0;
            const isDotCol = gc % 2 === 0;

            if (isDotRow && isDotCol) {
              return <span key={`${gr}-${gc}`} className="dab-dot" aria-hidden="true" />;
            }

            if (isDotRow && !isDotCol) {
              const r = gr / 2;
              const c = (gc - 1) / 2;
              const owner = horizontal[r]?.[c] ?? 0;
              const isLast = lastEdge?.orientation === 'H' && lastEdge.row === r && lastEdge.col === c;
              const playable = canAct && owner === 0;
              return (
                <button
                  key={`${gr}-${gc}`}
                  type="button"
                  className={`dab-edge dab-edge--h${owner === 1 ? ' is-p1' : owner === 2 ? ' is-p2' : ''}${playable ? ' is-playable' : ''}${isLast ? ' is-last' : ''}`}
                  disabled={!playable}
                  aria-label={`Cạnh ngang hàng ${r + 1} cột ${c + 1}${owner ? ' đã nối' : ' trống'}`}
                  onClick={() => {
                    if (playable) onAction('CLAIM_EDGE', { orientation: 'H', row: r, col: c });
                  }}
                />
              );
            }

            if (!isDotRow && isDotCol) {
              const r = (gr - 1) / 2;
              const c = gc / 2;
              const owner = vertical[r]?.[c] ?? 0;
              const isLast = lastEdge?.orientation === 'V' && lastEdge.row === r && lastEdge.col === c;
              const playable = canAct && owner === 0;
              return (
                <button
                  key={`${gr}-${gc}`}
                  type="button"
                  className={`dab-edge dab-edge--v${owner === 1 ? ' is-p1' : owner === 2 ? ' is-p2' : ''}${playable ? ' is-playable' : ''}${isLast ? ' is-last' : ''}`}
                  disabled={!playable}
                  aria-label={`Cạnh dọc hàng ${r + 1} cột ${c + 1}${owner ? ' đã nối' : ' trống'}`}
                  onClick={() => {
                    if (playable) onAction('CLAIM_EDGE', { orientation: 'V', row: r, col: c });
                  }}
                />
              );
            }

            const br = (gr - 1) / 2;
            const bc = (gc - 1) / 2;
            const boxOwner = boxes[br]?.[bc] ?? 0;
            return (
              <Fragment key={`${gr}-${gc}`}>
                {boxOwner !== 0 ? (
                  <motion.div
                    initial={{ scale: 0.55, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                    className={`dab-box${boxOwner === 1 ? ' is-p1' : ' is-p2'}`}
                  >
                    {boxOwner === 1 ? 'P1' : 'P2'}
                  </motion.div>
                ) : (
                  <div className="dab-box" />
                )}
              </Fragment>
            );
          }),
        )}
      </div>
    </div>
  );
}
