import { useState } from 'react';
import { Delete, Lock, Send, Shuffle } from 'lucide-react';
import type { GameBoardProps } from './boardTypes';

type GuessEntry = {
  turn: number;
  code: string;
  bulls: number;
  cows: number;
};

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export function BullsAndCowsBoard({ gameState, mySlot, canAct, onAction }: GameBoardProps) {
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

  function pushDigit(d: string) {
    if (digits.length >= 4 || digits.includes(d)) return;
    setDigits((prev) => [...prev, d]);
  }

  function submitDigits() {
    if (digits.length !== 4) return;
    const code = digits.join('');
    if (phase === 'SETUP') {
      if (onAction('SET_SECRET', { code })) {
        setDigits([]);
      }
    } else if (phase === 'GUESSING' && canAct) {
      if (onAction('GUESS', { code })) {
        setDigits([]);
      }
    }
  }

  const showSetupKeypad = phase === 'SETUP' && Boolean(mySlot) && !myReady;
  const showGuessKeypad = phase === 'GUESSING' && Boolean(mySlot);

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
            entries.map((g) => (
              <li key={g.turn} className="bc-guess-row">
                <span className="bc-turn-num">#{g.turn}</span>
                <strong className="bc-code">{g.code}</strong>
                <span className="bc-pegs" title={`${g.bulls} Bull, ${g.cows} Cow`}>
                  {Array.from({ length: g.bulls }, (_, i) => (
                    <i key={`b-${i}`} className="bc-peg bc-peg--bull" />
                  ))}
                  {Array.from({ length: g.cows }, (_, i) => (
                    <i key={`c-${i}`} className="bc-peg bc-peg--cow" />
                  ))}
                  <small>{g.bulls}B · {g.cows}C</small>
                </span>
              </li>
            ))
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
                ? 'Đến lượt bạn — đoán mã 4 chữ số của đối thủ'
                : 'Đang chờ đối thủ đoán…'}
          </p>

          <div className="bc-slots" aria-live="polite">
            {[0, 1, 2, 3].map((idx) => (
              <span key={idx} className={`bc-slot${digits[idx] ? ' is-filled' : ''}`}>
                {digits[idx] ?? '•'}
              </span>
            ))}
          </div>

          <div className="bc-keypad">
            {DIGITS.map((d) => {
              const disabled = digits.includes(d) || digits.length >= 4 || (showGuessKeypad && !canAct);
              return (
                <button
                  key={d}
                  type="button"
                  className="bc-key"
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
              onClick={() => setDigits((prev) => prev.slice(0, -1))}
            >
              <Delete size={15} aria-hidden="true" />
              <span>Xóa</span>
            </button>
            {showSetupKeypad && (
              <button
                type="button"
                className="caro-ghost-btn"
                onClick={() => onAction('AUTO_SECRET', {})}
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
