import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Eye, EyeOff, Moon, ScrollText, Send, Shield, Skull, Sun, Sunrise, Vote } from 'lucide-react';
import { EMOTE_META } from '../../components/GameDuelStage3D';
import type { PlayerSlot } from '../../engine/gameTypes';
import type { GameBoardProps } from '../boardTypes';
import { WerewolfSceneController, type ProjectedAnchor } from './werewolfScene3D';
import {
  parseWerewolfState,
  WEREWOLF_QUICK_LINES,
  WEREWOLF_ROLE_META,
  type WerewolfRole,
} from './werewolfTypes';
import './werewolf.css';

export function WerewolfBoard({ gameState, mySlot, canAct, emotesBySlot, onAction }: GameBoardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<WerewolfSceneController | null>(null);

  const [anchors, setAnchors] = useState<ProjectedAnchor[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<PlayerSlot | null>(null);
  const [peekRole, setPeekRole] = useState(true);
  const [showLogs, setShowLogs] = useState(false);
  const [speechDraft, setSpeechDraft] = useState('');
  const [webglFailed, setWebglFailed] = useState(false);

  const ww = useMemo(() => parseWerewolfState(gameState.state), [gameState.state]);

  useEffect(() => {
    if (!hostRef.current) return;
    let ctrl: WerewolfSceneController;
    try {
      ctrl = new WerewolfSceneController(hostRef.current, {
        onSelectPlayer: (slot) => setSelectedTarget(slot),
        onProjectAnchors: (list) => setAnchors(list),
      });
    } catch {
      setWebglFailed(true);
      return;
    }
    sceneRef.current = ctrl;
    return () => {
      ctrl.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.syncCharacters(gameState.seats);
  }, [gameState.seats]);

  useEffect(() => {
    if (!ww) return;
    sceneRef.current?.syncState(ww, mySlot, selectedTarget);
  }, [ww, mySlot, selectedTarget]);

  useEffect(() => {
    setSelectedTarget(null);
  }, [ww?.phase, ww?.round]);

  if (!ww) return null;

  const myPlayer = mySlot ? ww.players[mySlot] : null;
  const amAlive = Boolean(myPlayer?.alive);
  const myRole: WerewolfRole | null = ww.myRole;
  const roleMeta = myRole ? WEREWOLF_ROLE_META[myRole] : null;

  const phaseLabel = ww.phase === 'NIGHT'
    ? `Đêm ${ww.round} · Chọn mục tiêu`
    : ww.phase === 'DAWN'
      ? `Bình minh ngày ${ww.round}`
      : ww.phase === 'HUNTER_SHOT'
        ? 'Phát súng cuối của Thợ Săn!'
        : ww.phase === 'DAY_DISCUSS'
          ? `Ngày ${ww.round} · Thảo luận`
          : ww.phase === 'DAY_VOTE'
            ? `Ngày ${ww.round} · Bỏ phiếu`
            : 'Kết thúc ván';

  const latestSpeechBySlot = new Map<PlayerSlot, string>();
  ww.speeches.forEach((sp) => latestSpeechBySlot.set(sp.slot, sp.text));

  const voteCounts: Record<string, number> = {};
  Object.values(ww.dayVotes).forEach((t) => {
    if (t !== 'SKIP') voteCounts[t] = (voteCounts[t] ?? 0) + 1;
  });

  const handleSubmitSpeech = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (onAction('SPEAK', { text: trimmed })) {
      setSpeechDraft('');
    }
  };

  const needsNightTarget = ww.phase === 'NIGHT' && amAlive && !ww.myActionSubmitted
    && (myRole === 'WOLF' || myRole === 'SEER' || myRole === 'GUARD');

  return (
    <div className={`ww-arena ww-arena--${ww.phase.toLowerCase()}`}>
      {webglFailed ? (
        <div className="ww-fallback">Không thể khởi tạo 3D WebGL cho làng Ma Sói.</div>
      ) : (
        <div ref={hostRef} className="ww-canvas" aria-label="Bàn Ma Sói 3D bên lửa trại" />
      )}

      {/* Projected 2D Character Nameplates & Speech Bubbles */}
      <div className="ww-overlays" aria-hidden="true">
        {anchors.map((a) => {
          if (!a.visible) return null;
          const seat = gameState.seats[a.slot];
          const p = ww.players[a.slot];
          const isAlive = Boolean(p?.alive);
          const knownRole = p?.role ?? (ww.seerResults[a.slot] as WerewolfRole | undefined) ?? null;
          const bubble = latestSpeechBySlot.get(a.slot);
          const emote = emotesBySlot?.[a.slot];
          const votes = voteCounts[a.slot] ?? 0;

          return (
            <div
              key={a.slot}
              className={`ww-anchor${isAlive ? '' : ' is-dead'}${selectedTarget === a.slot ? ' is-selected' : ''}`}
              style={{ transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -100%)` }}
            >
              {bubble && (ww.phase === 'DAY_DISCUSS' || ww.phase === 'DAY_VOTE') && (
                <div className="ww-speech-bubble">{bubble}</div>
              )}
              {emote && (
                <div className="ww-emote-pop">{EMOTE_META[emote.code].emoji}</div>
              )}
              <div className="ww-nameplate">
                {!isAlive && <Skull size={12} />}
                <span>{seat?.displayName ?? a.slot}</span>
                {votes > 0 && <strong className="ww-vote-badge">{votes}</strong>}
              </div>
              {knownRole && WEREWOLF_ROLE_META[knownRole] && (
                <span className="ww-role-tag" style={{ background: WEREWOLF_ROLE_META[knownRole].color }}>
                  {WEREWOLF_ROLE_META[knownRole].label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Top HUD */}
      <div className="ww-hud-top">
        <div className="ww-phase-pill">
          {ww.phase === 'NIGHT' ? <Moon size={15} /> : ww.phase === 'DAWN' ? <Sunrise size={15} /> : <Sun size={15} />}
          <strong>{phaseLabel}</strong>
        </div>

        <div className="ww-top-tools">
          {roleMeta && (
            <button
              type="button"
              className="ww-role-card-btn"
              style={{ borderColor: peekRole ? roleMeta.color : undefined }}
              onClick={() => setPeekRole((v) => !v)}
            >
              {peekRole ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>{peekRole ? roleMeta.label : 'Xem vai'}</span>
            </button>
          )}
          <button
            type="button"
            className={`ww-tool-btn${showLogs ? ' is-active' : ''}`}
            onClick={() => setShowLogs((v) => !v)}
          >
            <ScrollText size={14} />
            <span>Nhật ký</span>
          </button>
        </div>
      </div>

      {showLogs && (
        <div className="ww-log-panel">
          <h3>Biên niên sử làng</h3>
          <ul>
            {[...ww.logs].reverse().map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Bottom Action Dock */}
      <div className="ww-hud-bottom">
        {ww.logs.length > 0 && <p className="ww-latest-log">{ww.logs[ww.logs.length - 1]}</p>}

        {ww.phase === 'NIGHT' && amAlive && canAct && (
          <div className="ww-action-dock">
            {ww.myActionSubmitted ? (
              <span className="ww-wait-chip">Đã xong lượt đêm ({ww.nightReadyCount}/{ww.aliveCount})...</span>
            ) : needsNightTarget ? (
              <>
                <span className="ww-hint-chip">
                  {myRole === 'WOLF' ? <Moon size={14} /> : myRole === 'SEER' ? <Eye size={14} /> : <Shield size={14} />}
                  Chạm nhân vật để chọn mục tiêu {selectedTarget ? `(${selectedTarget})` : ''}
                </span>
                <button
                  type="button"
                  className="ww-primary-btn"
                  disabled={!selectedTarget}
                  onClick={() => selectedTarget && onAction('NIGHT_ACTION', { target: selectedTarget })}
                >
                  Xác nhận {myRole === 'WOLF' ? 'cắn' : myRole === 'SEER' ? 'soi' : 'bảo vệ'}
                </button>
              </>
            ) : (
              <button type="button" className="ww-primary-btn" onClick={() => onAction('NIGHT_READY', {})}>
                Nhắm mắt chờ bình minh
              </button>
            )}
          </div>
        )}

        {ww.phase === 'DAY_DISCUSS' && amAlive && canAct && (
          <div className="ww-action-dock ww-action-dock--discuss">
            <div className="ww-quick-lines">
              {WEREWOLF_QUICK_LINES.map((line, i) => (
                <button key={i} type="button" className="ww-line-btn" onClick={() => handleSubmitSpeech(line)}>
                  {line}
                </button>
              ))}
            </div>
            <form
              className="ww-speak-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitSpeech(speechDraft);
              }}
            >
              <input
                type="text"
                value={speechDraft}
                maxLength={120}
                placeholder="Nhập lời suy luận..."
                onChange={(e) => setSpeechDraft(e.target.value)}
              />
              <button type="submit" className="ww-icon-btn" aria-label="Gửi phát biểu">
                <Send size={15} />
              </button>
              <button
                type="button"
                className="ww-primary-btn"
                disabled={ww.myDiscussReady}
                onClick={() => onAction('END_DISCUSS', {})}
              >
                {ww.myDiscussReady ? 'Chờ bỏ phiếu' : 'Sang bỏ phiếu'}
              </button>
            </form>
          </div>
        )}

        {ww.phase === 'DAY_VOTE' && amAlive && canAct && (
          <div className="ww-action-dock">
            {ww.myVoted ? (
              <span className="ww-wait-chip">Đã bỏ phiếu, chờ cả làng...</span>
            ) : (
              <>
                <span className="ww-hint-chip">
                  <Vote size={14} />
                  Chọn nghi phạm {selectedTarget ? `(${selectedTarget})` : 'trên bàn 3D'}
                </span>
                <button
                  type="button"
                  className="ww-primary-btn"
                  disabled={!selectedTarget || selectedTarget === mySlot}
                  onClick={() => selectedTarget && onAction('CAST_VOTE', { target: selectedTarget })}
                >
                  Vote treo cổ
                </button>
                <button type="button" className="ww-ghost-btn" onClick={() => onAction('CAST_VOTE', { target: 'SKIP' })}>
                  Bỏ qua
                </button>
              </>
            )}
          </div>
        )}

        {ww.phase === 'HUNTER_SHOT' && ww.hunterSlot === mySlot && canAct && (
          <div className="ww-action-dock">
            <span className="ww-hint-chip">
              <Crosshair size={14} />
              Chọn người để nổ súng kéo theo {selectedTarget ? `(${selectedTarget})` : ''}
            </span>
            <button
              type="button"
              className="ww-danger-btn"
              disabled={!selectedTarget || selectedTarget === mySlot}
              onClick={() => selectedTarget && onAction('HUNTER_FIRE', { target: selectedTarget })}
            >
              Nổ súng!
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
