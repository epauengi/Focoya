import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Flag,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  RotateCcw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { ApiError, getAccessToken, getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { useRoomPreferences } from '../rooms/RoomsLayout';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { GAME_BOARD_REGISTRY } from './boards/boardRegistry';
import { GameChatBox } from './components/GameChatBox';
import { EMOTE_META, GameDuelStage3D } from './components/GameDuelStage3D';
import { GamePlayerCard } from './components/GamePlayerCard';
import { GameResultModal } from './components/GameResultModal';
import { getGameAccess, grantGameAccess, subscribeGameAccess } from './engine/gameAccess';
import { gameApiErrorMessage, joinGameByCode } from './engine/gameApi';
import { resolveGameSlug, STATIC_GAME_CATALOG } from './engine/gameCatalog';
import { gameKeys, gameRoomQuery } from './engine/gameQueries';
import { createGameClient, deriveWsUrlFromApiBase, type GameClientSnapshot } from './engine/gameRealtime';
import {
  playAlertTick,
  playDiscDrop,
  playEdgeSnap,
  playFlip,
  playHit,
  playLoseCue,
  playSuccess,
  playWinFanfare,
  playWoodClack,
} from './engine/gameSound';
import { GAME_EMOTE_CODES, slotsForMaxPlayers, type GameEmoteCode, type GameSeatInfo, type PlayerSlot } from './engine/gameTypes';
import './games.css';
import './game-boards.css';

export function GameRoomPage() {
  const { gameType: routeTypeParam, roomId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const autostartDoneRef = useRef(false);
  const routeGameType = resolveGameSlug(routeTypeParam);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { celebrateFocus } = useRoomPreferences();
  const session = useSyncExternalStore(subscribeSession, getSession);
  const selfUserId = session.user?.id;

  const access = useSyncExternalStore(
    subscribeGameAccess,
    () => getGameAccess(roomId),
    () => null,
  );

  const [codeInput, setCodeInput] = useState('');
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [codeError, setCodeError] = useState('');

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [wsSnapshot, setWsSnapshot] = useState<GameClientSnapshot>({
    connection: 'disconnected',
    state: null,
    chatMessages: [],
    emotesBySlot: {},
    error: '',
    errorCode: null,
  });
  const [emoteCooling, setEmoteCooling] = useState(false);
  const emoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [soloDrawerOpen, setSoloDrawerOpen] = useState(false);
  const [soloUnreadChat, setSoloUnreadChat] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const soloShellRef = useRef<HTMLElement | null>(null);
  const prevChatLenRef = useRef(0);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = soloShellRef.current;
    if (!el || typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void el.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  const chatLen = wsSnapshot.chatMessages.length;
  const isSoloPlayingNow = wsSnapshot.state?.gameType === 'solo-arena' && wsSnapshot.state?.status === 'PLAYING';
  useEffect(() => {
    if (chatLen > prevChatLenRef.current && isSoloPlayingNow && !soloDrawerOpen) {
      setSoloUnreadChat((c) => c + (chatLen - prevChatLenRef.current));
    }
    prevChatLenRef.current = chatLen;
  }, [chatLen, isSoloPlayingNow, soloDrawerOpen]);

  useEffect(() => {
    if (soloDrawerOpen) {
      setSoloUnreadChat(0);
    }
  }, [soloDrawerOpen]);

  useEffect(() => {
    if (!isSoloPlayingNow) {
      setSoloDrawerOpen(false);
      setSoloUnreadChat(0);
    }
  }, [isSoloPlayingNow]);

  useEffect(() => {
    if (!soloDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSoloDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soloDrawerOpen]);

  useEffect(() => () => {
    if (emoteTimerRef.current) clearTimeout(emoteTimerRef.current);
  }, []);

  const handleSendEmote = useCallback((code: GameEmoteCode) => {
    if (emoteCooling) return;
    if (clientRef.current?.sendEmote(code)) {
      setEmoteCooling(true);
      if (emoteTimerRef.current) clearTimeout(emoteTimerRef.current);
      emoteTimerRef.current = setTimeout(() => {
        setEmoteCooling(false);
        emoteTimerRef.current = null;
      }, 1250);
    }
  }, [emoteCooling]);

  const clientRef = useRef<ReturnType<typeof createGameClient> | null>(null);
  const prevRevisionRef = useRef<number | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevScoresRef = useRef<{ p1: number; p2: number } | null>(null);
  const lastAlertSecRef = useRef<number | null>(null);
  const codeInputId = useId();

  const roomQuery = useQuery(gameRoomQuery(access ? undefined : roomId));

  const needsPrivateCode = !access
    && roomQuery.isError
    && roomQuery.error instanceof ApiError
    && roomQuery.error.status === 403;

  const restRoomError = !access && roomQuery.isError && !needsPrivateCode
    ? gameApiErrorMessage(roomQuery.error, 'Bàn chơi không tồn tại hoặc đã đóng.')
    : '';

  const canConnectWs = Boolean(
    roomId
    && session.status === 'authenticated'
    && (access || roomQuery.isSuccess),
  );

  useEffect(() => {
    if (!canConnectWs || !roomId) return;

    let active = true;
    let client: ReturnType<typeof createGameClient>;
    try {
      const wsUrl = deriveWsUrlFromApiBase(import.meta.env.VITE_API_BASE_URL);
      client = createGameClient({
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

  useEffect(() => {
    prevRevisionRef.current = null;
    prevStatusRef.current = null;
    prevScoresRef.current = null;
    lastAlertSecRef.current = null;
    setConfirmResign(false);
    setResultDismissed(false);
    setSoloDrawerOpen(false);
    setSoloUnreadChat(0);
    prevChatLenRef.current = 0;
  }, [roomId]);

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

  const mySlot: PlayerSlot | null = useMemo(() => {
    if (!gameState || !selfUserId) return null;
    const slots = slotsForMaxPlayers(gameState.maxPlayers);
    for (const slot of slots) {
      if (gameState.seats[slot]?.userId === selfUserId) {
        return slot;
      }
    }
    return null;
  }, [gameState, selfUserId]);

  useEffect(() => {
    if (!gameState) return;
    const revChanged =
      prevRevisionRef.current !== null
      && gameState.revision > prevRevisionRef.current
      && gameState.status === 'PLAYING'
      && prevStatusRef.current === 'PLAYING';

    if (revChanged) {
      const prevScores = prevScoresRef.current;
      const scoreIncreased = prevScores
        ? gameState.inMatchScoreP1 > prevScores.p1 || gameState.inMatchScoreP2 > prevScores.p2
        : false;
      const pitch = gameState.currentTurn === 'P2' ? 'low' : 'high';

      switch (gameState.gameType) {
        case 'gomoku':
          playWoodClack(soundEnabled, pitch);
          break;
        case 'connect-four':
          playDiscDrop(soundEnabled);
          break;
        case 'reversi': {
          playWoodClack(soundEnabled, pitch);
          const flipped = Array.isArray(gameState.state.lastFlipped) ? gameState.state.lastFlipped.length : 0;
          if (flipped > 0) {
            playFlip(soundEnabled);
          }
          break;
        }
        case 'dots-and-boxes':
        case 'ultimate-ttt':
          playEdgeSnap(soundEnabled, scoreIncreased);
          break;
        case 'mancala': {
          playWoodClack(soundEnabled, pitch);
          const extraTurn = Boolean(gameState.state.extraTurn);
          const captured = typeof gameState.state.capturedCount === 'number' ? gameState.state.capturedCount : 0;
          if (extraTurn || captured > 0) {
            playSuccess(soundEnabled);
          }
          break;
        }
        case 'checkers':
          if (scoreIncreased) {
            playHit(soundEnabled);
          } else {
            playWoodClack(soundEnabled, pitch);
          }
          break;
        case 'hex':
          playWoodClack(soundEnabled, pitch);
          break;
        default:
          // Boards with rich local phase audio handle their own specialized cues.
          break;
      }
    }

    prevRevisionRef.current = gameState.revision;
    prevScoresRef.current = { p1: gameState.inMatchScoreP1, p2: gameState.inMatchScoreP2 };

    if (prevStatusRef.current === 'PLAYING' && gameState.status === 'FINISHED') {
      setConfirmResign(false);
      setResultDismissed(false);
      if (gameState.winner && gameState.winner === mySlot) {
        playWinFanfare(soundEnabled);
        celebrateFocus();
      } else if (gameState.winner && mySlot && gameState.winner !== mySlot) {
        playLoseCue(soundEnabled);
      }
    } else if (gameState.status !== 'FINISHED') {
      setResultDismissed(false);
    }
    prevStatusRef.current = gameState.status;
  }, [gameState, mySlot, soundEnabled, celebrateFocus]);

  useEffect(() => {
    if (!gameState || gameState.status !== 'PLAYING') {
      lastAlertSecRef.current = null;
      return;
    }
    const myTimedTurn = gameState.mode === 'SIMULTANEOUS' || gameState.currentTurn === mySlot;
    if (!myTimedTurn) {
      lastAlertSecRef.current = null;
      return;
    }
    if (remainingSec !== null && remainingSec > 0 && remainingSec <= 5 && lastAlertSecRef.current !== remainingSec) {
      lastAlertSecRef.current = remainingSec;
      playAlertTick(soundEnabled);
    }
  }, [gameState, mySlot, remainingSec, soundEnabled]);

  useEffect(() => {
    if (autostartDoneRef.current) return;
    if (searchParams.get('autostart') !== '1') return;
    const seatedNow = mySlot && gameState ? gameState.seats[mySlot] : null;
    if (wsSnapshot.connection !== 'connected' || !gameState || gameState.status !== 'WAITING' || !seatedNow) return;
    autostartDoneRef.current = true;
    if (!seatedNow.ready) {
      clientRef.current?.setReady(true);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('autostart');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, wsSnapshot.connection, gameState, mySlot]);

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

  const handleLeaveRoom = useCallback(() => {
    const typeToReturn = gameState?.gameType ?? roomQuery.data?.gameType ?? routeGameType;
    void queryClient.invalidateQueries({ queryKey: gameKeys.list() });
    if (typeToReturn) {
      void queryClient.invalidateQueries({ queryKey: gameKeys.list(typeToReturn) });
    }
    navigate(typeToReturn ? `/games/${typeToReturn}` : '/games');
  }, [gameState?.gameType, roomQuery.data?.gameType, routeGameType, queryClient, navigate]);

  async function handleUnlockPrivate(event: React.FormEvent) {
    event.preventDefault();
    if (codeSubmitting || !roomId || !selfUserId) return;
    setCodeSubmitting(true);
    setCodeError('');
    try {
      const matched = await joinGameByCode(codeInput);
      if (matched.id.toLowerCase() !== roomId.toLowerCase()) {
        setCodeError('Mã này thuộc về một bàn chơi khác.');
        return;
      }
      grantGameAccess(matched.id, codeInput, selfUserId, getSessionGeneration());
    } catch (error) {
      setCodeError(gameApiErrorMessage(error, 'Mã bàn không đúng hoặc bàn đã đóng.'));
    } finally {
      setCodeSubmitting(false);
    }
  }

  const effectiveType = gameState?.gameType ?? roomQuery.data?.gameType ?? routeGameType ?? 'gomoku';
  const meta = STATIC_GAME_CATALOG[effectiveType];

  if (needsPrivateCode) {
    return (
      <MotionConfig reducedMotion="user">
        <main
          className="caro-arena caro-arena--gate"
          data-game-theme={effectiveType}
          style={{ '--arena-accent': meta.accentColor } as CSSProperties}
          id="room-main"
          tabIndex={-1}
        >
          <div className="arena-ambient-bg" aria-hidden="true" />
          <div className="caro-gate-card">
            <div className="caro-gate-icon">
              <Lock size={24} aria-hidden="true" />
            </div>
            <h1>Bàn chơi riêng tư</h1>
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
          data-game-theme={effectiveType}
          style={{ '--arena-accent': meta.accentColor } as CSSProperties}
          id="room-main"
          tabIndex={-1}
        >
          <div className="arena-ambient-bg" aria-hidden="true" />
          <div className="caro-gate-card">
            <h1>Không thể vào bàn chơi</h1>
            <p>{restRoomError || wsSnapshot.error}</p>
            <div className="caro-gate-actions">
              <Link to="/games" className="rooms-button">Quay lại Phòng giải lao</Link>
            </div>
          </div>
        </main>
      </MotionConfig>
    );
  }

  const BoardComponent = GAME_BOARD_REGISTRY[effectiveType];

  const effectiveMaxPlayers = gameState?.maxPlayers ?? roomQuery.data?.maxPlayers ?? meta.maxPlayers ?? 2;
  const roomSlots = slotsForMaxPlayers(effectiveMaxPlayers);
  const isMultiPlayer = effectiveMaxPlayers > 2;
  const occupiedSlots = gameState ? roomSlots.filter((s) => Boolean(gameState.seats[s])) : [];
  const readyCount = gameState ? occupiedSlots.filter((s) => gameState.seats[s]?.ready).length : 0;
  const rematchCount = gameState ? occupiedSlots.filter((s) => gameState.seats[s]?.rematchRequested).length : 0;
  const displayInviteCode = gameState?.inviteCode ?? access?.inviteCode ?? roomQuery.data?.inviteCode ?? null;
  const mySeat: GameSeatInfo | null = mySlot && gameState ? gameState.seats[mySlot] : null;
  const opponentSeat = mySlot === 'P1' ? gameState?.player2 : mySlot === 'P2' ? gameState?.player1 : null;

  const slotBadge = (slot: PlayerSlot) => {
    if (slot === 'P1') return meta.p1Badge;
    if (slot === 'P2') return meta.p2Badge;
    return slot;
  };
  const slotDisplayName = (slot: PlayerSlot) => {
    const seat = gameState?.seats[slot];
    if (seat) return seat.displayName;
    if (slot === 'P1') return meta.p1Label;
    if (slot === 'P2') return meta.p2Label;
    return `Người chơi ${slot.slice(1)}`;
  };

  const isSimultaneous = gameState?.mode === 'SIMULTANEOUS' || gameState?.currentTurn === null;
  const isMyTurn = Boolean(
    gameState
    && gameState.status === 'PLAYING'
    && mySlot
    && (gameState.currentTurn === null || gameState.currentTurn === mySlot),
  );
  const canAct = Boolean(isMyTurn && wsSnapshot.connection === 'connected');
  const canChangeSeat = Boolean(gameState && gameState.status !== 'PLAYING' && wsSnapshot.connection === 'connected');
  const canManageBots = Boolean(canChangeSeat && selfUserId && gameState?.hostUserId === selfUserId);

  let bannerText = 'Đang kết nối tới bàn chơi...';
  let bannerTone: 'neutral' | 'my-turn' | 'win' | 'loss' | 'draw' = 'neutral';

  if (gameState) {
    if (gameState.status === 'WAITING') {
      if (occupiedSlots.length < (meta.minPlayers ?? 2)) {
        bannerText = 'Đang chờ thêm người chơi ngồi vào ghế trống...';
      } else if (!mySeat) {
        bannerText = isMultiPlayer
          ? `${occupiedSlots.length}/${effectiveMaxPlayers} người đang chuẩn bị bắt đầu ván.`
          : 'Hai người chơi đang chuẩn bị bắt đầu ván.';
      } else if (!mySeat.ready) {
        bannerText = 'Bấm "Sẵn sàng" khi bạn đã chuẩn bị xong.';
      } else {
        bannerText = isMultiPlayer
          ? `Đang chờ mọi người bấm Sẵn sàng (${readyCount}/${occupiedSlots.length})...`
          : `Đang chờ ${opponentSeat?.displayName ?? 'đối thủ'} bấm Sẵn sàng...`;
      }
    } else if (gameState.status === 'PLAYING') {
      const phase = typeof gameState.state.phase === 'string' ? gameState.state.phase : null;
      if (phase === 'SELECT') {
        bannerText = 'Chọn nhân vật cố định & sẵn sàng vào trận!';
        bannerTone = 'my-turn';
      } else if (phase === 'SETUP') {
        bannerText = remainingSec !== null
          ? `Giai đoạn chuẩn bị · Còn ${remainingSec}s`
          : 'Hai bên đang thiết lập bí mật…';
        bannerTone = 'my-turn';
      } else if (isSimultaneous) {
        bannerText = remainingSec !== null
          ? `Đang thi đấu đồng thời · Còn ${remainingSec}s`
          : 'Trận đấu đang diễn ra!';
        bannerTone = 'my-turn';
      } else if (isMyTurn && mySlot) {
        bannerText = `Lượt của bạn (${slotBadge(mySlot)}) · Còn ${remainingSec ?? gameState.turnSeconds}s`;
        bannerTone = 'my-turn';
      } else if (gameState.currentTurn) {
        bannerText = `Lượt của ${slotDisplayName(gameState.currentTurn)} · ${remainingSec ?? gameState.turnSeconds}s`;
      }
    } else if (gameState.status === 'FINISHED') {
      if (!gameState.winner) {
        bannerText = 'Ván đấu kết thúc: Hòa!';
        bannerTone = 'draw';
      } else if (mySlot) {
        if (gameState.winner === mySlot) {
          bannerText = 'Bạn đã chiến thắng ván này!';
          bannerTone = 'win';
        } else {
          bannerText = 'Bạn đã thua ván này.';
          bannerTone = 'loss';
        }
      } else {
        bannerText = `${slotDisplayName(gameState.winner)} chiến thắng!`;
        bannerTone = 'win';
      }
    }
  }

  const showInMatchScores = Boolean(
    gameState
    && gameState.status !== 'WAITING'
    && (gameState.inMatchScoreP1 > 0 || gameState.inMatchScoreP2 > 0
      || ['dots-and-boxes', 'reversi', 'memory-match', 'reaction-battle', 'math-duel', 'number-race', 'battleship', 'mancala', 'ultimate-ttt', 'checkers', 'hex', 'word-duel', 'monopoly', 'ludo', 'werewolf', 'solo-arena'].includes(effectiveType)),
  );

  const isSoloArena = effectiveType === 'solo-arena';
  const soloPhase = isSoloArena && typeof gameState?.state?.phase === 'string'
    ? gameState.state.phase
    : null;
  const isSoloTheater = Boolean(isSoloArena && gameState?.status === 'PLAYING');

  return (
    <MotionConfig reducedMotion="user">
      <main
        ref={soloShellRef}
        className={`caro-arena${isSoloTheater ? ' caro-arena--solo-theater' : ''}`}
        data-game-theme={effectiveType}
        style={{ '--arena-accent': meta.accentColor } as CSSProperties}
        id="room-main"
        tabIndex={-1}
      >
        <div className="arena-ambient-bg" aria-hidden="true" />
        <header className="caro-topbar">
          <div className="caro-topbar-left">
            <button type="button" className="caro-top-btn" onClick={handleLeaveRoom}>
              <ArrowLeft size={17} aria-hidden="true" />
              <span>Rời bàn</span>
            </button>

            <div className="caro-room-title-wrap">
              <h1>{gameState?.name ?? roomQuery.data?.name ?? meta.name}</h1>
              <span className="caro-rule-badge">
                {meta.name} · {gameState?.turnSeconds ?? meta.defaultTurnSeconds}s
              </span>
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

            {isSoloTheater && (
              <>
                <button
                  type="button"
                  className="caro-top-btn"
                  aria-expanded={soloDrawerOpen}
                  aria-controls="solo-room-drawer"
                  onClick={() => setSoloDrawerOpen((v) => !v)}
                >
                  <MessageSquare size={15} aria-hidden="true" />
                  <span>Phòng</span>
                  {soloUnreadChat > 0 && (
                    <span className="caro-unread-pill" aria-label={`${soloUnreadChat} tin nhắn chưa đọc`}>
                      {soloUnreadChat > 9 ? '9+' : soloUnreadChat}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="caro-icon-btn"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Phóng to toàn màn hình'}
                  title={isFullscreen ? 'Thu nhỏ màn hình' : 'Phóng to toàn màn hình'}
                >
                  {isFullscreen ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
                </button>
              </>
            )}

            <button
              type="button"
              className="caro-icon-btn"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-label={soundEnabled ? 'Tắt âm thanh bàn chơi' : 'Bật âm thanh bàn chơi'}
              title={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundEnabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
            </button>

            <span className={`caro-conn-badge caro-conn-badge--${wsSnapshot.connection}`}>
              {wsSnapshot.connection === 'connected' ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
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
          <section className="caro-stage" aria-label={`Khu vực bàn chơi ${meta.name}`}>
            {!isSoloTheater && (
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
            )}

            {wsSnapshot.error && (
              <div className="caro-inline-alert" role="alert">
                <span>{wsSnapshot.error}</span>
                <button type="button" onClick={() => clientRef.current?.clearError()}>Đóng</button>
              </div>
            )}

            {gameState ? (
              <div className="game-board-stage">
                {!['monopoly', 'ludo', 'werewolf', 'number-race', 'solo-arena'].includes(effectiveType) && (
                  <GameDuelStage3D
                    gameState={gameState}
                    mode={
                      effectiveType === 'reaction-battle'
                        ? 'reaction'
                        : effectiveType === 'math-duel' || effectiveType === 'word-duel'
                          ? 'quiz'
                          : 'duel'
                    }
                    emotesBySlot={wsSnapshot.emotesBySlot}
                  />
                )}
                <BoardComponent
                  gameState={gameState}
                  mySlot={mySlot}
                  canAct={canAct}
                  soundEnabled={soundEnabled}
                  emotesBySlot={wsSnapshot.emotesBySlot}
                  onAction={(actionType, payload) => clientRef.current?.sendAction(actionType, payload) ?? false}
                />

                {mySlot && wsSnapshot.connection === 'connected' && !(isSoloArena && soloPhase === 'SELECT') && (
                  <div
                    className={`game-emote-bar${isSoloTheater ? ' game-emote-bar--compact' : ''}`}
                    role="group"
                    aria-label="Thả biểu cảm nhanh"
                  >
                    {GAME_EMOTE_CODES.map((code) => (
                      <button
                        key={code}
                        type="button"
                        className="game-emote-btn"
                        disabled={emoteCooling}
                        title={EMOTE_META[code].label}
                        aria-label={`Thả biểu cảm ${EMOTE_META[code].label}`}
                        onClick={() => handleSendEmote(code)}
                      >
                        <span aria-hidden="true">{EMOTE_META[code].emoji}</span>
                        <span className="game-emote-label">{EMOTE_META[code].label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {gameState.status === 'FINISHED' && !resultDismissed && (
                  <GameResultModal
                    gameState={gameState}
                    meta={meta}
                    mySlot={mySlot}
                    onRematch={() => clientRef.current?.requestRematch()}
                    onDismiss={() => setResultDismissed(true)}
                    onLeave={handleLeaveRoom}
                  />
                )}
              </div>
            ) : (
              <div className="game-stage-loading">Đang đồng bộ bàn chơi…</div>
            )}
          </section>

          {isSoloTheater && soloDrawerOpen && (
            <button
              type="button"
              className="caro-drawer-backdrop"
              aria-label="Đóng bảng thông tin phòng"
              onClick={() => setSoloDrawerOpen(false)}
            />
          )}

          <aside
            id="solo-room-drawer"
            className={`caro-sidebar${isSoloTheater ? ` caro-sidebar--drawer${soloDrawerOpen ? ' is-open' : ''}` : ''}`}
            aria-label="Thông tin ván đấu và trò chuyện"
            aria-hidden={isSoloTheater && !soloDrawerOpen ? true : undefined}
          >
            {isSoloTheater && (
              <div className="caro-drawer-head">
                <strong>Thông tin phòng &amp; Trò chuyện</strong>
                <button
                  type="button"
                  className="caro-drawer-close"
                  aria-label="Đóng"
                  onClick={() => setSoloDrawerOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            )}
            <section className="caro-match-panel">
              <div
                className="caro-scoreboard"
                style={isMultiPlayer ? { gridTemplateColumns: `repeat(${roomSlots.length}, minmax(0, 1fr))` } : undefined}
                aria-label="Tỷ số bàn đấu"
              >
                {isMultiPlayer ? (
                  roomSlots.map((slot) => {
                    const cls = slot === 'P1' ? 'X' : slot === 'P2' ? 'O' : slot;
                    return (
                      <div key={slot} className="caro-score-col">
                        <span className={`caro-score-label caro-score-label--${cls}`}>{slot}</span>
                        <strong>{gameState?.scores[slot] ?? 0}</strong>
                      </div>
                    );
                  })
                ) : (
                  <>
                    <div className="caro-score-col">
                      <span className="caro-score-label caro-score-label--X">{meta.p1Label}</span>
                      <strong>{gameState?.scoreP1 ?? 0}</strong>
                    </div>
                    <div className="caro-score-col">
                      <span className="caro-score-label">Hòa</span>
                      <strong>{gameState?.draws ?? 0}</strong>
                    </div>
                    <div className="caro-score-col">
                      <span className="caro-score-label caro-score-label--O">{meta.p2Label}</span>
                      <strong>{gameState?.scoreP2 ?? 0}</strong>
                    </div>
                  </>
                )}
              </div>

              <div className="caro-seats-list">
                {roomSlots.map((slot) => {
                  const seat = gameState?.seats[slot] ?? null;
                  return (
                    <GamePlayerCard
                      key={slot}
                      slot={slot}
                      badge={slotBadge(slot)}
                      seat={seat}
                      isSelf={mySlot === slot}
                      isActiveTurn={Boolean(
                        gameState?.status === 'PLAYING'
                        && (gameState.currentTurn === slot || gameState.mode === 'SIMULTANEOUS'),
                      )}
                      remainingSec={remainingSec}
                      totalSec={gameState?.turnSeconds ?? meta.defaultTurnSeconds}
                      isHost={Boolean(seat && gameState?.hostUserId === seat.userId)}
                      canTakeSeat={canChangeSeat && !seat}
                      inMatchScore={showInMatchScores ? (gameState?.inMatchScores[slot] ?? 0) : null}
                      onTakeSeat={() => clientRef.current?.takeSeat(slot)}
                      canManageBots={canManageBots}
                      onAddBot={(diff) => clientRef.current?.addBot(slot, diff)}
                      onRemoveBot={() => clientRef.current?.removeBot(slot)}
                    />
                  );
                })}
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
                          ? `Đang chờ đối thủ (${rematchCount}/${Math.max(2, occupiedSlots.length)})`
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

            <GameChatBox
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
