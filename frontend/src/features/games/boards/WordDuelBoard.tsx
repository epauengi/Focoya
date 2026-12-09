import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Delete, Eye, Sparkles } from 'lucide-react';
import { playErrorCue, playFlip, playKeyClick, playSuccess } from '../engine/gameSound';
import type { GameBoardProps } from './boardTypes';

type WordGuessDto = {
  word: string;
  statuses: number[];
};

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const STATUS_CLASS: Record<number, string> = {
  0: 'is-absent',
  1: 'is-present',
  2: 'is-correct',
};

export function WordDuelBoard({ gameState, mySlot, canAct, soundEnabled, onAction }: GameBoardProps) {
  const [draft, setDraft] = useState('');
  const [shakeRow, setShakeRow] = useState(false);

  const state = gameState.state;
  const wordLength = typeof state.wordLength === 'number' ? state.wordLength : 5;
  const maxAttempts = typeof state.maxAttempts === 'number' ? state.maxAttempts : 6;
  const myGuesses = useMemo(
    () => (Array.isArray(state.myGuesses) ? (state.myGuesses as WordGuessDto[]) : []),
    [state.myGuesses],
  );
  const oppPatterns = useMemo(
    () => (Array.isArray(state.oppPatterns) ? (state.oppPatterns as number[][]) : []),
    [state.oppPatterns],
  );
  const p1Patterns = useMemo(
    () => (Array.isArray(state.p1Patterns) ? (state.p1Patterns as number[][]) : []),
    [state.p1Patterns],
  );
  const p2Patterns = useMemo(
    () => (Array.isArray(state.p2Patterns) ? (state.p2Patterns as number[][]) : []),
    [state.p2Patterns],
  );
  const revealedWord = typeof state.revealedWord === 'string' ? state.revealedWord : null;
  const finished = Boolean(state.finished);

  const canType = canAct && Boolean(mySlot) && !finished && myGuesses.length < maxAttempts;

  const prevGuessCountRef = useRef<number>(myGuesses.length);
  useEffect(() => {
    if (myGuesses.length > prevGuessCountRef.current) {
      const latest = myGuesses[myGuesses.length - 1];
      if (latest && latest.statuses.every((s) => s === 2)) {
        playSuccess(soundEnabled);
      } else {
        playFlip(soundEnabled);
      }
    }
    prevGuessCountRef.current = myGuesses.length;
  }, [myGuesses, soundEnabled]);

  const keyStatuses = useMemo(() => {
    const map = new Map<string, number>();
    for (const guess of myGuesses) {
      guess.word.split('').forEach((ch, idx) => {
        const st = guess.statuses[idx] ?? 0;
        const prev = map.get(ch);
        if (prev === undefined || st > prev) {
          map.set(ch, st);
        }
      });
    }
    return map;
  }, [myGuesses]);

  const triggerShake = useCallback(() => {
    playErrorCue(soundEnabled);
    setShakeRow(true);
    setTimeout(() => setShakeRow(false), 340);
  }, [soundEnabled]);

  const handleKeyInput = useCallback((key: string) => {
    if (!canType) return;
    if (key === 'BACK') {
      setDraft((prev) => {
        if (!prev) return prev;
        playKeyClick(soundEnabled);
        return prev.slice(0, -1);
      });
      return;
    }
    if (key === 'ENTER') {
      if (draft.length !== wordLength) {
        triggerShake();
        return;
      }
      if (onAction('GUESS', { word: draft })) {
        setDraft('');
      }
      return;
    }
    if (/^[A-Z]$/.test(key)) {
      setDraft((prev) => {
        if (prev.length >= wordLength) return prev;
        playKeyClick(soundEnabled);
        return prev + key;
      });
    }
  }, [canType, draft, wordLength, onAction, soundEnabled, triggerShake]);

  useEffect(() => {
    if (!canType) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('BACK');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleKeyInput(e.key.toUpperCase());
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canType, handleKeyInput]);

  function renderPatternRadar(title: string, patterns: number[][]) {
    return (
      <div className="wd-radar-card">
        <div className="wd-radar-head">
          <span>{title}</span>
          <strong>{patterns.length}/{maxAttempts}</strong>
        </div>
        <div className="wd-radar-rows" aria-hidden="true">
          {Array.from({ length: maxAttempts }, (_, r) => {
            const row = patterns[r];
            return (
              <div key={r} className="wd-radar-row">
                {Array.from({ length: wordLength }, (__, c) => {
                  const st = row ? row[c] : -1;
                  return (
                    <span
                      key={c}
                      className={`wd-radar-pip${st >= 0 ? ` ${STATUS_CLASS[st] ?? ''}` : ''}`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="wd-wrap">
      {revealedWord && (
        <div className="wd-revealed-banner" role="status">
          <Sparkles size={15} aria-hidden="true" />
          <span>Từ bí mật: <strong>{revealedWord}</strong></span>
        </div>
      )}

      <div className="wd-arena-grid">
        {mySlot ? (
          <div className="wd-board" role="grid" aria-label="Bảng đoán từ 5 chữ cái">
            {Array.from({ length: maxAttempts }, (_, r) => {
              const submitted = myGuesses[r];
              const isCurrent = r === myGuesses.length && !finished;
              const letters = submitted
                ? submitted.word.split('')
                : isCurrent
                  ? draft.padEnd(wordLength, ' ').split('')
                  : Array<string>(wordLength).fill('');

              return (
                <motion.div
                  key={r}
                  className="wd-row"
                  animate={isCurrent && shakeRow ? { x: [0, -7, 7, -5, 5, 0] } : { x: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {letters.map((ch, c) => {
                    const cleanCh = ch === ' ' ? '' : ch;
                    const st = submitted ? submitted.statuses[c] : -1;
                    return (
                      <motion.div
                        key={c}
                        initial={submitted ? { rotateX: 90, opacity: 0.7 } : cleanCh ? { scale: 1.12 } : false}
                        animate={{ rotateX: 0, scale: 1, opacity: 1 }}
                        transition={{
                          duration: submitted ? 0.28 : 0.12,
                          delay: submitted ? c * 0.06 : 0,
                        }}
                        className={`wd-tile${cleanCh ? ' is-filled' : ''}${st >= 0 ? ` ${STATUS_CLASS[st] ?? ''}` : ''}`}
                      >
                        {cleanCh}
                      </motion.div>
                    );
                  })}
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="wd-spectator-note">
            <Eye size={18} aria-hidden="true" />
            <span>Bạn đang theo dõi chế độ khán giả (ẩn chữ cái hai bên để đảm bảo công bằng).</span>
          </div>
        )}

        <div className="wd-radar-col">
          {mySlot ? (
            renderPatternRadar('Tiến độ đối thủ', oppPatterns)
          ) : (
            <>
              {renderPatternRadar(gameState.player1?.displayName ?? 'Người chơi 1', p1Patterns)}
              {renderPatternRadar(gameState.player2?.displayName ?? 'Người chơi 2', p2Patterns)}
            </>
          )}
        </div>
      </div>

      {mySlot && (
        <div className="wd-keyboard" role="group" aria-label="Bàn phím chữ cái">
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="wd-kb-row">
              {row.map((key) => {
                const st = keyStatuses.get(key);
                const isWide = key === 'ENTER' || key === 'BACK';
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!canType}
                    className={`wd-kb-key${isWide ? ' is-wide' : ''}${st !== undefined ? ` ${STATUS_CLASS[st] ?? ''}` : ''}`}
                    aria-label={key === 'BACK' ? 'Xóa chữ cái' : key === 'ENTER' ? 'Gửi từ đoán' : key}
                    onClick={() => handleKeyInput(key)}
                  >
                    {key === 'BACK' ? <Delete size={16} aria-hidden="true" /> : key === 'ENTER' ? 'GỬI' : key}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
