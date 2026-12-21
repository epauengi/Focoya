import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Dices, ScrollText } from 'lucide-react';
import { playDiceRoll, playSuccess } from '../../engine/gameSound';
import { EMOTE_META } from '../../components/GameDuelStage3D';
import type { GameBoardProps } from '../boardTypes';
import { LudoSceneController } from './ludoScene3D';
import { isLudoSlot, LUDO_COLORS, LUDO_FINISH, LUDO_TEAM_NAMES, LUDO_YARD, parseLudoState } from './ludoTypes';
import './ludo.css';

export function LudoBoard({ gameState, mySlot, canAct, soundEnabled, emotesBySlot, onAction }: GameBoardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LudoSceneController | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const [cameraMode, setCameraMode] = useState<'overview' | 'top'>('overview');
  const [showLogs, setShowLogs] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const ludo = useMemo(() => parseLudoState(gameState.state), [gameState.state]);
  const prevRollSeqRef = useRef<number>(ludo?.lastRoll?.seq ?? 0);
  const prevMoveSeqRef = useRef<number>(ludo?.lastMove?.seq ?? 0);

  useEffect(() => {
    if (!hostRef.current) return;
    let ctrl: LudoSceneController;
    try {
      ctrl = new LudoSceneController(hostRef.current, (pawnIndex) => {
        onActionRef.current('MOVE_PAWN', { pawnIndex });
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
    if (!ludo) return;
    sceneRef.current?.syncState(ludo, mySlot);
    if (ludo.lastRoll && ludo.lastRoll.seq > prevRollSeqRef.current) {
      prevRollSeqRef.current = ludo.lastRoll.seq;
      playDiceRoll(soundEnabled);
    }
    if (ludo.lastMove && ludo.lastMove.seq > prevMoveSeqRef.current) {
      prevMoveSeqRef.current = ludo.lastMove.seq;
      if (ludo.lastMove.captured || ludo.lastMove.finished) {
        playSuccess(soundEnabled);
      }
    }
  }, [ludo, mySlot, soundEnabled]);

  useEffect(() => {
    sceneRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  if (!ludo) return null;

  const isMyTurn = isLudoSlot(mySlot) && ludo.currentTurn === mySlot && gameState.status === 'PLAYING';
  const canRoll = canAct && isMyTurn && ludo.phase === 'ROLL';
  const canMove = canAct && isMyTurn && ludo.phase === 'MOVE';
  const turnSlot = ludo.currentTurn;
  const latestLog = ludo.logs[ludo.logs.length - 1] ?? '';

  return (
    <div className="ludo-arena">
      {webglFailed ? (
        <div className="ludo-fallback">Không thể khởi tạo 3D WebGL trên trình duyệt này.</div>
      ) : (
        <div ref={hostRef} className="ludo-canvas" aria-label="Bàn Cờ Cá Ngựa 3D" />
      )}

      {/* Top HUD */}
      <div className="ludo-hud-top">
        <div className="ludo-turn-pill" style={{ '--team-color': turnSlot ? LUDO_COLORS[turnSlot] : '#64748b' } as React.CSSProperties}>
          <span className="ludo-turn-dot" />
          <strong>
            {turnSlot ? `${LUDO_TEAM_NAMES[turnSlot]} · ${ludo.phase === 'ROLL' ? 'Chờ đổ xúc xắc' : `Đi ${ludo.currentDie ?? ''} bước`}` : 'Hoàn tất'}
          </strong>
        </div>

        <div className="ludo-hud-tools">
          <button
            type="button"
            className="ludo-tool-btn"
            onClick={() => setCameraMode((m) => (m === 'overview' ? 'top' : 'overview'))}
            aria-label="Đổi góc nhìn camera"
          >
            <Camera size={15} />
            <span>{cameraMode === 'overview' ? 'Góc cao' : '3D'}</span>
          </button>
          <button
            type="button"
            className={`ludo-tool-btn${showLogs ? ' is-active' : ''}`}
            onClick={() => setShowLogs((v) => !v)}
            aria-label="Nhật ký ván đấu"
          >
            <ScrollText size={15} />
            <span>Nhật ký</span>
          </button>
        </div>
      </div>

      {/* Live Emote Strip */}
      {emotesBySlot && Object.keys(emotesBySlot).length > 0 && (
        <div className="ludo-emote-toast" aria-live="polite">
          {Object.entries(emotesBySlot).map(([slot, em]) => em && (
            <span key={`${slot}-${em.seq}`} className="ludo-emote-pill">
              {EMOTE_META[em.code].emoji} {em.displayName}
            </span>
          ))}
        </div>
      )}

      {/* Log Drawer */}
      {showLogs && (
        <div className="ludo-log-panel">
          <h3>Diễn biến trận</h3>
          <ul>
            {[...ludo.logs].reverse().map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Bottom Action Dock */}
      <div className="ludo-hud-bottom">
        {latestLog && <p className="ludo-latest-log">{latestLog}</p>}

        <div className="ludo-action-row">
          {canRoll && (
            <button
              type="button"
              className="ludo-roll-btn"
              onClick={() => onAction('ROLL_DICE', {})}
            >
              <Dices size={18} />
              <span>Đổ xúc xắc</span>
            </button>
          )}

          {canMove && isLudoSlot(mySlot) && (
            <div className="ludo-pawn-picks" role="group" aria-label="Chọn quân cờ di chuyển">
              {[0, 1, 2, 3].map((idx) => {
                const prog = ludo.players[mySlot].pawns[idx] ?? LUDO_YARD;
                const movable = ludo.movablePawns.includes(idx);
                const label = prog === LUDO_YARD ? 'Chuồng' : prog === LUDO_FINISH ? 'Đích' : `Ô ${prog}`;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`ludo-pawn-btn${movable ? ' is-movable' : ''}`}
                    disabled={!movable}
                    onClick={() => onAction('MOVE_PAWN', { pawnIndex: idx })}
                  >
                    <strong>Quân {idx + 1}</strong>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!canRoll && !canMove && (
            <div className="ludo-waiting-pill">
              {ludo.currentDie ? `Xúc xắc vừa đổ: ${ludo.currentDie}` : 'Đang chờ lượt chơi...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
