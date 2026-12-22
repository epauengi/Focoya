import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Building2,
  Camera,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Dices,
  Gauge,
  KeyRound,
  Landmark,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import {
  playBuildThump,
  playCardFlip,
  playCoinChime,
  playDiceRoll,
  playJailClank,
  playMonopolySetFanfare,
  playPassGoChime,
  playPawnHop,
  playRentPaid,
} from '../engine/gameSound';
import { MONOPOLY_SLOTS, slotsForMaxPlayers, type MonopolySlot } from '../engine/gameTypes';
import type { GameBoardProps } from './boardTypes';
import { MonopolySceneController, type MonopolyCameraMode } from './monopoly/monopolyScene3D';
import {
  BOT_SPEED_OPTIONS,
  formatVnd,
  getGroupTileIndices,
  getPlayerColorGroupCounts,
  getTileCurrentRent,
  GROUP_COLORS,
  GROUP_LABELS,
  hasFullGroup,
  isBuyableTile,
  parseMonopolyState,
  PLAYER_COLORS,
  VIETNAM_TILES,
  type MonopolyBotSpeed,
  type MonopolyGameEvent,
  type MonopolyTileDef,
} from './monopoly/monopolyTypes';
import './monopoly/monopoly.css';

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function MiniDie({ value }: { value: number }) {
  const pips = PIP_LAYOUTS[value] ?? [4];
  const isRed = value === 1 || value === 4;
  return (
    <span className="mono-die-face" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          className={pips.includes(i) ? (isRed ? 'mono-pip is-red' : 'mono-pip') : undefined}
        />
      ))}
    </span>
  );
}

type CashDeltaToast = { id: number; amount: number };

const INITIAL_DELTAS: Record<MonopolySlot, CashDeltaToast | null> = {
  P1: null,
  P2: null,
  P3: null,
  P4: null,
};

const PHASE_LABELS: Record<string, string> = {
  ROLL: 'Đang tung xúc xắc…',
  BUY_DECISION: 'Đang cân nhắc mua đất…',
  MANAGE: 'Đang quản lý tài sản…',
  DEBT: 'Đang xử lý nợ!',
  FINISHED: 'Đã kết thúc',
};

const BANNER_EVENT_KINDS = new Set([
  'RENT',
  'PASS_GO',
  'MONOPOLY_SET',
  'BUY',
  'JAIL',
  'BANKRUPT',
  'TAX',
  'BUILD',
]);

function asMonopolySlot(slot: string | null | undefined): MonopolySlot | null {
  return slot && MONOPOLY_SLOTS.includes(slot as MonopolySlot) ? (slot as MonopolySlot) : null;
}

