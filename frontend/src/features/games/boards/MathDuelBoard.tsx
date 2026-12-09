import { useEffect, useMemo } from 'react';
import type { GameBoardProps } from './boardTypes';

export function MathDuelBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
  const state = gameState.state;
  const questionNumber = typeof state.questionNumber === 'number' ? state.questionNumber : 1;
  const totalQuestions = typeof state.totalQuestions === 'number' ? state.totalQuestions : 10;
  const phase = typeof state.phase === 'string' ? state.phase : 'QUESTION';
  const prompt = typeof state.prompt === 'string' ? state.prompt : '';
  const options = useMemo(
    () => (Array.isArray(state.options) ? (state.options as number[]) : []),
    [state.options],
  );
  const correctIndex = typeof state.correctIndex === 'number' ? state.correctIndex : null;
  const myChoice = typeof state.myChoice === 'number' ? state.myChoice : null;
  const lastRoundWinner = typeof state.lastRoundWinner === 'string' ? state.lastRoundWinner : null;

  const canAnswer = canAct && Boolean(mySlot) && phase === 'QUESTION' && myChoice === null;

  useEffect(() => {
    if (!canAnswer) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < 4 && options[idx] !== undefined) {
        onAction('ANSWER', { optionIndex: idx });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canAnswer, options, onAction]);

  return (
    <div className="md-wrap">
      <div className="md-progress-row">
        <span>Câu {questionNumber}/{totalQuestions}</span>
        <span>Chạm 6 điểm thắng ngay</span>
      </div>
      <div className="md-progress-bar" aria-hidden="true">
        <div className="md-progress-fill" style={{ width: `${(questionNumber / totalQuestions) * 100}%` }} />
      </div>

      <div className="md-question-card">
        <strong className="md-prompt">{prompt}</strong>
        {phase === 'QUESTION' && myChoice !== null && (
          <p className="md-wait-note">Bạn đã chọn — đang chờ kết quả câu hỏi…</p>
        )}
        {phase !== 'QUESTION' && (
          <p className="md-result-note">
            {lastRoundWinner === mySlot
              ? 'Chính xác! +1 điểm cho bạn'
              : lastRoundWinner
                ? 'Đối thủ đã trả lời đúng trước'
                : 'Không bên nào trả lời đúng câu này'}
          </p>
        )}
      </div>

      <div className="md-options-grid">
        {options.map((opt, idx) => {
          const isPicked = myChoice === idx;
          const isCorrect = correctIndex === idx;
          const isWrongPicked = correctIndex !== null && isPicked && !isCorrect;
          return (
            <button
              key={idx}
              type="button"
              className={`md-opt-btn${isPicked ? ' is-picked' : ''}${isCorrect ? ' is-correct' : ''}${isWrongPicked ? ' is-wrong' : ''}`}
              disabled={!canAnswer}
              onClick={() => {
                if (canAnswer) onAction('ANSWER', { optionIndex: idx });
              }}
            >
              <span className="md-opt-key">{idx + 1}</span>
              <strong>{opt}</strong>
            </button>
          );
        })}
      </div>
    </div>
  );
}
