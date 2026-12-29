import type { ComponentType } from 'react';
import type { GameType } from '../engine/gameTypes';
import type { GameBoardProps } from './boardTypes';
import { BattleshipBoard } from './BattleshipBoard';
import { BullsAndCowsBoard } from './BullsAndCowsBoard';
import { CheckersBoard } from './CheckersBoard';
import { ConnectFourBoard } from './ConnectFourBoard';
import { DotsAndBoxesBoard } from './DotsAndBoxesBoard';
import { GomokuBoard } from './GomokuBoard';
import { HexBoard } from './HexBoard';
import { LudoBoard } from './ludo/LudoBoard';
import { MancalaBoard } from './MancalaBoard';
import { MathDuelBoard } from './MathDuelBoard';
import { MemoryMatchBoard } from './MemoryMatchBoard';
import { MonopolyBoard } from './MonopolyBoard';
import { NumberRaceBoard } from './NumberRaceBoard';
import { ReactionBattleBoard } from './ReactionBattleBoard';
import { ReversiBoard } from './ReversiBoard';
import { UltimateTttBoard } from './UltimateTttBoard';
import { WerewolfBoard } from './werewolf/WerewolfBoard';
import { WordDuelBoard } from './WordDuelBoard';
import { SoloArenaBoard } from './solo-arena/SoloArenaBoard';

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
  mancala: MancalaBoard,
  'ultimate-ttt': UltimateTttBoard,
  checkers: CheckersBoard,
  hex: HexBoard,
  'word-duel': WordDuelBoard,
  monopoly: MonopolyBoard,
  ludo: LudoBoard,
  werewolf: WerewolfBoard,
  'solo-arena': SoloArenaBoard,
};
