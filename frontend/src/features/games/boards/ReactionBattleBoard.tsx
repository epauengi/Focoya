import { useEffect } from 'react';
import { Zap } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

type RoundSummary = {
  round: number;
  winnerSlot: string | null;
  note: string;
  reactionMs: number | null;
};

export function ReactionBattleBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const phase = typeof state.phase === 'string' ? state.phase : 'WAITING';
  const round = typeof state.round === 'number' ? state.round : 1;
  const maxRounds = typeof state.maxRounds === 'number' ? state.maxRounds : 5;
  const lastRoundWinner = typeof state.lastRoundWinner === 'string' ? state.lastRoundWinner : null;
  const lastRoundNote = typeof state.lastRoundNote === 'string' ? state.lastRoundNote : null;
  const lastReactionMs = typeof state.lastReactionMs === 'number' ? state.lastReactionMs : null;
  const history = Array.isArray(state.history) ? (state.history as RoundSummary[]) : [];

  const interactive = canAct && Boolean(mySlot) && (phase === 'WAITING' || phase === 'GO');

  useEffect(() => {
    if (!interactive) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        onAction('REACT', {});
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [interactive, onAction]);

  let padLabel = 'Chờ tín hiệu xanh…';
  let padSub = 'Đừng bấm khi đèn đang chờ';
  if (phase === 'GO') {
    padLabel = 'NHẤN NGAY!';
    padSub = 'Nhấn nút này hoặc phím Space';
  } else if (phase === 'ROUND_RESULT' || phase === 'FINISHED') {
    if (lastRoundNote === 'FALSE_START') {
      padLabel = lastRoundWinner === mySlot ? 'Đối thủ bấm sớm! (+1 điểm)' : 'Bạn bấm sớm! Mất hiệp này';
    } else if (lastRoundNote === 'FASTEST') {
      padLabel = lastRoundWinner === mySlot ? 'Nhanh hơn đối thủ!' : 'Đối thủ nhanh hơn';
    } else {
      padLabel = 'Hết thời gian hiệp';
    }
    padSub = lastReactionMs !== null ? `Phản xạ: ${lastReactionMs} ms` : 'Chuẩn bị hiệp tiếp theo…';
  }

  return (
    <div className="rx-wrap">
      <div className="rx-header">
        <span>Hiệp {round}/{maxRounds} (Chạm 3 thắng)</span>
        <div className="rx-dots" aria-label="Tiến độ các hiệp">
          {Array.from({ length: maxRounds }, (_, i) => {
            const entry = history[i];
            const cls = !entry
              ? ''
              : entry.winnerSlot === 'P1'
                ? ' is-p1'
                : entry.winnerSlot === 'P2'
                  ? ' is-p2'
                  : ' is-draw';
            return <span key={i} className={`rx-dot${cls}`} />;
          })}
        </div>
      </div>

      <button
        type="button"
        className={`rx-pad rx-pad--${phase.toLowerCase()}`}
        disabled={!interactive}
        onClick={() => {
          if (interactive) onAction('REACT', {});
        }}
      >
        <Zap size={38} strokeWidth={2.2} aria-hidden="true" />
        <strong>{padLabel}</strong>
        <span>{padSub}</span>
      </button>

      {history.length > 0 && (
        <ul className="rx-history">
          {history.map((item) => (
            <li key={item.round}>
              <span>Hiệp {item.round}</span>
              <span>
                {item.winnerSlot
                  ? `${item.winnerSlot === mySlot ? 'Bạn thắng' : item.winnerSlot}`
                  : 'Hòa'}
                {item.reactionMs !== null ? ` · ${item.reactionMs} ms` : item.note === 'FALSE_START' ? ' · Bấm sớm' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
