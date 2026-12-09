import type { GameStateEvent, PlayerSlot } from '../engine/gameTypes';

export type GameBoardProps = {
  gameState: GameStateEvent;
  mySlot: PlayerSlot | null;
  canAct: boolean;
  soundEnabled: boolean;
  onAction: (actionType: string, payload?: Record<string, unknown>) => boolean;
};
