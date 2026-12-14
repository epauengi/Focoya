import { CaroBoard } from '../CaroBoard';
import { BOARD_SIZE, type CaroCell, type CaroLastMove, type CaroMark } from '../caroTypes';
import type { GameBoardProps } from './boardTypes';

const EMPTY_BOARD = Array.from({ length: BOARD_SIZE }, () => Array<number>(BOARD_SIZE).fill(0));

export function GomokuBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const board = Array.isArray(state.board) ? (state.board as number[][]) : EMPTY_BOARD;
  const rawLast = state.lastMove as { row?: number; col?: number; mark?: CaroMark; moveNumber?: number; playedAt?: string } | null;
  const lastMove: CaroLastMove | null = rawLast && typeof rawLast.row === 'number' && typeof rawLast.col === 'number'
    ? {
        row: rawLast.row,
        col: rawLast.col,
        mark: rawLast.mark ?? 'X',
        moveNumber: rawLast.moveNumber ?? 0,
        playedAt: rawLast.playedAt ?? '',
      }
    : null;
  const winningLine = Array.isArray(state.winningLine) ? (state.winningLine as CaroCell[]) : [];
  const myMark: CaroMark | null = mySlot === 'P1' ? 'X' : mySlot === 'P2' ? 'O' : null;
  const winnerMark: CaroMark | null = gameState.winner === 'P1' ? 'X' : gameState.winner === 'P2' ? 'O' : null;

  return (
    <CaroBoard
      board={board}
      canPlay={canAct}
      myMark={myMark}
      lastMove={lastMove}
      winningLine={winningLine}
      winner={winnerMark}
      onPlaceStone={(row, col) => {
        onAction('MOVE', { row, col });
      }}
    />
  );
}