export function MonopolyBoard({
  gameState,
  mySlot: rawMySlot,
  canAct,
  soundEnabled,
  onAction,
}: GameBoardProps) {
  const mySlot = asMonopolySlot(rawMySlot);
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MonopolySceneController | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const onActionRef = useRef(onAction);

  const [webglFailed, setWebglFailed] = useState(false);
  const [cameraMode, setCameraMode] = useState<MonopolyCameraMode>('overview');
  const [selectedTileIdx, setSelectedTileIdx] = useState<number | null>(null);
  const [hoveredTileIdx, setHoveredTileIdx] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'deeds' | 'worth'>('deeds');
  const [logOpen, setLogOpen] = useState(false);
  const [dismissedCardSeq, setDismissedCardSeq] = useState<number>(0);
  const [diceShaking, setDiceShaking] = useState(false);
  const [cashDeltas, setCashDeltas] = useState<Record<MonopolySlot, CashDeltaToast | null>>(INITIAL_DELTAS);
  const [turnBanner, setTurnBanner] = useState<{ key: number; slot: MonopolySlot; label: string; isSelf: boolean } | null>(null);
  const [eventBanner, setEventBanner] = useState<MonopolyGameEvent | null>(null);

  const prevRollSeqRef = useRef<number | null>(null);
  const prevCardSeqRef = useRef<number | null>(null);
  const prevEventSeqRef = useRef<number | null>(null);
  const prevCashRef = useRef<Record<MonopolySlot, number> | null>(null);
  const prevTurnRef = useRef<MonopolySlot | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevWinnerRef = useRef<MonopolySlot | null>(null);
  const deltaIdRef = useRef(1);
  const turnBannerKeyRef = useRef(1);

  soundEnabledRef.current = soundEnabled;
  onActionRef.current = onAction;

  const mono = useMemo(() => parseMonopolyState(gameState.state), [gameState.state]);

  const prefersReducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  // Mount Three.js scene once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let ctrl: MonopolySceneController;
    try {
      ctrl = new MonopolySceneController(host, {
        onSelectTile: (tileIdx) => setSelectedTileIdx(tileIdx),
        onHoverTile: (tileIdx) => setHoveredTileIdx(tileIdx),
        onHopStep: (stepIdx) => playPawnHop(soundEnabledRef.current, stepIdx),
      });
      controllerRef.current = ctrl;
    } catch {
      setWebglFailed(true);
      return;
    }
    return () => {
      controllerRef.current = null;
      ctrl.dispose();
    };
  }, []);

  // Sync /character 3D avatars for all seats
  useEffect(() => {
    controllerRef.current?.syncCharacters(gameState.seats);
  }, [gameState.seats]);

  // Reset per-match sequence trackers & transient UI when a rematch starts (FINISHED -> PLAYING or seq drop)
  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = gameState.status;
    const isRematchStart = prevStatus === 'FINISHED' && gameState.status === 'PLAYING';
    const seqDropped = Boolean(
      mono && prevRollSeqRef.current !== null && mono.rollSeq < prevRollSeqRef.current,
    );
    if (isRematchStart || seqDropped) {
      prevRollSeqRef.current = null;
      prevCardSeqRef.current = null;
      prevEventSeqRef.current = null;
      prevCashRef.current = null;
      prevWinnerRef.current = null;
      setDismissedCardSeq(0);
      setEventBanner(null);
      setTurnBanner(null);
      setSelectedTileIdx(null);
      setCashDeltas(INITIAL_DELTAS);
    }
  }, [gameState.status, mono]);

  // Sync game state, structured event cues, cash deltas, and celebratory VFX
  useEffect(() => {
    if (!mono) return;
    controllerRef.current?.syncState(mono, gameState.currentTurn);

    // Dice roll cue + 2D mini-die shake
    if (prevRollSeqRef.current !== null && mono.rollSeq > prevRollSeqRef.current) {
      playDiceRoll(soundEnabled);
      setDiceShaking(true);
      const t = window.setTimeout(() => setDiceShaking(false), 480);
      prevRollSeqRef.current = mono.rollSeq;
      return () => window.clearTimeout(t);
    }
    prevRollSeqRef.current = mono.rollSeq;
  }, [mono, gameState.currentTurn, soundEnabled]);

  useEffect(() => {
    if (!mono) return;

    // Card flip cue + auto-dismiss timer
    const cardSeq = mono.lastCard?.seq ?? 0;
    if (prevCardSeqRef.current !== null && cardSeq > prevCardSeqRef.current) {
      playCardFlip(soundEnabled);
    }
    prevCardSeqRef.current = cardSeq;

    // Cash delta floating toasts per player slot
    const prevCash = prevCashRef.current;
    if (prevCash) {
      const updates: Partial<Record<MonopolySlot, CashDeltaToast>> = {};
      for (const slot of MONOPOLY_SLOTS) {
        const diff = mono.players[slot].cash - prevCash[slot];
        if (diff !== 0 && mono.turnOrder.includes(slot)) {
          updates[slot] = { id: deltaIdRef.current++, amount: diff };
        }
      }
      if (Object.keys(updates).length > 0) {
        setCashDeltas((cur) => ({ ...cur, ...updates }));
        const idsToClear = { ...updates };
        window.setTimeout(() => {
          setCashDeltas((cur) => {
            const next = { ...cur };
            for (const slot of Object.keys(idsToClear) as MonopolySlot[]) {
              if (next[slot]?.id === idsToClear[slot]?.id) {
                next[slot] = null;
              }
            }
            return next;
          });
        }, 1650);
      }
    }
    prevCashRef.current = {
      P1: mono.players.P1.cash,
      P2: mono.players.P2.cash,
      P3: mono.players.P3.cash,
      P4: mono.players.P4.cash,
    };

    // Structured domain events -> audio, coin burst, confetti, spotlight banner
    const evt = mono.lastEvent;
    if (evt && prevEventSeqRef.current !== null && evt.seq > prevEventSeqRef.current) {
      if (evt.kind === 'PASS_GO') {
        playPassGoChime(soundEnabled);
        controllerRef.current?.spawnCoinBurst(0);
      } else if (evt.kind === 'BUY') {
        playCoinChime(soundEnabled);
        if (evt.actor) controllerRef.current?.triggerCelebrate(evt.actor);
        if (evt.tileIndex !== null) controllerRef.current?.spawnCoinBurst(evt.tileIndex);
      } else if (evt.kind === 'BUILD') {
        playBuildThump(soundEnabled);
      } else if (evt.kind === 'RENT') {
        playRentPaid(soundEnabled);
      } else if (evt.kind === 'JAIL') {
        playJailClank(soundEnabled);
      } else if (evt.kind === 'MONOPOLY_SET') {
        playMonopolySetFanfare(soundEnabled);
        if (evt.actor) controllerRef.current?.triggerCelebrate(evt.actor);
        if (evt.tileIndex !== null) controllerRef.current?.spawnCoinBurst(evt.tileIndex);
        if (!prefersReducedMotion) {
          void confetti({
            particleCount: 48,
            spread: 62,
            origin: { y: 0.45 },
            colors: ['#F3C65D', '#D49B35', '#FEF3C7', '#10B981'],
          });
        }
      }

      if (BANNER_EVENT_KINDS.has(evt.kind)) {
        setEventBanner(evt);
        const capturedSeq = evt.seq;
        window.setTimeout(() => {
          setEventBanner((cur) => (cur?.seq === capturedSeq ? null : cur));
        }, 2800);
      }
    }
    prevEventSeqRef.current = evt?.seq ?? 0;

    // Winner celebration
    const winnerSlot = asMonopolySlot(gameState.winner);
    if (winnerSlot && winnerSlot !== prevWinnerRef.current) {
      controllerRef.current?.triggerCelebrate(winnerSlot);
    }
    prevWinnerRef.current = winnerSlot;
  }, [mono, gameState.winner, soundEnabled, prefersReducedMotion]);

  // Turn transition spotlight pill
  useEffect(() => {
    const turnSlot = asMonopolySlot(gameState.currentTurn);
    if (gameState.status !== 'PLAYING' || !turnSlot) {
      prevTurnRef.current = turnSlot;
      return;
    }
    if (prevTurnRef.current !== null && prevTurnRef.current !== turnSlot) {
      const slot = turnSlot;
      const isSelf = mySlot === slot;
      const name = gameState.seats[slot]?.displayName ?? slot;
      const key = turnBannerKeyRef.current++;
      setTurnBanner({
        key,
        slot,
        label: isSelf ? 'Lượt của bạn!' : `Lượt của ${name}`,
        isSelf,
      });
      const timer = window.setTimeout(() => {
        setTurnBanner((cur) => (cur?.key === key ? null : cur));
      }, 2200);
      prevTurnRef.current = slot;
      return () => window.clearTimeout(timer);
    }
    prevTurnRef.current = turnSlot;
  }, [gameState.status, gameState.currentTurn, gameState.seats, mySlot]);

  // Auto-dismiss Chance / Community Chest card (4.0s for bot draws, 6.5s for human draws)
  const activeCard = mono?.lastCard && mono.lastCard.seq > dismissedCardSeq ? mono.lastCard : null;
  const activeCardIsBot = activeCard ? Boolean(gameState.seats[activeCard.actor]?.bot) : false;
  const cardDurationMs = activeCardIsBot ? 4000 : 6500;

  useEffect(() => {
    if (!activeCard) return;
    const seq = activeCard.seq;
    const id = window.setTimeout(() => {
      setDismissedCardSeq((cur) => Math.max(cur, seq));
    }, cardDurationMs);
    return () => window.clearTimeout(id);
  }, [activeCard, cardDurationMs]);

  useEffect(() => {
    controllerRef.current?.setSelectedTile(selectedTileIdx);
    if (selectedTileIdx !== null) {
      controllerRef.current?.focusTile(selectedTileIdx);
    }
  }, [selectedTileIdx]);

  const handleCameraChange = (mode: MonopolyCameraMode) => {
    setCameraMode(mode);
    controllerRef.current?.setCameraMode(mode);
  };

  const handleBotSpeedChange = (speed: MonopolyBotSpeed) => {
    onAction('SET_BOT_SPEED', { speed });
  };

  const myPlayer = mono && mySlot ? mono.players[mySlot] : null;
  const activeTurn = gameState.currentTurn;
  const isMyTurn = Boolean(canAct && activeTurn && mySlot === activeTurn);

  const pendingTileDef = mono?.pendingTile !== null && mono?.pendingTile !== undefined
    ? VIETNAM_TILES[mono.pendingTile]
    : null;

  const selectedTileDef: MonopolyTileDef | null =
    selectedTileIdx !== null ? VIETNAM_TILES[selectedTileIdx] : null;

  const hoveredTileDef: MonopolyTileDef | null =
    hoveredTileIdx !== null ? VIETNAM_TILES[hoveredTileIdx] : null;

  const ownedTileList = useMemo(() => {
    if (!mono || !mySlot) return [];
    return VIETNAM_TILES.filter((t) => mono.owners[t.index] === mySlot);
  }, [mono, mySlot]);

  const groupedOwnedTiles = useMemo(() => {
    const groups = new Map<string, MonopolyTileDef[]>();
    for (const tile of ownedTileList) {
      const key = tile.group ?? 'other';
      const list = groups.get(key) ?? [];
      list.push(tile);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).map(([group, tiles]) => ({
      group,
      label: GROUP_LABELS[group] ?? group,
      color: GROUP_COLORS[group] ?? '#64748b',
      tiles,
      totalInGroup: getGroupTileIndices(group).length,
      complete: Boolean(mono && mySlot && MONOPOLY_SLOTS.includes(mySlot as MonopolySlot) && hasFullGroup(mono.owners, mySlot as MonopolySlot, group)),
    }));
  }, [ownedTileList, mono, mySlot]);

  const displaySlots: MonopolySlot[] = useMemo(() => {
    if (!mono) return [];
    return gameState.status === 'WAITING'
      ? slotsForMaxPlayers(gameState.maxPlayers).filter((s): s is MonopolySlot => MONOPOLY_SLOTS.includes(s as MonopolySlot) && Boolean(gameState.seats[s]))
      : mono.turnOrder;
  }, [mono, gameState.status, gameState.maxPlayers, gameState.seats]);

  const hasAnyBot = useMemo(
    () => displaySlots.some((slot) => Boolean(gameState.seats[slot]?.bot)),
    [displaySlots, gameState.seats],
  );

  const netWorthLeaderboard = useMemo(() => {
    if (!mono) return [];
    return [...mono.turnOrder]
      .map((slot) => {
        const ps = mono.players[slot];
        const assetValue = Math.max(0, ps.netWorth - Math.max(0, ps.cash));
        const completedSets = getPlayerColorGroupCounts(mono, slot).filter((g) => g.complete).length;
        return {
          slot,
          name: gameState.seats[slot]?.displayName ?? slot,
          cash: Math.max(0, ps.cash),
          assetValue,
          netWorth: ps.eliminated ? 0 : Math.max(0, ps.netWorth),
          ownedCount: ps.ownedCount,
          completedSets,
          eliminated: ps.eliminated,
        };
      })
      .sort((a, b) => b.netWorth - a.netWorth);
  }, [mono, gameState.seats]);

  const maxNetWorth = Math.max(1500, ...netWorthLeaderboard.map((r) => r.netWorth));

  // Keyboard shortcuts (ignoring editable controls)
  const monoPhase = mono?.phase;
  const myCash = myPlayer?.cash ?? 0;
  const pendingPrice = pendingTileDef?.price ?? 0;

  const handleShortcutKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target
        && (target.tagName === 'INPUT'
          || target.tagName === 'TEXTAREA'
          || target.tagName === 'SELECT'
          || target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setSelectedTileIdx(null);
        setDrawerOpen(false);
        return;
      }
      if (key === 'p' && mySlot && gameState.status === 'PLAYING') {
        e.preventDefault();
        setDrawerOpen((v) => !v);
        return;
      }
      if (!isMyTurn || !monoPhase) return;
      if (e.code === 'Space') {
        if (monoPhase === 'ROLL') {
          e.preventDefault();
          onActionRef.current('ROLL_DICE');
        } else if (monoPhase === 'MANAGE') {
          e.preventDefault();
          onActionRef.current('END_TURN');
        }
      } else if (key === 'b' && monoPhase === 'BUY_DECISION' && myCash >= pendingPrice) {
        e.preventDefault();
        onActionRef.current('BUY_PROPERTY');
      } else if (key === 's' && monoPhase === 'BUY_DECISION') {
        e.preventDefault();
        onActionRef.current('SKIP_PROPERTY');
      }
    },
    [isMyTurn, monoPhase, myCash, pendingPrice, mySlot, gameState.status],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleShortcutKeyDown);
    return () => window.removeEventListener('keydown', handleShortcutKeyDown);
  }, [handleShortcutKeyDown]);

  if (!mono) {
    return (
      <div className="mono-root" style={{ display: 'grid', placeItems: 'center' }}>
        <p className="mono-dock-status">Đang tải bàn cờ Việt Nam 3D…</p>
      </div>
    );
  }

  const recentLogs = mono.logs.slice(-6).reverse();
  const isDoublesNow = mono.rollSeq > 0 && mono.dice[0] === mono.dice[1];
  const activeSeatName = activeTurn ? (gameState.seats[activeTurn]?.displayName ?? activeTurn) : '';

  const computeTileActions = (tile: MonopolyTileDef) => {
    const owner = mono.owners[tile.index];
    const isOwner = Boolean(mySlot && owner === mySlot);
    const level = mono.houses[tile.index];
    const isMortgaged = mono.mortgaged[tile.index];
    const groupIndices = getGroupTileIndices(tile.group);
    const hasMonopoly = Boolean(mySlot && hasFullGroup(mono.owners, mySlot, tile.group));
    const groupHasMortgaged = groupIndices.some((i) => mono.mortgaged[i]);
    const groupHasHouses = groupIndices.some((i) => mono.houses[i] > 0);
    const minHouse = groupIndices.length ? Math.min(...groupIndices.map((i) => mono.houses[i])) : 0;
    const maxHouse = groupIndices.length ? Math.max(...groupIndices.map((i) => mono.houses[i])) : 0;
    const phase = mono.phase;
    const cash = myPlayer?.cash ?? 0;

    const canBuild =
      isMyTurn && isOwner && tile.type === 'PROPERTY'
      && (phase === 'ROLL' || phase === 'MANAGE')
      && hasMonopoly && !groupHasMortgaged && level < 5
      && level <= minHouse && cash >= tile.houseCost;

    const canSell =
      isMyTurn && isOwner && tile.type === 'PROPERTY'
      && (phase === 'ROLL' || phase === 'MANAGE' || phase === 'BUY_DECISION' || phase === 'DEBT')
      && level > 0 && level >= maxHouse;

    const canMortgage =
      isMyTurn && isOwner && isBuyableTile(tile)
      && (phase === 'ROLL' || phase === 'MANAGE' || phase === 'BUY_DECISION' || phase === 'DEBT')
      && !isMortgaged && (tile.type !== 'PROPERTY' || !groupHasHouses);

    const unmortgageCost = Math.ceil(tile.price * 0.55);
    const canUnmortgage =
      isMyTurn && isOwner && isBuyableTile(tile)
      && (phase === 'ROLL' || phase === 'MANAGE')
      && isMortgaged && cash >= unmortgageCost;

    return {
      owner,
      isOwner,
      level,
      isMortgaged,
      hasMonopoly,
      canBuild,
      canSell,
      canMortgage,
      canUnmortgage,
      unmortgageCost,
      mortgageGain: Math.floor(tile.price / 2),
      sellGain: Math.floor(tile.houseCost / 2),
    };
  };

  // Buy decision spotlight metadata
  const showBuySpotlight = Boolean(
    gameState.status === 'PLAYING'
    && isMyTurn
    && mono.phase === 'BUY_DECISION'
    && pendingTileDef
    && myPlayer
    && !drawerOpen
    && !selectedTileDef,
  );
  const buyGroupIndices = pendingTileDef ? getGroupTileIndices(pendingTileDef.group) : [];
  const buyOwnedInGroup = mySlot && pendingTileDef
    ? buyGroupIndices.filter((i) => mono.owners[i] === mySlot).length
    : 0;
  const buyCompletesSet = Boolean(
    pendingTileDef?.type === 'PROPERTY'
    && buyGroupIndices.length > 0
    && buyOwnedInGroup === buyGroupIndices.length - 1,
  );

  return (
    <div className="mono-root" role="region" aria-label="Bàn cờ Cờ Tỷ Phú Việt Nam 3D">
      {!webglFailed ? (
        <div ref={hostRef} className="mono-canvas-host" />
      ) : (
        <div className="mono-fallback-grid">
          {VIETNAM_TILES.map((tile) => {
            const owner = mono.owners[tile.index];
            return (
              <button
                key={tile.index}
                type="button"
                className="mono-fallback-tile"
                style={{ borderTop: `4px solid ${tile.groupColor}` }}
                onClick={() => setSelectedTileIdx(tile.index)}
              >
                <strong>{tile.index}. {tile.name}</strong>
                <div style={{ fontSize: 11, opacity: 0.8 }}>
                  {tile.price > 0 ? formatVnd(tile.price) : tile.subtitle}
                  {owner ? ` · ${owner}` : ''}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Top HUD: Players Strip + Compact Control Row */}
      <div className="mono-hud-top">
        <div className="mono-players-strip">
          {displaySlots.map((slot) => {
            const seat = gameState.seats[slot];
            const ps = mono.players[slot];
            const isTurn = activeTurn === slot && gameState.status === 'PLAYING';
            const tileHere = VIETNAM_TILES[ps.position];
            const groupPips = getPlayerColorGroupCounts(mono, slot);
            const delta = cashDeltas[slot];
            return (
              <div
                key={slot}
                className={`mono-player-pill mono-player-pill--${slot}${isTurn ? ' is-active' : ''}${ps.eliminated ? ' is-eliminated' : ''}`}
              >
                <div className="mono-avatar-wrap">
                  <ProfileAvatar
                    className="mono-avatar"
                    avatarKey={seat?.avatarKey ?? null}
                    displayName={seat?.displayName ?? slot}
                  />
                  <span className="mono-slot-dot">{slot.slice(1)}</span>
                </div>
                <div className="mono-player-meta">
                  <div className="mono-player-name-row">
                    <span className="mono-player-name">
                      {seat?.displayName ?? `Người chơi ${slot.slice(1)}`}
                    </span>
                    {mySlot === slot && (
                      <span className="mono-role-tag mono-role-tag--self">Bạn</span>
                    )}
                    {seat?.bot && <span className="mono-role-tag">BOT</span>}
                  </div>
                  <div className="mono-cash-row">
                    <span className="mono-player-cash">
                      {ps.eliminated ? 'Đã loại' : formatVnd(ps.cash)}
                    </span>
                    <AnimatePresence>
                      {delta && (
                        <motion.span
                          key={delta.id}
                          className={`mono-cash-delta ${delta.amount > 0 ? 'mono-cash-delta--pos' : 'mono-cash-delta--neg'}`}
                          initial={{ opacity: 0, y: 6, scale: 0.9 }}
                          animate={{ opacity: 1, y: -2, scale: 1 }}
                          exit={{ opacity: 0, y: -14 }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                        >
                          {delta.amount > 0 ? `+${formatVnd(delta.amount)}` : formatVnd(delta.amount)}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <span className="mono-player-sub">
                    {ps.eliminated ? (
                      <span className="mono-badge mono-badge--out">Phá sản</span>
                    ) : isTurn ? (
                      <span className="mono-player-phase">{PHASE_LABELS[mono.phase] ?? tileHere.name}</span>
                    ) : (
                      <>
                        <span>{ps.ownedCount} đất</span>
                        <span>·</span>
                        <span title="Vị trí hiện tại">{tileHere.name}</span>
                        {ps.inJail && <span className="mono-badge mono-badge--jail">Tù</span>}
                        {ps.jailCards > 0 && <span className="mono-badge mono-badge--card">×{ps.jailCards}</span>}
                      </>
                    )}
                  </span>
                  {!ps.eliminated && groupPips.length > 0 && (
                    <div className="mono-group-pips" aria-label="Bộ màu đang sở hữu">
                      {groupPips.map((g) => (
                        <span
                          key={g.group}
                          className={`mono-group-pip${g.complete ? ' is-complete' : ''}`}
                          title={`${GROUP_LABELS[g.group]}: ${g.owned}/${g.total}`}
                        >
                          <span className="mono-group-pip-dot" style={{ background: g.color }} />
                          <span>{g.owned}/{g.total}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mono-hud-controls">
          <span className="mono-round-pill">
            {mono.maxRounds > 0 ? `Vòng ${mono.round}/${mono.maxRounds}` : `Vòng ${mono.round}`}
          </span>

          <div className="mono-cam-switch" role="group" aria-label="Góc nhìn camera 3D">
            <span className="mono-switch-label">
              <Camera size={12} aria-hidden="true" />
              <span>Góc</span>
            </span>
            {(
              [
                ['overview', 'Toàn cảnh'],
                ['follow', 'Theo dõi'],
                ['top', 'Trên xuống'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`mono-cam-btn${cameraMode === mode ? ' is-active' : ''}`}
                aria-pressed={cameraMode === mode}
                onClick={() => handleCameraChange(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          {hasAnyBot && gameState.status === 'PLAYING' && mySlot && (
            <div className="mono-cam-switch" role="group" aria-label="Tốc độ lượt Bot">
              <span className="mono-switch-label">
                <Gauge size={12} aria-hidden="true" />
                <span>Bot</span>
              </span>
              {BOT_SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`mono-cam-btn${mono.botSpeed === opt.value ? ' is-active' : ''}`}
                  aria-pressed={mono.botSpeed === opt.value}
                  onClick={() => handleBotSpeedChange(opt.value)}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          )}

          {gameState.status === 'WAITING' && (
            <Link to="/character" className="mono-char-link">
              <UserCheck size={12} aria-hidden="true" />
              <span>Đổi ngoại hình /character</span>
            </Link>
          )}
        </div>
      </div>

      {/* Turn Transition & Structured Event Spotlight */}
      <div className="mono-spotlight-stack" aria-live="polite">
        <AnimatePresence>
          {turnBanner && !activeCard && (
            <motion.div
              key={turnBanner.key}
              className={`mono-turn-pill${turnBanner.isSelf ? ' is-self' : ''}`}
              initial={{ opacity: 0, y: -12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            >
              <span
                className="mono-turn-dot"
                style={{ background: PLAYER_COLORS[turnBanner.slot] }}
              />
              <span>{turnBanner.label}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {eventBanner && !activeCard && (
            <motion.div
              key={eventBanner.seq}
              className={`mono-event-banner mono-event-banner--${eventBanner.kind}`}
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {eventBanner.kind === 'MONOPOLY_SET' || eventBanner.kind === 'PASS_GO' ? (
                <Crown size={16} color="#fde68a" aria-hidden="true" />
              ) : eventBanner.kind === 'RENT' || eventBanner.kind === 'TAX' ? (
                <Coins size={16} color="#fda4af" aria-hidden="true" />
              ) : eventBanner.kind === 'JAIL' || eventBanner.kind === 'BANKRUPT' ? (
                <ShieldAlert size={16} color="#fda4af" aria-hidden="true" />
              ) : (
                <Building2 size={16} color="#fde68a" aria-hidden="true" />
              )}
              <div className="mono-event-body">
                <strong>{eventBanner.headline}</strong>
                <span>
                  {eventBanner.actor ? (gameState.seats[eventBanner.actor]?.displayName ?? eventBanner.actor) : ''}
                  {eventBanner.target ? ` → ${gameState.seats[eventBanner.target]?.displayName ?? eventBanner.target}` : ''}
                  {eventBanner.detail ? ` · ${eventBanner.detail}` : ''}
                </span>
              </div>
              {eventBanner.amount !== null && eventBanner.amount !== 0 && (
                <span className={`mono-event-amt ${eventBanner.amount > 0 && eventBanner.kind !== 'RENT' ? 'is-pos' : 'is-neg'}`}>
                  {eventBanner.kind === 'RENT'
                    ? formatVnd(eventBanner.amount)
                    : eventBanner.amount > 0
                      ? `+${formatVnd(eventBanner.amount)}`
                      : formatVnd(eventBanner.amount)}
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Animated Chance / Community Chest Card Reveal */}
      <AnimatePresence>
        {activeCard && gameState.status === 'PLAYING' && (
          <motion.div
            key={activeCard.seq}
            className={`mono-card-toast mono-card-toast--${activeCard.deck}`}
            role="status"
            initial={{ opacity: 0, y: -16, scale: 0.9, rotateX: prefersReducedMotion ? 0 : -14 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: -12, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          >
            <div className="mono-card-head">
              <h4>{activeCard.title}</h4>
              <button
                type="button"
                className="mono-icon-close"
                aria-label="Đóng thẻ"
                onClick={() => setDismissedCardSeq(activeCard.seq)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="mono-card-meta">
              <Sparkles size={13} aria-hidden="true" />
              <span>
                {activeCard.deck === 'CHANCE' ? 'Thẻ Cơ Hội' : 'Thẻ Khí Vận'}
                {' · '}
                {gameState.seats[activeCard.actor]?.displayName ?? activeCard.actor}
              </span>
            </div>
            <p>{activeCard.description}</p>
            <div className="mono-card-timer" aria-hidden="true">
              <motion.div
                className="mono-card-timer-fill"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: cardDurationMs / 1000, ease: 'linear' }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contextual Buy Decision Sổ Đỏ Spotlight Card */}
      <AnimatePresence>
        {showBuySpotlight && pendingTileDef && myPlayer && (
          <motion.aside
            key={pendingTileDef.index}
            className="mono-buy-spotlight"
            aria-label={`Quyết định mua ${pendingTileDef.name}`}
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          >
            <div className="mono-buy-banner" style={{ background: pendingTileDef.groupColor }}>
              <div>
                <h3>{pendingTileDef.name}</h3>
                <small>
                  {pendingTileDef.subtitle}
                  {pendingTileDef.group ? ` · ${GROUP_LABELS[pendingTileDef.group]}` : ''}
                </small>
              </div>
              <button
                type="button"
                className="mono-icon-close"
                aria-label="Xem bảng thuê đầy đủ"
                title="Xem bảng thuê đầy đủ"
                onClick={() => setSelectedTileIdx(pendingTileDef.index)}
              >
                <Landmark size={14} />
              </button>
            </div>

            <div className="mono-buy-body">
              {buyGroupIndices.length > 0 && (
                <div className={`mono-set-meter${buyCompletesSet ? ' is-complete' : ''}`}>
                  <span>
                    {buyCompletesSet
                      ? 'Đủ bộ màu ×2 tiền thuê!'
                      : `Tiến độ bộ: ${buyOwnedInGroup}/${buyGroupIndices.length} ô`}
                  </span>
                  {buyCompletesSet && <Crown size={14} aria-hidden="true" />}
                </div>
              )}

              {pendingTileDef.type === 'PROPERTY' && (
                <div className="mono-buy-rents">
                  <div className="mono-buy-rent-item">
                    <span>Đất trống</span>
                    <strong>{formatVnd(pendingTileDef.rents[0])}</strong>
                  </div>
                  <div className="mono-buy-rent-item">
                    <span>Đủ bộ (×2)</span>
                    <strong>{formatVnd(pendingTileDef.rents[0] * 2)}</strong>
                  </div>
                  <div className="mono-buy-rent-item">
                    <span>1 nhà phố</span>
                    <strong>{formatVnd(pendingTileDef.rents[1])}</strong>
                  </div>
                  <div className="mono-buy-rent-item">
                    <span>Khách sạn</span>
                    <strong>{formatVnd(pendingTileDef.rents[5])}</strong>
                  </div>
                </div>
              )}

              {pendingTileDef.type === 'RAILROAD' && (
                <div className="mono-buy-rents">
                  <div className="mono-buy-rent-item">
                    <span>1 nhà ga</span>
                    <strong>25 Tr</strong>
                  </div>
                  <div className="mono-buy-rent-item">
                    <span>4 nhà ga</span>
                    <strong>200 Tr</strong>
                  </div>
                </div>
              )}

              {pendingTileDef.type === 'UTILITY' && (
                <div style={{ fontSize: 11.5, color: '#475569' }}>
                  1 tiện ích: <strong>4× xúc xắc</strong> · 2 tiện ích: <strong>10× xúc xắc</strong>
                </div>
              )}

              <div className="mono-cash-preview">
                <span>Giá: {formatVnd(pendingTileDef.price)}</span>
                <span className={myPlayer.cash < pendingTileDef.price ? 'is-short' : undefined}>
                  {myPlayer.cash >= pendingTileDef.price
                    ? `Còn lại: ${formatVnd(myPlayer.cash - pendingTileDef.price)}`
                    : `Thiếu ${formatVnd(pendingTileDef.price - myPlayer.cash)}`}
                </span>
              </div>

              <div className="mono-buy-actions">
                <button
                  type="button"
                  className="mono-btn mono-btn--gold"
                  disabled={myPlayer.cash < pendingTileDef.price}
                  onClick={() => onAction('BUY_PROPERTY')}
                >
                  <Building2 size={15} aria-hidden="true" />
                  <span>Mua ngay</span>
                  <span className="mono-kbd">B</span>
                </button>
                <button
                  type="button"
                  className="mono-btn"
                  onClick={() => onAction('SKIP_PROPERTY')}
                >
                  <span>Bỏ qua</span>
                  <span className="mono-kbd">S</span>
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Live 3D Tile Hover Tooltip */}
      {hoveredTileDef && !selectedTileDef && !drawerOpen && !showBuySpotlight && (
        <div className="mono-hover-tooltip" role="tooltip">
          <div className="mono-hover-head">
            <span className="mono-hover-swatch" style={{ background: hoveredTileDef.groupColor }} />
            <div>
              <strong>{hoveredTileDef.name}</strong>
              <small>
                {hoveredTileDef.group ? GROUP_LABELS[hoveredTileDef.group] : hoveredTileDef.subtitle}
              </small>
            </div>
          </div>
          {(isBuyableTile(hoveredTileDef) || hoveredTileDef.price > 0) && (
            <div className="mono-hover-stats">
              <span>
                {mono.owners[hoveredTileDef.index]
                  ? `Chủ: ${gameState.seats[mono.owners[hoveredTileDef.index]!]?.displayName ?? mono.owners[hoveredTileDef.index]}`
                  : 'Chưa có chủ'}
              </span>
              <strong>
                {mono.mortgaged[hoveredTileDef.index]
                  ? 'Thế chấp'
                  : mono.owners[hoveredTileDef.index]
                    ? `Thuê ${formatVnd(getTileCurrentRent(hoveredTileDef, mono) ?? 0)}`
                    : formatVnd(hoveredTileDef.price)}
              </strong>
            </div>
          )}
        </div>
      )}

      {/* Compact Activity Ticker */}
      {recentLogs.length > 0 && (
        <div className="mono-log-box">
          <button
            type="button"
            className="mono-log-toggle"
            onClick={() => setLogOpen((o) => !o)}
          >
            <span>Diễn biến mới nhất ({mono.logs.length})</span>
            {logOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
          {logOpen && (
            <ul className="mono-log-list">
              {recentLogs.map((log) => (
                <li
                  key={log.seq}
                  className={log.tone === 'good' ? 'is-good' : log.tone === 'warn' ? 'is-warn' : undefined}
                >
                  {log.actor ? <strong>{gameState.seats[log.actor]?.displayName ?? log.actor}: </strong> : null}
                  {log.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Bottom Action Dock */}
      <div className="mono-dock">
        <div className="mono-dock-left">
          <div className={`mono-dice-pair${diceShaking ? ' is-rolling' : ''}`} aria-label={`Xúc xắc: ${mono.dice[0]} và ${mono.dice[1]}`}>
            <MiniDie value={mono.dice[0]} />
            <MiniDie value={mono.dice[1]} />
            {isDoublesNow && <span className="mono-doubles-tag">Đôi!</span>}
          </div>

          {gameState.status === 'PLAYING' && (
            <div className="mono-phase-steps" aria-label="Tiến trình lượt">
              <span className={`mono-phase-step${mono.phase === 'ROLL' ? ' is-active' : ' is-done'}`}>
                Tung
              </span>
              <ArrowRight size={11} aria-hidden="true" />
              <span className={`mono-phase-step${mono.phase === 'BUY_DECISION' ? ' is-active' : mono.phase === 'MANAGE' || mono.phase === 'DEBT' ? ' is-done' : ''}`}>
                Quyết định
              </span>
              <ArrowRight size={11} aria-hidden="true" />
              <span className={`mono-phase-step${mono.phase === 'MANAGE' || mono.phase === 'DEBT' ? ' is-active' : ''}`}>
                Quản lý
              </span>
            </div>
          )}
        </div>

        <div className="mono-dock-actions">
          {gameState.status !== 'PLAYING' ? (
            <span className="mono-dock-status">
              {gameState.status === 'WAITING'
                ? 'Nhấn "Sẵn sàng" ở cột bên phải để bắt đầu ván Cờ Tỷ Phú Việt Nam.'
                : 'Ván đấu đã kết thúc. Nhấn vào bất kỳ ô đất nào để xem chi tiết.'}
            </span>
          ) : myPlayer?.eliminated ? (
            <span className="mono-dock-status">
              Bạn đã phá sản — đang theo dõi phần còn lại của ván đấu.
            </span>
          ) : !isMyTurn ? (
            <>
              <span className="mono-dock-status">
                {activeSeatName} · {PHASE_LABELS[mono.phase] ?? 'Đang chơi…'}
              </span>
              {mySlot && (
                <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
                  <Landmark size={15} />
                  <span>Sổ đỏ ({ownedTileList.length})</span>
                  <span className="mono-kbd">P</span>
                </button>
              )}
            </>
          ) : mono.phase === 'ROLL' && myPlayer ? (
            <>
              {myPlayer.inJail && (
                <>
                  <button
                    type="button"
                    className="mono-btn"
                    disabled={myPlayer.cash < 50}
                    onClick={() => onAction('PAY_JAIL_FINE')}
                  >
                    Trả 50 Tr ra tù
                  </button>
                  {myPlayer.jailCards > 0 && (
                    <button
                      type="button"
                      className="mono-btn mono-btn--jade"
                      onClick={() => onAction('USE_JAIL_CARD')}
                    >
                      <KeyRound size={15} />
                      <span>Dùng thẻ ra tù</span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                className="mono-btn mono-btn--gold"
                onClick={() => onAction('ROLL_DICE')}
              >
                <Dices size={17} />
                <span>{myPlayer.inJail ? 'Tung đôi để ra tù' : 'Tung xúc xắc'}</span>
                <span className="mono-kbd">Space</span>
              </button>
              <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
                <Landmark size={15} />
                <span>Sổ đỏ ({ownedTileList.length})</span>
                <span className="mono-kbd">P</span>
              </button>
            </>
          ) : mono.phase === 'BUY_DECISION' && pendingTileDef && myPlayer ? (
            <>
              <button
                type="button"
                className="mono-btn mono-btn--gold"
                disabled={myPlayer.cash < pendingTileDef.price}
                onClick={() => onAction('BUY_PROPERTY')}
              >
                <Building2 size={15} />
                <span>Mua {pendingTileDef.name} ({formatVnd(pendingTileDef.price)})</span>
              </button>
              <button type="button" className="mono-btn" onClick={() => onAction('SKIP_PROPERTY')}>
                Bỏ qua
              </button>
              <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
                <Landmark size={15} />
                <span>Sổ đỏ</span>
              </button>
            </>
          ) : mono.phase === 'DEBT' && myPlayer ? (
            <>
              <span className="mono-dock-status" style={{ color: '#fcd34d' }}>
                <ShieldAlert size={15} aria-hidden="true" />
                Đang nợ {formatVnd(-myPlayer.cash)} — bán nhà hoặc thế chấp
              </span>
              <button type="button" className="mono-btn mono-btn--gold" onClick={() => { setDrawerTab('deeds'); setDrawerOpen(true); }}>
                <Landmark size={15} />
                <span>Quản lý tài sản</span>
              </button>
              <button type="button" className="mono-btn mono-btn--danger" onClick={() => onAction('DECLARE_BANKRUPTCY')}>
                Phá sản
              </button>
            </>
          ) : (
            <>
              <button type="button" className="mono-btn" onClick={() => setDrawerOpen((v) => !v)}>
                <Landmark size={15} />
                <span>Sổ đỏ & Xây nhà ({ownedTileList.length})</span>
                <span className="mono-kbd">P</span>
              </button>
              <button
                type="button"
                className="mono-btn mono-btn--gold"
                onClick={() => onAction('END_TURN')}
              >
                <span>{mono.extraRollPending && !myPlayer?.inJail ? 'Tung tiếp (Đôi!)' : 'Kết thúc lượt'}</span>
                <span className="mono-kbd">Space</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Upgraded Portfolio & Net Worth Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.aside
            className="mono-drawer"
            aria-label="Sổ đỏ và Bảng tài sản"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <div className="mono-drawer-head">
              <h3>Tài sản & Sổ đỏ</h3>
              <button type="button" className="mono-icon-close" aria-label="Đóng danh sách" onClick={() => setDrawerOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <div className="mono-drawer-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'deeds'}
                className={`mono-drawer-tab${drawerTab === 'deeds' ? ' is-active' : ''}`}
                onClick={() => setDrawerTab('deeds')}
              >
                Sổ đỏ của tôi ({ownedTileList.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'worth'}
                className={`mono-drawer-tab${drawerTab === 'worth' ? ' is-active' : ''}`}
                onClick={() => setDrawerTab('worth')}
              >
                <Trophy size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
                Bảng tài sản
              </button>
            </div>

            <div className="mono-drawer-list">
              {drawerTab === 'deeds' ? (
                ownedTileList.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: '#cbd5e1', padding: 12, margin: 0, lineHeight: 1.5 }}>
                    Bạn chưa sở hữu địa danh nào. Hãy tung xúc xắc và đầu tư bất động sản!
                  </p>
                ) : (
                  groupedOwnedTiles.map((grp) => (
                    <div key={grp.group} className="mono-group-block">
                      <div className="mono-group-head">
                        <span className="mono-group-head-left">
                          <span className="mono-group-dot" style={{ background: grp.color }} />
                          <span>{grp.label}</span>
                        </span>
                        <span style={{ color: grp.complete ? '#fde68a' : '#94a3b8' }}>
                          {grp.complete ? 'Đủ bộ ×2' : `${grp.tiles.length}/${grp.totalInGroup}`}
                        </span>
                      </div>
                      {grp.tiles.map((tile) => {
                        const info = computeTileActions(tile);
                        return (
                          <div key={tile.index} className="mono-prop-row-wrap">
                            <button
                              type="button"
                              className="mono-prop-row-btn"
                              onClick={() => setSelectedTileIdx(tile.index)}
                            >
                              <div className="mono-prop-info">
                                <strong>{tile.name}</strong>
                                <small>
                                  {info.isMortgaged
                                    ? 'Đang thế chấp'
                                    : info.level === 5
                                      ? 'Khách sạn'
                                      : info.level > 0
                                        ? `${info.level} nhà phố`
                                        : formatVnd(tile.price)}
                                </small>
                              </div>
                            </button>
                            {info.canBuild && (
                              <button
                                type="button"
                                className="mono-inline-btn"
                                onClick={() => onAction('BUILD_HOUSE', { tileIndex: tile.index })}
                              >
                                {info.level === 4 ? '+KS' : '+Nhà'}
                              </button>
                            )}
                            {info.canUnmortgage && (
                              <button
                                type="button"
                                className="mono-inline-btn"
                                onClick={() => onAction('UNMORTGAGE', { tileIndex: tile.index })}
                              >
                                Chuộc
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))
                )
              ) : (
                netWorthLeaderboard.map((row, idx) => {
                  const cashPct = Math.round((row.cash / maxNetWorth) * 100);
                  const assetPct = Math.round((row.assetValue / maxNetWorth) * 100);
                  return (
                    <div key={row.slot} className="mono-worth-card" style={{ opacity: row.eliminated ? 0.5 : 1 }}>
                      <div className="mono-worth-top">
                        <span>
                          <strong>#{idx + 1} </strong>
                          <span style={{ color: PLAYER_COLORS[row.slot], fontWeight: 800 }}>● </span>
                          {row.name}
                          {row.slot === mySlot ? ' (Bạn)' : ''}
                        </span>
                        <strong style={{ color: '#fde68a' }}>
                          {row.eliminated ? 'Phá sản' : formatVnd(row.netWorth)}
                        </strong>
                      </div>
                      <div className="mono-worth-bar" aria-hidden="true">
                        <span className="mono-worth-seg-cash" style={{ width: `${cashPct}%` }} />
                        <span className="mono-worth-seg-asset" style={{ width: `${assetPct}%` }} />
                      </div>
                      <div className="mono-worth-meta">
                        <span>Tiền mặt: {formatVnd(row.cash)}</span>
                        <span>{row.ownedCount} đất · {row.completedSets} bộ</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Sổ Đỏ Tile Inspector Modal */}
      {selectedTileDef && (() => {
        const info = computeTileActions(selectedTileDef);
        const ownerSeat = info.owner ? gameState.seats[info.owner] : null;
        return (
          <div className="mono-overlay" role="dialog" aria-modal="true" onClick={() => setSelectedTileIdx(null)}>
            <motion.div
              className="mono-deed-card"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            >
              <div className="mono-deed-banner" style={{ background: selectedTileDef.groupColor }}>
                <div>
                  <h3>{selectedTileDef.name}</h3>
                  <small>
                    Ô #{selectedTileDef.index}
                    {selectedTileDef.group ? ` · ${GROUP_LABELS[selectedTileDef.group]}` : ''}
                    {' · '}
                    {selectedTileDef.subtitle}
                  </small>
                </div>
                <button
                  type="button"
                  className="mono-icon-close"
                  aria-label="Đóng sổ đỏ"
                  onClick={() => setSelectedTileIdx(null)}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mono-deed-body">
                <div className="mono-deed-meta">
                  {selectedTileDef.price > 0 && <span>Giá: {formatVnd(selectedTileDef.price)}</span>}
                  {info.owner ? (
                    <span>Chủ: {ownerSeat?.displayName ?? info.owner}</span>
                  ) : isBuyableTile(selectedTileDef) ? (
                    <span>Chưa có chủ</span>
                  ) : null}
                  {info.isMortgaged && <span style={{ color: '#b91c1c' }}>Đang thế chấp</span>}
                </div>

                {selectedTileDef.type === 'PROPERTY' && (
                  <table className="mono-rent-table">
                    <tbody>
                      <tr className={info.level === 0 && !info.hasMonopoly ? 'is-current' : ''}>
                        <td>Thuê đất trống</td>
                        <td>{formatVnd(selectedTileDef.rents[0])}</td>
                      </tr>
                      <tr className={info.level === 0 && info.hasMonopoly ? 'is-current' : ''}>
                        <td>Thuê khi đủ bộ màu (×2)</td>
                        <td>{formatVnd(selectedTileDef.rents[0] * 2)}</td>
                      </tr>
                      {[1, 2, 3, 4].map((h) => (
                        <tr key={h} className={info.level === h ? 'is-current' : ''}>
                          <td>{h} nhà phố</td>
                          <td>{formatVnd(selectedTileDef.rents[h])}</td>
                        </tr>
                      ))}
                      <tr className={info.level === 5 ? 'is-current' : ''}>
                        <td>1 Khách sạn</td>
                        <td>{formatVnd(selectedTileDef.rents[5])}</td>
                      </tr>
                      <tr>
                        <td>Chi phí xây mỗi cấp</td>
                        <td>{formatVnd(selectedTileDef.houseCost)}</td>
                      </tr>
                    </tbody>
                  </table>
                )}

                {selectedTileDef.type === 'RAILROAD' && (
                  <table className="mono-rent-table">
                    <tbody>
                      {[1, 2, 3, 4].map((cnt) => (
                        <tr key={cnt}>
                          <td>Sở hữu {cnt} nhà ga</td>
                          <td>{formatVnd(selectedTileDef.rents[cnt - 1])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {selectedTileDef.type === 'UTILITY' && (
                  <p style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                    Sở hữu 1 tiện ích: <strong>4 × tổng xúc xắc</strong>.<br />
                    Sở hữu cả 2 tiện ích: <strong>10 × tổng xúc xắc</strong>.
                  </p>
                )}

                {info.isOwner && (
                  <div className="mono-deed-actions">
                    {selectedTileDef.type === 'PROPERTY' && (
                      <button
                        type="button"
                        className="mono-btn mono-btn--gold"
                        disabled={!info.canBuild}
                        onClick={() => onAction('BUILD_HOUSE', { tileIndex: selectedTileDef.index })}
                      >
                        {info.level === 4 ? 'Xây Khách sạn' : 'Xây nhà'} (-{selectedTileDef.houseCost})
                      </button>
                    )}
                    {selectedTileDef.type === 'PROPERTY' && info.level > 0 && (
                      <button
                        type="button"
                        className="mono-btn"
                        disabled={!info.canSell}
                        onClick={() => onAction('SELL_HOUSE', { tileIndex: selectedTileDef.index })}
                      >
                        Bán nhà (+{info.sellGain})
                      </button>
                    )}
                    {!info.isMortgaged ? (
                      <button
                        type="button"
                        className="mono-btn"
                        disabled={!info.canMortgage}
                        onClick={() => onAction('MORTGAGE', { tileIndex: selectedTileDef.index })}
                      >
                        Thế chấp (+{info.mortgageGain})
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="mono-btn mono-btn--gold"
                        disabled={!info.canUnmortgage}
                        onClick={() => onAction('UNMORTGAGE', { tileIndex: selectedTileDef.index })}
                      >
                        Chuộc đất (-{info.unmortgageCost})
                      </button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        );
      })()}
    </div>
  );
}
