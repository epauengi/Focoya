import type { ComponentType } from 'react';
import type { GameType } from '../engine/gameTypes';
import type { GameBoardProps } from './boardTypes';
import { BattleshipBoard } from './BattleshipBoard';
import { BullsAndCowsBoard } from './BullsAndCowsBoard';
import { ConnectFourBoard } from './ConnectFourBoard';
import { DotsAndBoxesBoard } from './DotsAndBoxesBoard';
import { GomokuBoard } from './GomokuBoard';
import { MathDuelBoard } from './MathDuelBoard';
import { MemoryMatchBoard } from './MemoryMatchBoard';
import { NumberRaceBoard } from './NumberRaceBoard';
import { ReactionBattleBoard } from './ReactionBattleBoard';
import { ReversiBoard } from './ReversiBoard';

export const GAME_BOARD_REGISTRY: Record<GameType, ComponentType<GameBoardProps>> = {
  gomoku: GomokuBoard,
  battleship: BattleshipBoard,
  'number-race': NumberRaceBoard,
  'connect-four': ConnectFourBoard,
  'dots-and-boxes': DotsAndBoxesBoard,
  'memory-match': MemoryMatchBoard,
  'reaction-battle': ReactionBattleBoard,
  'math-duel': MathDuelBoard,
  reversi: ReversiBoard,
  'bulls-and-cows': BullsAndCowsBoard,
};
