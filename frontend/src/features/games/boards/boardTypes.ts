import type { GameEmoteCode, GameStateEvent, PlayerSlot } from '../engine/gameTypes';

export type ActiveGameEmotes = Partial<
  Record<PlayerSlot, { code: GameEmoteCode; seq: number; displayName: string; at: number }>
>;

export type GameBoardProps = {
  gameState: GameStateEvent;
  mySlot: PlayerSlot | null;
  canAct: boolean;
  soundEnabled: boolean;
  emotesBySlot?: ActiveGameEmotes;
  onAction: (actionType: string, payload?: Record<string, unknown>) => boolean;
};
