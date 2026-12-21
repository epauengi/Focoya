import { motion } from 'motion/react';
import { Bot, X } from 'lucide-react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import { BOT_DIFFICULTY_LABELS, type BotDifficulty, type GameSeatInfo, type PlayerSlot } from '../engine/gameTypes';

export function GamePlayerCard({
  slot,
  badge,
  seat,
  isSelf,
  isActiveTurn,
  remainingSec,
  totalSec,
  isHost,
  canTakeSeat,
  inMatchScore,
  onTakeSeat,
  canManageBots = false,
  onAddBot,
  onRemoveBot,
}: {
  slot: PlayerSlot;
  badge: string;
  seat: GameSeatInfo | null;
  isSelf: boolean;
  isActiveTurn: boolean;
  remainingSec: number | null;
  totalSec: number;
  isHost: boolean;
  canTakeSeat: boolean;
  inMatchScore: number | null;
  onTakeSeat: () => void;
  canManageBots?: boolean;
  onAddBot?: (difficulty: BotDifficulty) => void;
  onRemoveBot?: () => void;
}) {
  const progressPct = isActiveTurn && remainingSec !== null
    ? Math.max(0, Math.min(100, (remainingSec / Math.max(1, totalSec)) * 100))
    : 0;
  const lowTime = isActiveTurn && remainingSec !== null && remainingSec <= 5;
  const markClass = slot === 'P1' ? 'X' : slot === 'P2' ? 'O' : slot;

  return (
    <div
      data-slot={slot}
      className={`caro-seat-card${isActiveTurn ? ' is-turn' : ''}${lowTime ? ' is-low-time' : ''}`}
    >
      <div className="caro-seat-top">
        <span className={`caro-seat-mark caro-seat-mark--${markClass}`}>{badge}</span>
        {seat ? (
          <>
            <ProfileAvatar className="caro-seat-avatar" avatarKey={seat.avatarKey} displayName={seat.displayName} />
            <div className="caro-seat-identity">
              <strong>
                <span className="caro-seat-name">{seat.displayName}</span>
                {isSelf && <em className="caro-self-tag">Bạn</em>}
                {seat.bot && (
                  <em className="caro-bot-badge">
                    <Bot size={10} aria-hidden="true" />
                    {seat.botDifficulty ? BOT_DIFFICULTY_LABELS[seat.botDifficulty] : 'BOT'}
                  </em>
                )}
              </strong>
              <span>
                {seat.bot
                  ? (isActiveTurn ? `Bot đang tính · ${remainingSec ?? totalSec}s` : 'Sẵn sàng tự động')
                  : !seat.connected
                    ? 'Mất kết nối (15s)...'
                    : isActiveTurn
                      ? `Đang hành động · ${remainingSec ?? totalSec}s`
                      : seat.ready
                        ? 'Đã sẵn sàng'
                        : isHost
                          ? 'Chủ bàn'
                          : 'Đang chờ'}
              </span>
            </div>
            {inMatchScore !== null && (
              <motion.span
                key={inMatchScore}
                initial={{ scale: 1.28, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                className="game-seat-live-score"
                title="Điểm trong ván"
              >
                {inMatchScore}
              </motion.span>
            )}
          </>
        ) : (
          <div className="caro-seat-empty">
            <span>Ghế {badge} đang trống</span>
            <div className="caro-seat-empty-actions">
              {canTakeSeat && (
                <button type="button" className="caro-mini-btn" onClick={onTakeSeat}>
                  Ngồi ghế {badge}
                </button>
              )}
              {canManageBots && onAddBot && (
                <button
                  type="button"
                  className="caro-mini-btn caro-mini-btn--bot"
                  onClick={() => onAddBot('MEDIUM')}
                >
                  <Bot size={12} aria-hidden="true" />
                  <span>+ Bot</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {seat?.bot && canManageBots && onAddBot && onRemoveBot && (
        <div className="caro-bot-controls" role="group" aria-label={`Cài đặt Bot ghế ${badge}`}>
          {(['EASY', 'MEDIUM', 'HARD'] as BotDifficulty[]).map((diff) => (
            <button
              key={diff}
              type="button"
              className={`caro-bot-diff-btn${seat.botDifficulty === diff ? ' is-active' : ''}`}
              aria-pressed={seat.botDifficulty === diff}
              onClick={() => onAddBot(diff)}
            >
              {BOT_DIFFICULTY_LABELS[diff]}
            </button>
          ))}
          <button
            type="button"
            className="caro-bot-remove-btn"
            aria-label={`Gỡ Bot ghế ${badge}`}
            onClick={onRemoveBot}
          >
            <X size={13} aria-hidden="true" />
            <span>Gỡ</span>
          </button>
        </div>
      )}

      {isActiveTurn && (
        <div className="caro-turn-bar" aria-hidden="true">
          <div className="caro-turn-bar-fill" style={{ width: `${progressPct}%` }} />
        </div>
      )}
    </div>
  );
}
