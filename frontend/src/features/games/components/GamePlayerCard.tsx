import { motion } from 'motion/react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import type { GameSeatInfo, PlayerSlot } from '../engine/gameTypes';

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
}) {
  const progressPct = isActiveTurn && remainingSec !== null
    ? Math.max(0, Math.min(100, (remainingSec / Math.max(1, totalSec)) * 100))
    : 0;
  const lowTime = isActiveTurn && remainingSec !== null && remainingSec <= 5;
  const markClass = slot === 'P1' ? 'X' : 'O';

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
              </strong>
              <span>
                {!seat.connected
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
            {canTakeSeat && (
              <button type="button" className="caro-mini-btn" onClick={onTakeSeat}>
                Ngồi ghế {badge}
              </button>
            )}
          </div>
        )}
      </div>

      {isActiveTurn && (
        <div className="caro-turn-bar" aria-hidden="true">
          <div className="caro-turn-bar-fill" style={{ width: `${progressPct}%` }} />
        </div>
      )}
    </div>
  );
}
