import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Delete, Lock, Send, Shuffle } from 'lucide-react';
import { playKeyClick } from '../engine/gameSound';
import type { GameBoardProps } from './boardTypes';

type GuessEntry = {
  turn: number;
  code: string;
  bulls: number;
  cows: number;
};

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export function BullsAndCowsBoard({ gameState, mySlot, canAct, soundEnabled, onAction }: GameBoardProps) {
  const [digits, setDigits] = useState<string[]>([]);
  const state = gameState.state;
  const phase = typeof state.phase === 'string' ? state.phase : 'SETUP';
  const maxTurns = typeof state.maxTurns === 'number' ? state.maxTurns : 10;
  const myReady = mySlot === 'P1' ? Boolean(state.p1Ready) : mySlot === 'P2' ? Boolean(state.p2Ready) : false;
  const mySecret = typeof state.mySecret === 'string' ? state.mySecret : null;
  const secretP1 = typeof state.secretP1 === 'string' ? state.secretP1 : null;
  const secretP2 = typeof state.secretP2 === 'string' ? state.secretP2 : null;
  const guessesP1 = Array.isArray(state.guessesP1) ? (state.guessesP1 as GuessEntry[]) : [];
  const guessesP2 = Array.isArray(state.guessesP2) ? (state.guessesP2 as GuessEntry[]) : [];

  const showSetupKeypad = phase === 'SETUP' && Boolean(mySlot) && !myReady;
  const showGuessKeypad = phase === 'GUESSING' && Boolean(mySlot);
  const keypadActive = showSetupKeypad || (showGuessKeypad && canAct);

  const pushDigit = useCallback((d: string) => {
    setDigits((prev) => {
      if (prev.length >= 4 || prev.includes(d)) return prev;
      playKeyClick(soundEnabled);
      return [...prev, d];
    });
  }, [soundEnabled]);

  const popDigit = useCallback(() => {
    setDigits((prev) => {
      if (prev.length === 0) return prev;
      playKeyClick(soundEnabled);
      return prev.slice(0, -1);
    });
  }, [soundEnabled]);

  const submitDigits = useCallback(() => {
    if (digits.length !== 4) return;
    const code = digits.join('');
    if (phase === 'SETUP') {
      if (onAction('SET_SECRET', { code })) {
        playKeyClick(soundEnabled);
        setDigits([]);
      }
    } else if (phase === 'GUESSING' && canAct) {
      if (onAction('GUESS', { code })) {
        playKeyClick(soundEnabled);
        setDigits([]);
      }
    }
  }, [digits, phase, canAct, onAction, soundEnabled]);

  useEffect(() => {
    if (!keypadActive) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popDigit();
      } else if (e.key === 'Enter' && digits.length === 4) {
        e.preventDefault();
        submitDigits();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keypadActive, digits.length, pushDigit, popDigit, submitDigits]);

  function renderGuessColumn(title: string, entries: GuessEntry[], revealedSecret: string | null) {
    return (
      <div className="bc-col">
        <div className="bc-col-head">
          <h3>{title}</h3>
          <span>{entries.length}/{maxTurns}</span>
        </div>
        {revealedSecret && (
          <div className="bc-secret-reveal">Mã bí mật: <strong>{revealedSecret}</strong></div>
        )}
        <ul className="bc-guess-list">
          {entries.length === 0 ? (
            <li className="bc-empty">Chưa có lượt đoán nào</li>
          ) : (
            entries.map((g) => {
              const emptySockets = Math.max(0, 4 - g.bulls - g.cows);
              return (
                <li key={g.turn} className="bc-guess-row">
                  <span className="bc-turn-num">#{g.turn}</span>
                  <div className="bc-code-tiles">
                    {g.code.split('').map((ch, idx) => (
                      <span key={idx} className="bc-code-tile">{ch}</span>
                    ))}
                  </div>
                  <span className="bc-pegs" title={`${g.bulls} Bull, ${g.cows} Cow`}>
                    {Array.from({ length: g.bulls }, (_, i) => (
                      <i key={`b-${i}`} className="bc-peg bc-peg--bull" />
                    ))}
                    {Array.from({ length: g.cows }, (_, i) => (
                      <i key={`c-${i}`} className="bc-peg bc-peg--cow" />
                    ))}
                    {Array.from({ length: emptySockets }, (_, i) => (
                      <i key={`e-${i}`} className="bc-peg bc-peg--empty" />
                    ))}
                    <small>{g.bulls}B · {g.cows}C</small>
                  </span>
                </li>
              );
            })
          )}
        </ul>
      </div>
    );
  }

  return (
    <div className="bc-wrap">
      {mySecret && (
        <div className="bc-my-secret">
          <Lock size={14} aria-hidden="true" />
          <span>Mã bí mật của bạn: <strong>{mySecret}</strong></span>
        </div>
      )}

      {phase === 'SETUP' && mySlot && myReady && (
        <div className="bc-waiting-card">
          Bạn đã khóa mã bí mật. Đang chờ đối thủ hoàn tất thiết lập…
        </div>
      )}

      {(showSetupKeypad || showGuessKeypad) && (
        <div className="bc-input-panel">
          <p className="bc-input-hint">
            {showSetupKeypad
              ? 'Chọn 4 chữ số khác nhau làm mật mã bí mật của bạn'
              : canAct
                ? 'Đến lượt bạn: nhập hoặc gõ phím 4 chữ số để giải mã'
                : 'Đang chờ đối thủ đoán…'}
          </p>

          <div className="bc-slots" aria-live="polite">
            {[0, 1, 2, 3].map((idx) => {
              const filled = Boolean(digits[idx]);
              const active = keypadActive && idx === digits.length;
              return (
                <motion.span
                  key={`${idx}-${digits[idx] ?? 'empty'}`}
                  initial={filled ? { scale: 0.85, y: 4 } : false}
                  animate={{ scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                  className={`bc-slot${filled ? ' is-filled' : ''}${active ? ' is-cursor' : ''}`}
                >
                  {digits[idx] ?? '•'}
                </motion.span>
              );
            })}
          </div>

          <div className="bc-keypad">
            {DIGITS.map((d) => {
              const used = digits.includes(d);
              const disabled = used || digits.length >= 4 || (showGuessKeypad && !canAct);
              return (
                <button
                  key={d}
                  type="button"
                  className={`bc-key${used ? ' is-used' : ''}`}
                  disabled={disabled}
                  onClick={() => pushDigit(d)}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="bc-keypad-actions">
            <button
              type="button"
              className="caro-ghost-btn"
              disabled={digits.length === 0}
              onClick={popDigit}
            >
              <Delete size={15} aria-hidden="true" />
              <span>Xóa</span>
            </button>
            {showSetupKeypad && (
              <button
                type="button"
                className="caro-ghost-btn"
                onClick={() => {
                  playKeyClick(soundEnabled);
                  onAction('AUTO_SECRET', {});
                }}
              >
                <Shuffle size={15} aria-hidden="true" />
                <span>Ngẫu nhiên</span>
              </button>
            )}
            <button
              type="button"
              className="caro-primary-btn"
              disabled={digits.length !== 4 || (showGuessKeypad && !canAct)}
              onClick={submitDigits}
            >
              <Send size={15} aria-hidden="true" />
              <span>{showSetupKeypad ? 'Khóa mã' : 'Đoán'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="bc-columns">
        {renderGuessColumn(gameState.player1?.displayName ?? 'Người chơi 1', guessesP1, secretP1)}
        {renderGuessColumn(gameState.player2?.displayName ?? 'Người chơi 2', guessesP2, secretP2)}
      </div>
    </div>
  );
}
