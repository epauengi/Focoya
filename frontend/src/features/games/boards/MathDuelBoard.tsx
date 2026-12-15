import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { playErrorCue, playSuccess } from '../engine/gameSound';
import type { GameBoardProps } from './boardTypes';

export function MathDuelBoard({ gameState, mySlot, canAct, soundEnabled, onAction }: GameBoardProps) {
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

  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevPhaseRef.current;
    if (prev === 'QUESTION' && phase !== 'QUESTION') {
      if (lastRoundWinner && lastRoundWinner === mySlot) {
        playSuccess(soundEnabled);
      } else if (myChoice !== null && correctIndex !== null && myChoice !== correctIndex) {
        playErrorCue(soundEnabled);
      }
    }
    prevPhaseRef.current = phase;
  }, [phase, lastRoundWinner, mySlot, myChoice, correctIndex, soundEnabled]);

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
        <span>Chạm 6 điểm thắng ngay ({gameState.inMatchScoreP1} : {gameState.inMatchScoreP2})</span>
      </div>

      <div className="md-pips" aria-hidden="true">
        {Array.from({ length: totalQuestions }, (_, idx) => {
          const step = idx + 1;
          const statusCls = step < questionNumber ? ' is-past' : step === questionNumber ? ' is-current' : '';
          return <span key={step} className={`md-pip${statusCls}`} />;
        })}
      </div>

      <div className="md-question-card">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${questionNumber}-${prompt}`}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <strong className="md-prompt">{prompt}</strong>
          </motion.div>
        </AnimatePresence>

        {phase === 'QUESTION' && myChoice !== null && (
          <p className="md-wait-note">Bạn đã chọn, đang chờ kết quả câu hỏi…</p>
        )}
        {phase !== 'QUESTION' && (
          <p className={`md-result-note${lastRoundWinner === mySlot ? ' is-win' : ''}`}>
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
            <motion.button
              key={idx}
              type="button"
              animate={isWrongPicked ? { x: [0, -6, 6, -4, 4, 0] } : isCorrect ? { scale: [1, 1.04, 1] } : { x: 0 }}
              transition={{ duration: 0.26 }}
              whileTap={canAnswer ? { y: 2, scale: 0.97 } : undefined}
              className={`md-opt-btn${isPicked ? ' is-picked' : ''}${isCorrect ? ' is-correct' : ''}${isWrongPicked ? ' is-wrong' : ''}`}
              disabled={!canAnswer}
              onClick={() => {
                if (canAnswer) onAction('ANSWER', { optionIndex: idx });
              }}
            >
              <span className="md-opt-key">{idx + 1}</span>
              <strong>{opt}</strong>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
