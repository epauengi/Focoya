import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Flag,
  Lock,
  RotateCcw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { ApiError, getAccessToken, getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { useRoomPreferences } from '../rooms/RoomsLayout';
import { CaroBoard } from './CaroBoard';
import { CaroChatBox } from './CaroChatBox';
import { getCaroAccess, grantCaroAccess, subscribeCaroAccess } from './caroAccess';
import { caroApiErrorMessage, joinCaroByCode } from './caroApi';
import { caroKeys, caroRoomQuery } from './caroQueries';
import { createCaroClient, deriveWsUrlFromApiBase, type CaroClientSnapshot } from './caroRealtime';
import { playStoneTap, playTurnAlert, playWinChime } from './caroSound';
import {
  BOARD_SIZE,
  RULE_LABELS,
  type CaroMark,
  type CaroSeatInfo,
  type CaroWinReason,
} from './caroTypes';
import './games.css';

const EMPTY_BOARD = Array.from({ length: BOARD_SIZE }, () => Array<number>(BOARD_SIZE).fill(0));

const WIN_REASON_TEXT: Record<CaroWinReason, string> = {
  FIVE_IN_ROW: '5 quân liên tiếp',
  TIMEOUT: 'Hết thời gian lượt',
  RESIGN: 'Đối thủ đầu hàng',
  FORFEIT_DISCONNECT: 'Đối thủ mất kết nối quá 15 giây',
  DRAW: 'Bàn cờ đã đầy, hai bên hòa',
};

function SeatCard({
  mark,
  seat,
  isSelf,
  isActiveTurn,
  remainingSec,
  totalSec,
  isHost,
  canTakeSeat,
  onTakeSeat,
}: {
  mark: CaroMark;
  seat: CaroSeatInfo | null;
  isSelf: boolean;
  isActiveTurn: boolean;
  remainingSec: number | null;
  totalSec: number;
  isHost: boolean;
  canTakeSeat: boolean;
  onTakeSeat: () => void;
}) {
  const progressPct = isActiveTurn && remainingSec !== null
    ? Math.max(0, Math.min(100, (remainingSec / totalSec) * 100))
    : 0;
  const lowTime = isActiveTurn && remainingSec !== null && remainingSec <= 5;

  return (
    <div
      className={`caro-seat-card${isActiveTurn ? ' is-turn' : ''}${lowTime ? ' is-low-time' : ''}`}
    >
      <div className="caro-seat-top">
        <span className={`caro-seat-mark caro-seat-mark--${mark}`}>{mark}</span>
        {seat ? (
          <>
            <ProfileAvatar className="caro-seat-avatar" avatarKey={seat.avatarKey} displayName={seat.displayName} />
            <div className="caro-seat-identity">
              <strong>
                {seat.displayName}
                {isSelf && <em className="caro-self-tag">Bạn</em>}
              </strong>
              <span>
                {!seat.connected
                  ? 'Mất kết nối (15s)...'
                  : isActiveTurn
                    ? `Đang suy nghĩ · ${remainingSec ?? totalSec}s`
                    : seat.ready
                      ? 'Đã sẵn sàng'
                      : isHost
                        ? 'Chủ bàn'
                        : 'Đang chờ'}
              </span>
            </div>
          </>
        ) : (
          <div className="caro-seat-empty">
            <span>Ghế {mark} đang trống</span>
            {canTakeSeat && (
              <button type="button" className="caro-mini-btn" onClick={onTakeSeat}>
                Ngồi ghế {mark}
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

export function CaroRoomPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { celebrateFocus } = useRoomPreferences();
  const session = useSyncExternalStore(subscribeSession, getSession);
  const selfUserId = session.user?.id;

  const access = useSyncExternalStore(
    subscribeCaroAccess,
    () => getCaroAccess(roomId),
    () => null,
  );

  const [codeInput, setCodeInput] = useState('');
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [codeError, setCodeError] = useState('');

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [wsSnapshot, setWsSnapshot] = useState<CaroClientSnapshot>({
    connection: 'disconnected',
    state: null,
    chatMessages: [],
    error: '',
    errorCode: null,
  });

  const clientRef = useRef<ReturnType<typeof createCaroClient> | null>(null);
  const prevMoveRef = useRef<number | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const lastAlertSecRef = useRef<number | null>(null);
  const codeInputId = useId();

  const roomQuery = useQuery(caroRoomQuery(access ? undefined : roomId));

  const needsPrivateCode = !access
    && roomQuery.isError
    && roomQuery.error instanceof ApiError
    && roomQuery.error.status === 403;

  const restRoomError = !access && roomQuery.isError && !needsPrivateCode
    ? caroApiErrorMessage(roomQuery.error, 'Bàn chơi không tồn tại hoặc đã đóng.')
    : '';

  const canConnectWs = Boolean(
    roomId
    && session.status === 'authenticated'
    && (access || roomQuery.isSuccess),
  );

  useEffect(() => {
    if (!canConnectWs || !roomId) return;

    let active = true;
    let client: ReturnType<typeof createCaroClient>;
    try {
      const wsUrl = deriveWsUrlFromApiBase(import.meta.env.VITE_API_BASE_URL);
      client = createCaroClient({
        roomId,
        userId: selfUserId,
        inviteCode: access?.inviteCode,
        url: wsUrl,
        getToken: getAccessToken,
        onChange: (next) => {
          if (!active) return;
          setWsSnapshot(next);
        },
      });
      clientRef.current = client;
      client.connect();
    } catch {
      setWsSnapshot((prev) => ({
        ...prev,
        connection: 'error',
        error: 'Không thể khởi tạo kết nối WebSocket.',
      }));
    }

    return () => {
      active = false;
      clientRef.current = null;
      client?.disconnect();
    };
  }, [canConnectWs, roomId, selfUserId, access?.inviteCode]);

  const gameState = wsSnapshot.state;

  // Turn countdown tick
  useEffect(() => {
    if (gameState?.status !== 'PLAYING' || !gameState.turnDeadlineEpochMs) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 150);
    return () => clearInterval(id);
  }, [gameState?.status, gameState?.turnDeadlineEpochMs]);

  const remainingSec = useMemo(() => {
    if (gameState?.status !== 'PLAYING' || !gameState.turnDeadlineEpochMs) return null;
    return Math.max(0, Math.ceil((gameState.turnDeadlineEpochMs - nowMs) / 1000));
  }, [gameState?.status, gameState?.turnDeadlineEpochMs, nowMs]);

  const myMark: CaroMark | null = useMemo(() => {
    if (!gameState || !selfUserId) return null;
    if (gameState.playerX?.userId === selfUserId) return 'X';
    if (gameState.playerO?.userId === selfUserId) return 'O';
    return null;
  }, [gameState, selfUserId]);

  useEffect(() => {
    prevMoveRef.current = null;
    prevStatusRef.current = null;
    lastAlertSecRef.current = null;
    setConfirmResign(false);
  }, [roomId]);

  // Sound cues & victory celebration
  useEffect(() => {
    if (!gameState) return;
    if (prevMoveRef.current !== null && gameState.moveCount > prevMoveRef.current && gameState.lastMove) {
      playStoneTap(gameState.lastMove.mark, soundEnabled);
    }
    prevMoveRef.current = gameState.moveCount;

    if (prevStatusRef.current === 'PLAYING' && gameState.status === 'FINISHED') {
      setConfirmResign(false);
      if (gameState.winner && gameState.winner === myMark) {
        playWinChime(soundEnabled);
        celebrateFocus();
      }
    }
    prevStatusRef.current = gameState.status;
  }, [gameState, myMark, soundEnabled, celebrateFocus]);

  // Low-time alert tick on your own turn
  useEffect(() => {
    if (!gameState || gameState.status !== 'PLAYING' || gameState.currentTurn !== myMark) {
      lastAlertSecRef.current = null;
      return;
    }
    if (remainingSec !== null && remainingSec > 0 && remainingSec <= 5 && lastAlertSecRef.current !== remainingSec) {
      lastAlertSecRef.current = remainingSec;
      playTurnAlert(soundEnabled);
    }
  }, [gameState, myMark, remainingSec, soundEnabled]);

  const handleCopyCode = useCallback(async () => {
    const code = gameState?.inviteCode ?? access?.inviteCode ?? roomQuery.data?.inviteCode;
    if (!code || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  }, [gameState?.inviteCode, access?.inviteCode, roomQuery.data?.inviteCode]);

  async function handleUnlockPrivate(event: React.FormEvent) {
    event.preventDefault();
    if (codeSubmitting || !roomId || !selfUserId) return;
    setCodeSubmitting(true);
    setCodeError('');
    try {
      const matched = await joinCaroByCode(codeInput);
      if (matched.id.toLowerCase() !== roomId.toLowerCase()) {
        setCodeError('Mã này thuộc về một bàn chơi khác.');
        return;
      }
      grantCaroAccess(matched.id, codeInput, selfUserId, getSessionGeneration());
    } catch (error) {
      setCodeError(caroApiErrorMessage(error, 'Mã bàn không đúng hoặc bàn đã đóng.'));
    } finally {
      setCodeSubmitting(false);
    }
  }

  if (needsPrivateCode) {
    return (
      <MotionConfig reducedMotion="user">
        <main
          className="caro-arena caro-arena--gate"
          data-game-theme="gomoku"
          style={{ '--arena-accent': '#2563EB' } as CSSProperties}
          id="room-main"
          tabIndex={-1}
        >
          <div className="arena-ambient-bg" aria-hidden="true" />
          <div className="caro-gate-card">
          <div className="caro-gate-icon">
            <Lock size={24} aria-hidden="true" />
          </div>
          <h1>Bàn Caro riêng tư</h1>
          <p>Nhập mã bàn 6 ký tự để tham gia hoặc theo dõi ván đấu này.</p>
          <form onSubmit={(e) => { void handleUnlockPrivate(e); }}>
            <label className="rooms-sr-only" htmlFor={codeInputId}>Mã bàn 6 ký tự</label>
            <input
              id={codeInputId}
              type="text"
              maxLength={6}
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase());
                if (codeError) setCodeError('');
              }}
              placeholder="VD: K7P2M9"
              autoFocus
              spellCheck={false}
            />
            {codeError && <p className="games-form-error" role="alert">{codeError}</p>}
            <div className="caro-gate-actions">
              <Link to="/games" className="caro-ghost-btn">Về sảnh</Link>
              <button type="submit" className="rooms-button" disabled={codeSubmitting || codeInput.trim().length < 6}>
                {codeSubmitting ? 'Đang kiểm tra...' : 'Vào bàn'}
              </button>
            </div>
          </form>
        </div>
      </main>
      </MotionConfig>
    );
  }

  if (restRoomError || (wsSnapshot.connection === 'error' && !gameState)) {
    return (
      <MotionConfig reducedMotion="user">
        <main
          className="caro-arena caro-arena--gate"
          data-game-theme="gomoku"
          style={{ '--arena-accent': '#2563EB' } as CSSProperties}
          id="room-main"
          tabIndex={-1}
        >
          <div className="arena-ambient-bg" aria-hidden="true" />
          <div className="caro-gate-card">
            <h1>Không thể vào bàn chơi</h1>
            <p>{restRoomError || wsSnapshot.error}</p>
            <div className="caro-gate-actions">
              <Link to="/games" className="rooms-button">Quay lại sảnh Giải trí</Link>
            </div>
          </div>
        </main>
      </MotionConfig>
    );
  }

  const displayInviteCode = gameState?.inviteCode ?? access?.inviteCode ?? roomQuery.data?.inviteCode ?? null;
  const mySeat: CaroSeatInfo | null = myMark === 'X' ? (gameState?.playerX ?? null) : myMark === 'O' ? (gameState?.playerO ?? null) : null;
  const isMyTurn = Boolean(gameState && gameState.status === 'PLAYING' && myMark && gameState.currentTurn === myMark);
  const canPlay = Boolean(isMyTurn && wsSnapshot.connection === 'connected');
  const canChangeSeat = Boolean(gameState && gameState.status !== 'PLAYING' && wsSnapshot.connection === 'connected');

  const opponentSeat = myMark === 'X' ? gameState?.playerO : myMark === 'O' ? gameState?.playerX : null;

  let bannerText = 'Đang kết nối tới bàn chơi...';
  let bannerTone: 'neutral' | 'my-turn' | 'win' | 'loss' | 'draw' = 'neutral';

  if (gameState) {
    if (gameState.status === 'WAITING') {
      if (!gameState.playerX || !gameState.playerO) {
        bannerText = 'Đang chờ thêm người chơi ngồi vào ghế trống...';
      } else if (!mySeat) {
        bannerText = 'Hai người chơi đang chuẩn bị bắt đầu ván.';
      } else if (!mySeat.ready) {
        bannerText = 'Bấm "Sẵn sàng" khi bạn đã chuẩn bị xong.';
      } else {
        bannerText = `Đang chờ ${opponentSeat?.displayName ?? 'đối thủ'} bấm Sẵn sàng...`;
      }
    } else if (gameState.status === 'PLAYING') {
      if (isMyTurn) {
        bannerText = `Lượt của bạn (${myMark}) · Còn ${remainingSec ?? gameState.turnSeconds}s`;
        bannerTone = 'my-turn';
      } else {
        const activeName = gameState.currentTurn === 'X'
          ? gameState.playerX?.displayName
          : gameState.playerO?.displayName;
        bannerText = `Lượt của ${activeName ?? gameState.currentTurn} (${gameState.currentTurn}) · ${remainingSec ?? gameState.turnSeconds}s`;
      }
    } else if (gameState.status === 'FINISHED') {
      const reasonText = gameState.winReason ? WIN_REASON_TEXT[gameState.winReason] : '';
      if (!gameState.winner) {
        bannerText = `Ván đấu hòa! (${reasonText})`;
        bannerTone = 'draw';
      } else if (myMark) {
        if (gameState.winner === myMark) {
          bannerText = `Bạn thắng! (${reasonText})`;
          bannerTone = 'win';
        } else {
          bannerText = `Bạn thua (${reasonText})`;
          bannerTone = 'loss';
        }
      } else {
        const winnerName = gameState.winner === 'X'
          ? gameState.playerX?.displayName
          : gameState.playerO?.displayName;
        bannerText = `${winnerName ?? gameState.winner} (${gameState.winner}) chiến thắng! (${reasonText})`;
        bannerTone = 'win';
      }
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <main
        className="caro-arena"
        data-game-theme="gomoku"
        style={{ '--arena-accent': '#2563EB' } as CSSProperties}
        id="room-main"
        tabIndex={-1}
      >
        <div className="arena-ambient-bg" aria-hidden="true" />
        <header className="caro-topbar">
        <div className="caro-topbar-left">
          <button
            type="button"
            className="caro-top-btn"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: caroKeys.list() });
              navigate('/games');
            }}
          >
            <ArrowLeft size={17} aria-hidden="true" />
            <span>Rời bàn</span>
          </button>

          <div className="caro-room-title-wrap">
            <h1>{gameState?.name ?? roomQuery.data?.name ?? 'Bàn Caro'}</h1>
            {gameState && (
              <span className="caro-rule-badge">
                {RULE_LABELS[gameState.rule].name} · {gameState.turnSeconds}s
              </span>
            )}
          </div>
        </div>

        <div className="caro-topbar-right">
          {displayInviteCode && (
            <button
              type="button"
              className="caro-code-pill"
              onClick={() => { void handleCopyCode(); }}
              title="Nhấn để sao chép mã bàn"
            >
              <span>Mã: <strong>{displayInviteCode}</strong></span>
              {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            </button>
          )}

          <button
            type="button"
            className="caro-icon-btn"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? 'Tắt âm thanh bàn cờ' : 'Bật âm thanh bàn cờ'}
            title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {soundEnabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
          </button>

          <span className={`caro-conn-badge caro-conn-badge--${wsSnapshot.connection}`}>
            {wsSnapshot.connection === 'connected' ? (
              <Wifi size={14} aria-hidden="true" />
            ) : (
              <WifiOff size={14} aria-hidden="true" />
            )}
            <span>
              {wsSnapshot.connection === 'connected'
                ? 'Đã kết nối'
                : wsSnapshot.connection === 'reconnecting'
                  ? 'Đang kết nối lại…'
                  : 'Đang vào bàn…'}
            </span>
          </span>
        </div>
      </header>

      <div className="caro-layout">
        <section className="caro-stage" aria-label="Khu vực bàn cờ">
          <div className={`caro-banner caro-banner--${bannerTone}`} role="status" aria-live="polite">
            <span>{bannerText}</span>
            {gameState?.status === 'FINISHED' && mySeat && (
              <button
                type="button"
                className="caro-banner-btn"
                onClick={() => clientRef.current?.requestRematch()}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>{mySeat.rematchRequested ? 'Đã mời chơi lại' : 'Chơi lại'}</span>
              </button>
            )}
          </div>

          {wsSnapshot.error && (
            <div className="caro-inline-alert" role="alert">
              <span>{wsSnapshot.error}</span>
              <button type="button" onClick={() => clientRef.current?.clearError()}>Đóng</button>
            </div>
          )}

          <CaroBoard
            board={gameState?.board ?? EMPTY_BOARD}
            canPlay={canPlay}
            myMark={myMark}
            lastMove={gameState?.lastMove ?? null}
            winningLine={gameState?.winningLine ?? []}
            winner={gameState?.winner ?? null}
            onPlaceStone={(row, col) => clientRef.current?.makeMove(row, col)}
          />
        </section>

        <aside className="caro-sidebar" aria-label="Thông tin ván đấu và trò chuyện">
          <section className="caro-match-panel">
            <div className="caro-scoreboard" aria-label="Tỷ số bàn đấu">
              <div className="caro-score-col">
                <span className="caro-score-label caro-score-label--X">Quân X</span>
                <strong>{gameState?.scoreX ?? 0}</strong>
              </div>
              <div className="caro-score-col">
                <span className="caro-score-label">Hòa</span>
                <strong>{gameState?.draws ?? 0}</strong>
              </div>
              <div className="caro-score-col">
                <span className="caro-score-label caro-score-label--O">Quân O</span>
                <strong>{gameState?.scoreO ?? 0}</strong>
              </div>
            </div>

            <div className="caro-seats-list">
              <SeatCard
                mark="X"
                seat={gameState?.playerX ?? null}
                isSelf={myMark === 'X'}
                isActiveTurn={gameState?.status === 'PLAYING' && gameState.currentTurn === 'X'}
                remainingSec={remainingSec}
                totalSec={gameState?.turnSeconds ?? 30}
                isHost={Boolean(gameState?.playerX && gameState.hostUserId === gameState.playerX.userId)}
                canTakeSeat={canChangeSeat && !gameState?.playerX}
                onTakeSeat={() => clientRef.current?.takeSeat('X')}
              />

              <SeatCard
                mark="O"
                seat={gameState?.playerO ?? null}
                isSelf={myMark === 'O'}
                isActiveTurn={gameState?.status === 'PLAYING' && gameState.currentTurn === 'O'}
                remainingSec={remainingSec}
                totalSec={gameState?.turnSeconds ?? 30}
                isHost={Boolean(gameState?.playerO && gameState.hostUserId === gameState.playerO.userId)}
                canTakeSeat={canChangeSeat && !gameState?.playerO}
                onTakeSeat={() => clientRef.current?.takeSeat('O')}
              />
            </div>

            <div className="caro-match-actions">
              {gameState?.status === 'WAITING' && mySeat && (
                <>
                  <button
                    type="button"
                    className={`caro-primary-btn${mySeat.ready ? ' is-ready' : ''}`}
                    onClick={() => clientRef.current?.setReady(!mySeat.ready)}
                  >
                    {mySeat.ready ? 'Hủy sẵn sàng' : 'Sẵn sàng'}
                  </button>
                  <button
                    type="button"
                    className="caro-ghost-btn"
                    onClick={() => clientRef.current?.takeSeat('SPECTATOR')}
                  >
                    Đứng xem
                  </button>
                </>
              )}

              {gameState?.status === 'PLAYING' && mySeat && (
                confirmResign ? (
                  <div className="caro-confirm-row">
                    <span>Xác nhận đầu hàng?</span>
                    <button
                      type="button"
                      className="caro-danger-btn"
                      onClick={() => {
                        clientRef.current?.resign();
                        setConfirmResign(false);
                      }}
                    >
                      Đồng ý
                    </button>
                    <button
                      type="button"
                      className="caro-ghost-btn"
                      onClick={() => setConfirmResign(false)}
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="caro-ghost-btn caro-resign-btn"
                    onClick={() => setConfirmResign(true)}
                  >
                    <Flag size={15} aria-hidden="true" />
                    <span>Đầu hàng</span>
                  </button>
                )
              )}

              {gameState?.status === 'FINISHED' && mySeat && (
                <>
                  <button
                    type="button"
                    className={`caro-primary-btn${mySeat.rematchRequested ? ' is-ready' : ''}`}
                    onClick={() => clientRef.current?.requestRematch()}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>
                      {mySeat.rematchRequested
                        ? `Đang chờ đối thủ (${(gameState.playerX?.rematchRequested ? 1 : 0) + (gameState.playerO?.rematchRequested ? 1 : 0)}/2)`
                        : 'Chơi lại'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="caro-ghost-btn"
                    onClick={() => clientRef.current?.takeSeat('SPECTATOR')}
                  >
                    Đứng xem
                  </button>
                </>
              )}
            </div>

            {gameState && gameState.spectators.length > 0 && (
              <div className="caro-spectators">
                <span className="caro-spectators-label">
                  <Eye size={14} aria-hidden="true" />
                  Đang xem ({gameState.spectators.length})
                </span>
                <div className="caro-spectators-list">
                  {gameState.spectators.map((spec) => (
                    <span key={spec.userId} className="caro-spec-chip" title={spec.displayName}>
                      <ProfileAvatar className="caro-spec-avatar" avatarKey={spec.avatarKey} displayName={spec.displayName} />
                      <span>{spec.userId === selfUserId ? 'Bạn' : spec.displayName}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          <CaroChatBox
            messages={wsSnapshot.chatMessages}
            selfUserId={selfUserId}
            disabled={wsSnapshot.connection !== 'connected'}
            onSend={(content) => clientRef.current?.sendChat(content) ?? false}
          />
        </aside>
      </div>
    </main>
    </MotionConfig>
  );
}
