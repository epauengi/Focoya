import { motion } from 'motion/react';
import { Eye, Flag, LogOut, RotateCcw, Scale, Trophy } from 'lucide-react';
import { WIN_REASON_LABELS, type GameMeta } from '../engine/gameCatalog';
import type { GameStateEvent, PlayerSlot } from '../engine/gameTypes';

export function GameResultModal({
  gameState,
  meta,
  mySlot,
  onRematch,
  onDismiss,
  onLeave,
}: {
  gameState: GameStateEvent;
  meta: GameMeta;
  mySlot: PlayerSlot | null;
  onRematch: () => void;
  onDismiss: () => void;
  onLeave: () => void;
}) {
  const mySeat = mySlot === 'P1' ? gameState.player1 : mySlot === 'P2' ? gameState.player2 : null;
  const rematchCount = (gameState.player1?.rematchRequested ? 1 : 0) + (gameState.player2?.rematchRequested ? 1 : 0);
  const reasonLabel = gameState.winReason ? WIN_REASON_LABELS[gameState.winReason] : '';

  let tone: 'win' | 'loss' | 'draw' = 'draw';
  let headline = 'Ván đấu hòa!';

  if (gameState.winner) {
    if (mySlot) {
      if (gameState.winner === mySlot) {
        tone = 'win';
        headline = 'Bạn chiến thắng!';
      } else {
        tone = 'loss';
        headline = 'Bạn đã thua ván này';
      }
    } else {
      tone = 'win';
      const winnerName = gameState.winner === 'P1'
        ? gameState.player1?.displayName ?? meta.p1Label
        : gameState.player2?.displayName ?? meta.p2Label;
      headline = `${winnerName} chiến thắng!`;
    }
  }

  return (
    <div className="game-result-backdrop" role="dialog" aria-modal="true" aria-labelledby="game-result-title">
      <motion.div
        className={`game-result-card game-result-card--${tone}`}
        initial={{ scale: 0.9, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      >
        <div className="game-result-icon" aria-hidden="true">
          {tone === 'win' ? (
            <Trophy size={26} strokeWidth={2} />
          ) : tone === 'loss' ? (
            <Flag size={24} strokeWidth={2} />
          ) : (
            <Scale size={25} strokeWidth={2} />
          )}
        </div>
        <h2 id="game-result-title">{headline}</h2>
        <p className="game-result-reason">{reasonLabel}</p>

        <div className="game-result-scores">
          <div className={gameState.winner === 'P1' ? 'is-winner' : ''}>
            <span>{gameState.player1?.displayName ?? meta.p1Label}</span>
            <strong>{gameState.scoreP1}</strong>
          </div>
          <div>
            <span>Hòa</span>
            <strong>{gameState.draws}</strong>
          </div>
          <div className={gameState.winner === 'P2' ? 'is-winner' : ''}>
            <span>{gameState.player2?.displayName ?? meta.p2Label}</span>
            <strong>{gameState.scoreP2}</strong>
          </div>
        </div>

        <div className="game-result-actions">
          {mySeat && (
            <button
              type="button"
              className={`caro-primary-btn${mySeat.rematchRequested ? ' is-ready' : ''}`}
              onClick={onRematch}
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>
                {mySeat.rematchRequested ? `Đã mời chơi lại (${rematchCount}/2)` : 'Chơi lại'}
              </span>
            </button>
          )}
          <div className="game-result-subactions">
            <button type="button" className="caro-ghost-btn" onClick={onDismiss}>
              <Eye size={15} aria-hidden="true" />
              <span>Xem bàn cờ</span>
            </button>
            <button type="button" className="caro-ghost-btn" onClick={onLeave}>
              <LogOut size={15} aria-hidden="true" />
              <span>Rời bàn</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
