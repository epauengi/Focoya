import { motion } from 'motion/react';
import { Eye, Flag, LogOut, RotateCcw, Scale, Trophy } from 'lucide-react';
import { CharacterAvatarImage } from '../../character/CharacterAvatarImage';
import { decodeCharacterAvatarKey, makePresetAppearance } from '../../character/characterModel';
import { WIN_REASON_LABELS, type GameMeta } from '../engine/gameCatalog';
import { slotsForMaxPlayers, type GameStateEvent, type PlayerSlot } from '../engine/gameTypes';

const WEREWOLF_ROLE_LABELS: Record<string, string> = {
  WOLF: 'Ma Sói',
  SEER: 'Tiên Tri',
  GUARD: 'Bảo Vệ',
  HUNTER: 'Thợ Săn',
  VILLAGER: 'Dân Làng',
};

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
  const roomSlots = slotsForMaxPlayers(gameState.maxPlayers);
  const occupiedSlots = roomSlots.filter((s) => Boolean(gameState.seats[s]));
  const isMulti = gameState.maxPlayers > 2;
  const mySeat = mySlot ? gameState.seats[mySlot] : null;
  const rematchCount = occupiedSlots.filter((s) => gameState.seats[s]?.rematchRequested).length;
  const rematchNeeded = Math.max(2, occupiedSlots.length);
  const reasonLabel = gameState.winReason ? WIN_REASON_LABELS[gameState.winReason] : '';

  const slotLabel = (slot: PlayerSlot) => {
    const seat = gameState.seats[slot];
    if (seat) return seat.displayName;
    if (slot === 'P1') return meta.p1Label;
    if (slot === 'P2') return meta.p2Label;
    return `Người chơi ${slot.slice(1)}`;
  };

  const winnerSeat = gameState.winner ? gameState.seats[gameState.winner] : null;
  const soloArenaWinnerFighterCode = (() => {
    if (gameState.gameType !== 'solo-arena' || !gameState.winner) return null;
    const fighters = gameState.state.fighters;
    if (!fighters || typeof fighters !== 'object' || Array.isArray(fighters)) return null;
    const entry = (fighters as Record<string, unknown>)[gameState.winner];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    const code = (entry as Record<string, unknown>).fighterCode;
    return typeof code === 'string' && code.startsWith('skin_') ? code : null;
  })();
  const winnerAppearance = soloArenaWinnerFighterCode
    ? makePresetAppearance(soloArenaWinnerFighterCode)
    : (decodeCharacterAvatarKey(winnerSeat?.avatarKey) ?? makePresetAppearance('skin_doraemon'));
  const isWerewolf = gameState.gameType === 'werewolf';
  const winnerFaction = isWerewolf && typeof gameState.state.winnerFaction === 'string'
    ? gameState.state.winnerFaction
    : null;
  const revealedRoles = isWerewolf && gameState.state.revealedRoles && typeof gameState.state.revealedRoles === 'object'
    ? (gameState.state.revealedRoles as Record<string, string>)
    : null;

  let tone: 'win' | 'loss' | 'draw' = 'draw';
  let headline = 'Ván đấu hòa!';

  if (winnerFaction) {
    headline = winnerFaction === 'WOLF' ? 'Phe Ma Sói chiến thắng!' : 'Phe Dân Làng chiến thắng!';
    const myRole = typeof gameState.state.myRole === 'string' ? gameState.state.myRole : null;
    if (myRole) {
      const myWon = (winnerFaction === 'WOLF' && myRole === 'WOLF') || (winnerFaction === 'VILLAGE' && myRole !== 'WOLF');
      tone = myWon ? 'win' : 'loss';
    } else {
      tone = 'win';
    }
  } else if (gameState.winner) {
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
      headline = `${slotLabel(gameState.winner)} chiến thắng!`;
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
        {winnerSeat ? (
          <div className="game-result-hero" aria-hidden="true">
            <span className="game-result-hero-halo" />
            <CharacterAvatarImage
              appearance={winnerAppearance}
              variant="full"
              pose="BREAK"
              className="game-result-hero-avatar"
              alt={winnerSeat.displayName}
            />
            <span className="game-result-hero-badge">
              {tone === 'win' ? <Trophy size={16} /> : tone === 'loss' ? <Flag size={15} /> : <Scale size={15} />}
            </span>
          </div>
        ) : (
          <div className="game-result-icon" aria-hidden="true">
            {tone === 'win' ? (
              <Trophy size={26} strokeWidth={2} />
            ) : tone === 'loss' ? (
              <Flag size={24} strokeWidth={2} />
            ) : (
              <Scale size={25} strokeWidth={2} />
            )}
          </div>
        )}
        <h2 id="game-result-title">{headline}</h2>
        <p className="game-result-reason">{reasonLabel}</p>

        {revealedRoles && (
          <div className="game-result-roles">
            {occupiedSlots.map((slot) => {
              const role = revealedRoles[slot] ?? '';
              return (
                <div key={slot} className={`game-role-pill${role === 'WOLF' ? ' is-wolf' : ''}`}>
                  <span>{slotLabel(slot)}</span>
                  <strong>{WEREWOLF_ROLE_LABELS[role] ?? role}</strong>
                </div>
              );
            })}
          </div>
        )}

        <div
          className="game-result-scores"
          style={isMulti ? { gridTemplateColumns: `repeat(${Math.max(2, occupiedSlots.length)}, minmax(0, 1fr))` } : undefined}
        >
          {isMulti ? (
            occupiedSlots.map((slot) => (
              <div key={slot} className={gameState.winner === slot ? 'is-winner' : ''}>
                <span>{slotLabel(slot)}</span>
                <strong>{gameState.scores[slot] ?? 0}</strong>
              </div>
            ))
          ) : (
            <>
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
            </>
          )}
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
                {mySeat.rematchRequested ? `Đã mời chơi lại (${rematchCount}/${rematchNeeded})` : 'Chơi lại'}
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
