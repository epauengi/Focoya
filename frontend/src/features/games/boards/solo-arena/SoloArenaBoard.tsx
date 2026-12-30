import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crown,
  Flame,
  HelpCircle,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { CharacterAvatarImage } from '../../../character/CharacterAvatarImage';
import { makePresetAppearance } from '../../../character/characterModel';
import {
  playCombatImpact,
  playDashWhoosh,
  playEnergyStockReady,
  playGuardClang,
  playHurtOuch,
  playKoBell,
  playPunchSwing,
  playSkillRelease,
  playUltimateRoar,
  preloadSoloArenaCombatAudio,
  type HurtVoiceProfile,
} from '../../engine/gameSound';
import type { GameBoardProps } from '../boardTypes';
import { SoloArenaFighterSelect } from './SoloArenaFighterSelect';
import { SoloArenaSceneController } from './soloArenaScene3D';
import {
  FALLBACK_ROSTER,
  getFighterSpec,
  getStageSpec,
  parseSoloArenaState,
  soloArenaRosterQuery,
  type SoloArenaCombatEvent,
} from './soloArenaTypes';
import './soloArena.css';

type FloatingText = {
  id: number;
  label: string;
  color: string;
  leftPct: number;
  bottomPct: number;
  kind: string;
};

type HitCallout = {
  id: number;
  text: string;
  tier: 'light' | 'heavy' | 'crit';
  leftPct: number;
  bottomPct: number;
  tiltDeg: number;
  accentHex: string;
  expiresAt: number;
};

const CUTE_VOICE_CODES = new Set([
  'skin_pikachu',
  'skin_kirby',
  'skin_chiikawa',
  'skin_jigglypuff',
  'skin_squirtle',
  'skin_psyduck',
  'skin_toad',
  'skin_cat',
  'skin_shizuka',
  'skin_chibi_maid',
  'skin_girl_sakura',
  'skin_wizard_cat',
]);

const DEEP_VOICE_CODES = new Set([
  'skin_snorlax',
  'skin_gian',
  'skin_santa',
  'skin_mushroom_druid',
  'skin_gengar',
]);

function getFighterVoiceProfile(fighterCode?: string): HurtVoiceProfile {
  if (!fighterCode) return 'standard';
  if (CUTE_VOICE_CODES.has(fighterCode)) return 'cute';
  if (DEEP_VOICE_CODES.has(fighterCode)) return 'deep';
  return 'standard';
}

const LIGHT_CALLOUTS = ['HIT!', 'OUCH!'] as const;
const HEAVY_CALLOUTS = ['OUCH!', 'POW!', 'BAM!'] as const;
const CRIT_CALLOUTS = ['OUCH!!', 'CRIT!', 'SMASH!'] as const;

type UltCutIn = {
  id: number;
  slot: 'P1' | 'P2';
  fighterCode: string;
  fighterName: string;
  skillName: string;
  accentHex: string;
  empowered: boolean;
};

type TechToast = {
  id: number;
  slot: 'P1' | 'P2';
  skillName: string;
  accentHex: string;
  expiresAt: number;
};

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function worldXToPct(x: number): number {
  return Math.max(6, Math.min(94, ((x + 6.8) / 13.6) * 100));
}

export function SoloArenaBoard({ gameState, mySlot, canAct, soundEnabled, onAction }: GameBoardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<SoloArenaSceneController | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  const [webglFailed, setWebglFailed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [hpTrailP1, setHpTrailP1] = useState(100);
  const [hpTrailP2, setHpTrailP2] = useState(100);
  const [hitShakeP1, setHitShakeP1] = useState(false);
  const [hitShakeP2, setHitShakeP2] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [hitCallouts, setHitCallouts] = useState<HitCallout[]>([]);
  const [selfHurtTier, setSelfHurtTier] = useState<'light' | 'heavy' | 'crit' | null>(null);
  const [selfHurtSeq, setSelfHurtSeq] = useState(0);
  const [ultCutIn, setUltCutIn] = useState<UltCutIn | null>(null);
  const [techToasts, setTechToasts] = useState<TechToast[]>([]);

  const lastSeqRef = useRef(0);
  const prevHpRef = useRef({ P1: 100, P2: 100 });
  const prevMyStockRef = useRef(0);
  const lastInputRef = useRef({ moveDir: 0, blocking: false });
  const keysDownRef = useRef(new Set<string>());
  const touchStateRef = useRef({ left: false, right: false, blocking: false });
  const lastTapRef = useRef<{ dir: -1 | 1; at: number } | null>(null);
  const holdAttackAtRef = useRef(0);
  const syncedPreferredRef = useRef(false);

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const rosterQuery = useQuery(soloArenaRosterQuery());
  const rosterData = rosterQuery.data ?? FALLBACK_ROSTER;
  const roster = rosterData.fighters;
  const stages = rosterData.stages;

  const ownedCodes = useMemo(() => {
    const s = new Set<string>();
    for (const entry of roster) {
      if (entry.owned) s.add(entry.spec.code);
    }
    return s;
  }, [roster]);

  const arena = useMemo(() => parseSoloArenaState(gameState.state), [gameState.state]);
  const myArenaSlot: 'P1' | 'P2' | null = mySlot === 'P1' || mySlot === 'P2' ? mySlot : null;

  // Pre-select the user's equipped /character preset fighter once during SELECT
  useEffect(() => {
    if (syncedPreferredRef.current || !arena || arena.phase !== 'SELECT' || !myArenaSlot || !canAct) return;
    if (rosterQuery.isSuccess && !arena.fighters[myArenaSlot].locked) {
      syncedPreferredRef.current = true;
      const pref = rosterData.preferredFighterCode;
      if (pref && pref !== arena.fighters[myArenaSlot].fighterCode) {
        onActionRef.current('SELECT_FIGHTER', { fighterCode: pref });
      }
    }
  }, [arena, myArenaSlot, canAct, rosterQuery.isSuccess, rosterData.preferredFighterCode]);

  // Initialize Three.js 2.5D fighting stage only while not on SELECT screen
  const showStage3D = Boolean(arena && arena.phase !== 'SELECT' && !reducedMotion && !webglFailed);
  useEffect(() => {
    if (!showStage3D || !hostRef.current) return;
    let ctrl: SoloArenaSceneController;
    try {
      ctrl = new SoloArenaSceneController(hostRef.current);
    } catch {
      setWebglFailed(true);
      return;
    }
    ctrl.syncRoster(roster);
    ctrlRef.current = ctrl;
    return () => {
      ctrl.dispose();
      ctrlRef.current = null;
    };
  }, [showStage3D, roster]);

  // Sync latest arena state into Three.js controller
  useEffect(() => {
    if (!arena) return;
    ctrlRef.current?.syncRoster(roster);
    ctrlRef.current?.syncState(arena);
  }, [arena, roster]);

  // Smooth delayed damage trail for classic fighting game HP bars
  const p1HpPct = arena ? Math.round((arena.fighters.P1.hp / Math.max(1, arena.fighters.P1.maxHp)) * 100) : 100;
  const p2HpPct = arena ? Math.round((arena.fighters.P2.hp / Math.max(1, arena.fighters.P2.maxHp)) * 100) : 100;

  useEffect(() => {
    if (p1HpPct >= hpTrailP1) {
      setHpTrailP1(p1HpPct);
      return;
    }
    const id = setTimeout(() => setHpTrailP1(p1HpPct), 260);
    return () => clearTimeout(id);
  }, [p1HpPct, hpTrailP1]);

  useEffect(() => {
    if (p2HpPct >= hpTrailP2) {
      setHpTrailP2(p2HpPct);
      return;
    }
    const id = setTimeout(() => setHpTrailP2(p2HpPct), 260);
    return () => clearTimeout(id);
  }, [p2HpPct, hpTrailP2]);

  // Reactive portrait shake & flash on HP loss
  useEffect(() => {
    if (p1HpPct < prevHpRef.current.P1) {
      setHitShakeP1(true);
      const id = setTimeout(() => setHitShakeP1(false), 260);
      prevHpRef.current.P1 = p1HpPct;
      return () => clearTimeout(id);
    }
    prevHpRef.current.P1 = p1HpPct;
  }, [p1HpPct]);

  useEffect(() => {
    if (p2HpPct < prevHpRef.current.P2) {
      setHitShakeP2(true);
      const id = setTimeout(() => setHitShakeP2(false), 260);
      prevHpRef.current.P2 = p2HpPct;
      return () => clearTimeout(id);
    }
    prevHpRef.current.P2 = p2HpPct;
  }, [p2HpPct]);

  // Subtle chime when my fighter crosses 1 or 2 energy stocks
  const myStockNow = myArenaSlot && arena ? Math.floor(arena.fighters[myArenaSlot].energy / 100) : 0;
  useEffect(() => {
    if (myStockNow > prevMyStockRef.current && myStockNow >= 1 && myStockNow <= 2 && arena?.phase === 'FIGHTING') {
      playEnergyStockReady(soundEnabled, myStockNow);
    }
    prevMyStockRef.current = myStockNow;
  }, [myStockNow, soundEnabled, arena?.phase]);

  // Preload CC0 hit & ouch audio samples as soon as a match leaves fighter select
  const arenaPhase = arena?.phase;
  useEffect(() => {
    if (soundEnabled && arenaPhase && arenaPhase !== 'SELECT') {
      preloadSoloArenaCombatAudio();
    }
  }, [soundEnabled, arenaPhase]);

  // Consume combat events for floating numbers, comic callouts, hurt vignette, cut-ins, and audio SFX
  useEffect(() => {
    if (!arena) return;
    const fresh: SoloArenaCombatEvent[] = arena.events.filter((e) => e.seq > lastSeqRef.current);
    if (fresh.length === 0) return;
    lastSeqRef.current = fresh[fresh.length - 1].seq;

    const newPopups: FloatingText[] = [];
    const newCallouts: HitCallout[] = [];
    const newTechToasts: TechToast[] = [];
    let latestSelfHurt: 'light' | 'heavy' | 'crit' | null = null;
    const now = Date.now();

    for (const ev of fresh) {
      const actorVfx = ev.actor ? getFighterSpec(arena.fighters[ev.actor].fighterCode, roster).vfx : undefined;
      if (ev.kind === 'HIT' || ev.kind === 'HEAVY_HIT' || ev.kind === 'CRIT_HIT') {
        const tier: 'light' | 'heavy' | 'crit' =
          ev.kind === 'CRIT_HIT' ? 'crit' : ev.kind === 'HEAVY_HIT' ? 'heavy' : 'light';
        playCombatImpact(soundEnabled, tier);
        const victimCode = ev.target ? arena.fighters[ev.target].fighterCode : undefined;
        playHurtOuch(soundEnabled, tier, getFighterVoiceProfile(victimCode), ev.target ?? 'any');

        const words = tier === 'crit' ? CRIT_CALLOUTS : tier === 'heavy' ? HEAVY_CALLOUTS : LIGHT_CALLOUTS;
        const text = words[Math.abs(ev.seq) % words.length];
        const nudgeX = ev.target === 'P1' ? -3.5 : ev.target === 'P2' ? 3.5 : (ev.seq % 2 === 0 ? -3 : 3);
        const baseBottom = Math.max(24, Math.min(72, 22 + ev.y * 14));
        const tiltDeg = ((ev.seq * 7) % 23) - 11;
        newCallouts.push({
          id: ev.seq,
          text,
          tier,
          leftPct: Math.max(9, Math.min(91, worldXToPct(ev.x) + nudgeX)),
          bottomPct: Math.max(34, Math.min(78, baseBottom + 11)),
          tiltDeg,
          accentHex: tier === 'crit' ? '#f43f5e' : tier === 'heavy' ? '#f59e0b' : '#fef08a',
          expiresAt: now + 680,
        });

        if (myArenaSlot && ev.target === myArenaSlot) {
          latestSelfHurt = tier;
        }
      } else if (ev.kind === 'BLOCK') {
        playGuardClang(soundEnabled);
      } else if (ev.kind === 'SWING') {
        playPunchSwing(soundEnabled, actorVfx);
      } else if (ev.kind === 'DASH') {
        playDashWhoosh(soundEnabled);
      } else if (ev.kind === 'SKILL_CAST') {
        playSkillRelease(soundEnabled, actorVfx);
        if (ev.actor && ev.label) {
          newTechToasts.push({
            id: ev.seq,
            slot: ev.actor,
            skillName: ev.label,
            accentHex: ev.colorHex || '#60a5fa',
            expiresAt: now + 1050,
          });
        }
      } else if (ev.kind === 'ROUND_KO') {
        playKoBell(soundEnabled);
        const loserSlot = ev.target ?? (ev.actor === 'P1' ? 'P2' : ev.actor === 'P2' ? 'P1' : null);
        if (loserSlot) {
          playHurtOuch(soundEnabled, 'crit', getFighterVoiceProfile(arena.fighters[loserSlot].fighterCode), loserSlot);
        }
      } else if (ev.kind === 'ULTIMATE_CAST' && ev.actor) {
        playUltimateRoar(soundEnabled, actorVfx);
        const fState = arena.fighters[ev.actor];
        const fSpec = getFighterSpec(fState.fighterCode, roster);
        setUltCutIn({
          id: ev.seq,
          slot: ev.actor,
          fighterCode: fSpec.code,
          fighterName: fSpec.name,
          skillName: ev.label ?? fSpec.ultimate.name,
          accentHex: fSpec.accentHex,
          empowered: ev.value === 2,
        });
      }

      if (
        ev.label
        && ['HIT', 'HEAVY_HIT', 'CRIT_HIT', 'BLOCK', 'DODGE', 'HEAL'].includes(ev.kind)
      ) {
        newPopups.push({
          id: ev.seq,
          label: ev.label,
          color: ev.colorHex,
          leftPct: worldXToPct(ev.x),
          bottomPct: Math.max(24, Math.min(72, 22 + ev.y * 14)),
          kind: ev.kind,
        });
      }
    }

    if (newPopups.length > 0) {
      setFloatingTexts((prev) => [...prev.slice(-8), ...newPopups]);
    }
    if (newCallouts.length > 0) {
      setHitCallouts((prev) => [...prev.filter((c) => c.expiresAt > now), ...newCallouts].slice(-4));
    }
    if (newTechToasts.length > 0) {
      setTechToasts((prev) => [
        ...prev.filter((t) => t.expiresAt > now && !newTechToasts.some((n) => n.slot === t.slot)),
        ...newTechToasts,
      ].slice(-2));
    }
    if (latestSelfHurt) {
      setSelfHurtTier(latestSelfHurt);
      setSelfHurtSeq((s) => s + 1);
    }
  }, [arena, soundEnabled, roster, myArenaSlot]);

  // Auto-prune floating popups, comic callouts, self-hurt vignette, and ultimate cut-in
  useEffect(() => {
    if (floatingTexts.length === 0) return;
    const id = setTimeout(() => {
      setFloatingTexts((prev) => prev.slice(Math.min(prev.length, 2)));
    }, 850);
    return () => clearTimeout(id);
  }, [floatingTexts]);

  useEffect(() => {
    if (hitCallouts.length === 0) return;
    const nextExpiry = Math.min(...hitCallouts.map((c) => c.expiresAt));
    const delay = Math.max(40, nextExpiry - Date.now());
    const id = setTimeout(() => {
      const t = Date.now();
      setHitCallouts((prev) => prev.filter((c) => c.expiresAt > t));
    }, delay);
    return () => clearTimeout(id);
  }, [hitCallouts]);

  useEffect(() => {
    if (!selfHurtTier) return;
    const id = setTimeout(() => setSelfHurtTier(null), 260);
    return () => clearTimeout(id);
  }, [selfHurtTier, selfHurtSeq]);

  useEffect(() => {
    if (!ultCutIn) return;
    const id = setTimeout(() => setUltCutIn(null), 1150);
    return () => clearTimeout(id);
  }, [ultCutIn]);

  useEffect(() => {
    if (techToasts.length === 0) return;
    const nextExpiry = Math.min(...techToasts.map((t) => t.expiresAt));
    const delay = Math.max(40, nextExpiry - Date.now());
    const id = setTimeout(() => {
      const tNow = Date.now();
      setTechToasts((prev) => prev.filter((item) => item.expiresAt > tNow));
    }, delay);
    return () => clearTimeout(id);
  }, [techToasts]);

  const emitInputState = useCallback(() => {
    if (!myArenaSlot || !canAct || arena?.phase !== 'FIGHTING') return;
    const k = keysDownRef.current;
    const t = touchStateRef.current;
    const left = k.has('KeyA') || k.has('ArrowLeft') || t.left;
    const right = k.has('KeyD') || k.has('ArrowRight') || t.right;
    const moveDir = left === right ? 0 : right ? 1 : -1;
    const blocking = k.has('KeyS') || k.has('ArrowDown') || t.blocking;

    const prev = lastInputRef.current;
    if (prev.moveDir === moveDir && prev.blocking === blocking) return;
    lastInputRef.current = { moveDir, blocking };
    onActionRef.current('INPUT_STATE', { moveDir, blocking, charging: false });
  }, [myArenaSlot, canAct, arena?.phase]);

  // Reset held input states whenever phase leaves FIGHTING
  useEffect(() => {
    if (arena?.phase !== 'FIGHTING') {
      keysDownRef.current.clear();
      touchStateRef.current = { left: false, right: false, blocking: false };
      lastInputRef.current = { moveDir: 0, blocking: false };
      lastTapRef.current = null;
    }
  }, [arena?.phase]);

  // Keyboard listener matching exact spec: ←/→ Move, ↓ Crouch/Guard, Space Jump, J Attack, K Skill, L Ultimate
  useEffect(() => {
    if (!myArenaSlot || arena?.phase !== 'FIGHTING') return;

    const isAttackKey = (c: string) => c === 'KeyJ';
    const isSkillKey = (c: string) => c === 'KeyK';
    const isUltKey = (c: string) => c === 'KeyL';
    const isJumpKey = (c: string) => c === 'Space' || c === 'ArrowUp' || c === 'KeyW';
    const isMoveOrGuardKey = (c: string) =>
      c === 'ArrowLeft' || c === 'ArrowRight' || c === 'ArrowDown' || c === 'KeyA' || c === 'KeyD' || c === 'KeyS';

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      const code = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
        e.preventDefault();
      }

      const wasHeld = keysDownRef.current.has(code);
      keysDownRef.current.add(code);

      if (isMoveOrGuardKey(code)) {
        // Double-tap left/right within 260ms triggers quick dash
        if (!wasHeld && !e.repeat && (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD')) {
          const dir: -1 | 1 = (code === 'ArrowLeft' || code === 'KeyA') ? -1 : 1;
          const now = Date.now();
          const last = lastTapRef.current;
          if (last && last.dir === dir && now - last.at <= 260 && canAct) {
            lastTapRef.current = null;
            onActionRef.current('DASH', { dir });
          } else {
            lastTapRef.current = { dir, at: now };
          }
        }
        emitInputState();
        return;
      }

      if (!canAct) return;

      // Allow holding J to chain combo hits comfortably (throttled every 160ms)
      if (isAttackKey(code)) {
        if (e.repeat) {
          const now = Date.now();
          if (now - holdAttackAtRef.current < 160) return;
          holdAttackAtRef.current = now;
        } else {
          holdAttackAtRef.current = Date.now();
        }
        onActionRef.current('ATTACK', {});
        return;
      }

      if (e.repeat) return;

      if (isJumpKey(code)) {
        onActionRef.current('JUMP', {});
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        const dir = keysDownRef.current.has('ArrowLeft') || keysDownRef.current.has('KeyA')
          ? -1
          : keysDownRef.current.has('ArrowRight') || keysDownRef.current.has('KeyD')
            ? 1
            : undefined;
        onActionRef.current('DASH', dir ? { dir } : {});
      } else if (code === 'KeyU') {
        onActionRef.current('SKILL_1', {});
      } else if (code === 'KeyI') {
        onActionRef.current('SKILL_2', {});
      } else if (isSkillKey(code)) {
        onActionRef.current('SKILL_NORMAL', {});
      } else if (isUltKey(code)) {
        onActionRef.current('ULTIMATE', {});
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
      if (isMoveOrGuardKey(e.code)) {
        emitInputState();
      }
    };

    const onBlur = () => {
      keysDownRef.current.clear();
      touchStateRef.current = { left: false, right: false, blocking: false };
      lastInputRef.current = { moveDir: 0, blocking: false };
      lastTapRef.current = null;
      if (canAct) {
        onActionRef.current('INPUT_STATE', { moveDir: 0, blocking: false, charging: false });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [myArenaSlot, arena?.phase, canAct, emitInputState]);

  const setTouchFlag = (key: 'left' | 'right' | 'blocking', value: boolean) => {
    touchStateRef.current[key] = value;
    emitInputState();
  };

  if (!arena) return null;

  const p1DisplayName = gameState.seats.P1?.displayName ?? 'Đấu sĩ 1';
  const p2DisplayName = gameState.seats.P2?.displayName ?? 'Đấu sĩ 2';

  if (arena.phase === 'SELECT') {
    return (
      <SoloArenaFighterSelect
        arenaState={arena}
        roster={roster}
        stages={stages}
        mySlot={myArenaSlot}
        p1DisplayName={p1DisplayName}
        p2DisplayName={p2DisplayName}
        canAct={canAct}
        onSelectFighter={(fighterCode) => onAction('SELECT_FIGHTER', { fighterCode })}
        onLockFighter={(fighterCode) => onAction('LOCK_FIGHTER', { fighterCode })}
        onSelectStage={(stage) => onAction('SELECT_STAGE', { stage })}
      />
    );
  }

  const p1State = arena.fighters.P1;
  const p2State = arena.fighters.P2;
  const p1Spec = getFighterSpec(p1State.fighterCode, roster);
  const p2Spec = getFighterSpec(p2State.fighterCode, roster);
  const myState = myArenaSlot ? arena.fighters[myArenaSlot] : null;
  const mySpec = myState ? getFighterSpec(myState.fighterCode, roster) : null;
  const stageSpec = getStageSpec(arena.stage);

  const roundRemainingSec = Math.ceil(arena.roundRemainingMs / 1000);
  const p1Stocks = Math.floor(p1State.energy / 100);
  const p2Stocks = Math.floor(p2State.energy / 100);
  const p1SubPct = p1State.energy >= 300 ? 100 : (p1State.energy % 100);
  const p2SubPct = p2State.energy >= 300 ? 100 : (p2State.energy % 100);
  const isFighting = arena.phase === 'FIGHTING';
  const canFight = Boolean(myArenaSlot && canAct && isFighting);

  const centerCallout = arena.phase === 'ROUND_INTRO'
    ? `HIỆP ${arena.round}`
    : arena.phase === 'ROUND_KO'
      ? (arena.lastRoundReason === 'TIME_UP' ? 'HẾT GIỜ!' : 'K.O.!')
      : null;

  return (
    <div
      className={`sa-arena${arena.phase === 'ROUND_KO' ? ' is-ko' : ''}`}
      aria-label="Đấu Trường Đối Kháng 1v1"
    >
      {/* 2.5D Three.js Stage or Reduced-Motion/No-WebGL 2D Fallback */}
      {showStage3D ? (
        <div ref={hostRef} className="sa-canvas" />
      ) : (
        <div
          className="sa-fallback-stage"
          style={{ backgroundImage: `linear-gradient(180deg, rgba(10,14,26,0.38), rgba(10,14,26,0.72)), url(${stageSpec.backdropUrl})` }}
        >
          <div className="sa-fallback-floor" style={{ backgroundColor: stageSpec.floorColor }} />
          {(['P1', 'P2'] as const).map((slot) => {
            const fs = arena.fighters[slot];
            const fSpec = getFighterSpec(fs.fighterCode, roster);
            return (
              <div
                key={slot}
                className={`sa-fallback-fighter is-${slot.toLowerCase()}${fs.action === 'KO' ? ' is-ko' : ''}${fs.blocking ? ' is-blocking' : ''}`}
                style={{
                  left: `${worldXToPct(fs.x)}%`,
                  bottom: `${16 + fs.y * 12}%`,
                  transform: `translateX(-50%) scaleX(${fs.facing >= 0 ? 1 : -1})`,
                  borderColor: fSpec.accentHex,
                }}
              >
                <CharacterAvatarImage
                  appearance={makePresetAppearance(fSpec.code)}
                  variant="full"
                  pose={fs.action === 'ATTACK' || fs.action === 'ULTIMATE' ? 'BREAK' : 'IDLE'}
                  size={140}
                  className="sa-fallback-img"
                  alt={fSpec.name}
                />
              </div>
            );
          })}
          {arena.projectiles.map((p) => (
            <span
              key={p.id}
              className="sa-fallback-proj"
              style={{
                left: `${worldXToPct(p.x)}%`,
                bottom: `${18 + p.y * 12}%`,
                background: p.accentHex,
              }}
            />
          ))}
        </div>
      )}

      {/* TOP ARCADE HUD: Dual Portraits + Draining HP Bars + Center Timer */}
      <div className="sa-hud-top">
        <div className="sa-fighter-hud is-p1">
          <div
            className={`sa-portrait-frame${ownedCodes.has(p1Spec.code) ? ' is-owned' : ''}${hitShakeP1 ? ' is-hit-shake' : ''}${p1HpPct > 0 && p1HpPct <= 25 ? ' is-low-hp' : ''}${p1State.energy >= 200 ? ' is-super-ready' : ''}`}
            style={{ borderColor: ownedCodes.has(p1Spec.code) ? '#fbbf24' : p1Spec.accentHex }}
          >
            <CharacterAvatarImage
              appearance={makePresetAppearance(p1Spec.code)}
              variant="head"
              size={84}
              className="sa-portrait-img"
              alt={p1Spec.name}
            />
            {ownedCodes.has(p1Spec.code) && (
              <span className="sa-portrait-crown" aria-label="Đã sở hữu">
                <Crown size={10} />
              </span>
            )}
          </div>
          <div className="sa-bar-group">
            <div className="sa-name-row">
              <strong>{p1Spec.name}</strong>
              <span className="sa-owner-tag">{p1DisplayName}</span>
              <span className="sa-hp-num">{p1State.hp}/{p1State.maxHp}</span>
            </div>
            <div className="sa-hp-track">
              <div className="sa-hp-trail is-left" style={{ width: `${hpTrailP1}%` }} />
              <div className="sa-hp-fill is-left" style={{ width: `${p1HpPct}%` }} />
            </div>
            <div className="sa-round-pips" aria-label={`Hiệp thắng của ${p1Spec.name}: ${arena.roundsP1}`}>
              {Array.from({ length: arena.roundsToWin }).map((_, idx) => (
                <span key={idx} className={`sa-pip${idx < arena.roundsP1 ? ' is-won' : ''}`} />
              ))}
              {p1State.comboCount >= 2 && (
                <span className="sa-combo-inline">{p1State.comboCount} HIT!</span>
              )}
            </div>
          </div>
        </div>

        <div className="sa-timer-hub">
          <span className={`sa-round-timer${roundRemainingSec <= 10 && isFighting ? ' is-urgent' : ''}`}>
            {String(roundRemainingSec).padStart(2, '0')}
          </span>
          <span className="sa-round-pill">HIỆP {arena.round}/{arena.maxRounds}</span>
        </div>

        <div className="sa-fighter-hud is-p2">
          <div className="sa-bar-group">
            <div className="sa-name-row is-right">
              <span className="sa-hp-num">{p2State.hp}/{p2State.maxHp}</span>
              <span className="sa-owner-tag">{p2DisplayName}</span>
              <strong>{p2Spec.name}</strong>
            </div>
            <div className="sa-hp-track">
              <div className="sa-hp-trail is-right" style={{ width: `${hpTrailP2}%` }} />
              <div className="sa-hp-fill is-right" style={{ width: `${p2HpPct}%` }} />
            </div>
            <div className="sa-round-pips is-right" aria-label={`Hiệp thắng của ${p2Spec.name}: ${arena.roundsP2}`}>
              {p2State.comboCount >= 2 && (
                <span className="sa-combo-inline">{p2State.comboCount} HIT!</span>
              )}
              {Array.from({ length: arena.roundsToWin }).map((_, idx) => (
                <span key={idx} className={`sa-pip${idx < arena.roundsP2 ? ' is-won' : ''}`} />
              ))}
            </div>
          </div>
          <div
            className={`sa-portrait-frame${ownedCodes.has(p2Spec.code) ? ' is-owned' : ''}${hitShakeP2 ? ' is-hit-shake' : ''}${p2HpPct > 0 && p2HpPct <= 25 ? ' is-low-hp' : ''}${p2State.energy >= 200 ? ' is-super-ready' : ''}`}
            style={{ borderColor: ownedCodes.has(p2Spec.code) ? '#fbbf24' : p2Spec.accentHex }}
          >
            <CharacterAvatarImage
              appearance={makePresetAppearance(p2Spec.code)}
              variant="head"
              size={84}
              className="sa-portrait-img"
              alt={p2Spec.name}
            />
            {ownedCodes.has(p2Spec.code) && (
              <span className="sa-portrait-crown" aria-label="Đã sở hữu">
                <Crown size={10} />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Compact Stage / Help corner toggle */}
      <div className="sa-corner-tools">
        <span className="sa-stage-badge">{stageSpec.name}</span>
        <button
          type="button"
          className="sa-help-btn"
          aria-label="Hướng dẫn phím điều khiển"
          onClick={() => setShowHelp((v) => !v)}
        >
          <HelpCircle size={15} />
        </button>
      </div>

      {showHelp && (
        <div className="sa-help-popover" role="dialog" aria-label="Bảng phím điều khiển">
          <h3>Phím điều khiển</h3>
          <ul>
            <li><kbd>←</kbd><kbd>→</kbd> Di chuyển (nhấn đúp hoặc <kbd>Shift</kbd> để lướt)</li>
            <li><kbd>↓</kbd> Ngồi xuống & đỡ đòn (-70% sát thương)</li>
            <li><kbd>Space</kbd> Nhảy</li>
            <li><kbd>J</kbd> Đánh thường (giữ để nối combo 3 nhịp)</li>
            <li><kbd>K</kbd> Kỹ năng thường (<kbd>U</kbd> chiêu 1, <kbd>I</kbd> chiêu 2)</li>
            <li><kbd>L</kbd> Chiêu cuối (năng lượng tự hồi!)</li>
          </ul>
        </div>
      )}

      {/* Dedicated Dynamic Arcade Combo Counters + Live Canon Technique Toasts */}
      {techToasts.map((tt) => (
        <div
          key={`tt-${tt.id}`}
          className={`sa-tech-toast is-${tt.slot.toLowerCase()}`}
          style={{ '--tech-color': tt.accentHex } as React.CSSProperties}
          aria-live="polite"
        >
          {tt.skillName}
        </div>
      ))}
      {p1State.comboCount >= 2 && (
        <div
          className={`sa-combo-stage is-p1${p1State.comboCount >= 8 ? ' is-ultra' : p1State.comboCount >= 5 ? ' is-hot' : ''}`}
          aria-live="polite"
        >
          <strong>{p1State.comboCount}</strong>
          <span>{p1State.comboCount >= 8 ? 'SIÊU COMBO!' : p1State.comboCount >= 5 ? 'LIÊN KÍCH!' : 'HIT'}</span>
        </div>
      )}
      {p2State.comboCount >= 2 && (
        <div
          className={`sa-combo-stage is-p2${p2State.comboCount >= 8 ? ' is-ultra' : p2State.comboCount >= 5 ? ' is-hot' : ''}`}
          aria-live="polite"
        >
          <strong>{p2State.comboCount}</strong>
          <span>{p2State.comboCount >= 8 ? 'SIÊU COMBO!' : p2State.comboCount >= 5 ? 'LIÊN KÍCH!' : 'HIT'}</span>
        </div>
      )}

      {/* Radial Manga Speed-Lines during Ultimate Cut-In or KO */}
      {!reducedMotion && (ultCutIn || arena.phase === 'ROUND_KO') && (
        <div className={`sa-speed-lines${arena.phase === 'ROUND_KO' ? ' is-ko' : ''}`} aria-hidden="true" />
      )}

      {/* Peripheral Self-Damage Hurt Vignette */}
      {!reducedMotion && selfHurtTier && (
        <div
          key={selfHurtSeq}
          className={`sa-hurt-vignette is-${selfHurtTier}`}
          aria-hidden="true"
        />
      )}

      {/* Floating Damage & Status Numbers + Comic-Arcade OUCH/HIT Callouts */}
      <div className="sa-popups-layer" aria-hidden="true">
        {hitCallouts.map((hc) => (
          <div
            key={`hc-${hc.id}`}
            className={`sa-hit-callout is-${hc.tier}`}
            style={
              {
                left: `${hc.leftPct}%`,
                bottom: `${hc.bottomPct}%`,
                '--hc-tilt': `${hc.tiltDeg}deg`,
                '--hc-accent': hc.accentHex,
              } as React.CSSProperties
            }
          >
            {hc.tier !== 'light' && (
              <svg
                className="sa-hit-starburst"
                viewBox="0 0 120 72"
                aria-hidden="true"
                focusable="false"
              >
                <polygon
                  points={
                    hc.tier === 'crit'
                      ? '60,2 72,18 96,6 90,26 118,28 96,42 114,62 84,56 76,70 60,55 44,70 36,56 6,62 24,42 2,28 30,26 24,6 48,18'
                      : '60,4 74,21 102,12 92,33 116,42 88,48 92,66 66,54 48,68 42,50 10,56 26,38 6,22 36,24 38,6'
                  }
                  fill={hc.tier === 'crit' ? '#e11d48' : '#f59e0b'}
                  stroke="#0d1322"
                  strokeWidth="4"
                  strokeLinejoin="miter"
                />
              </svg>
            )}
            <span className="sa-hit-callout-text">{hc.text}</span>
          </div>
        ))}
        {floatingTexts.map((ft) => (
          <span
            key={ft.id}
            className={`sa-dmg-pop is-${ft.kind.toLowerCase()}`}
            style={{
              left: `${ft.leftPct}%`,
              bottom: `${ft.bottomPct}%`,
              color: ft.color,
            }}
          >
            {ft.label}
          </span>
        ))}
      </div>

      {/* Round Callout Banner */}
      {centerCallout && (
        <div className={`sa-callout${arena.phase === 'ROUND_KO' ? ' is-ko' : ''}`} role="status">
          {centerCallout}
        </div>
      )}

      {/* Ultimate Cut-In Flash */}
      {ultCutIn && (
        <div
          key={ultCutIn.id}
          className={`sa-ult-cutin is-${ultCutIn.slot.toLowerCase()}${ultCutIn.empowered ? ' is-empowered' : ''}`}
          style={{ '--ult-color': ultCutIn.accentHex } as React.CSSProperties}
          aria-hidden="true"
        >
          <CharacterAvatarImage
            appearance={makePresetAppearance(ultCutIn.fighterCode)}
            variant="bust"
            pose="BREAK"
            className="sa-ult-portrait"
            alt=""
          />
          <div className="sa-ult-text">
            <strong>{ultCutIn.skillName}</strong>
            <span>{ultCutIn.empowered ? 'SIÊU CƯỜNG HÓA · 2 VẠCH' : ultCutIn.fighterName}</span>
          </div>
        </div>
      )}

      {/* BOTTOM HUD: Dual Segmented Blue Energy Bars (0–3) + Skill Action Deck */}
      <div className="sa-hud-bottom">
        {/* P1 Energy */}
        <div className="sa-energy-box is-p1">
          <div className={`sa-stock-badge${p1Stocks > 0 ? ' is-ready' : ''}`}>{p1Stocks}</div>
          <div className="sa-energy-meter">
            <div className="sa-energy-segs" aria-label={`Năng lượng P1: ${p1State.energy}/300`}>
              {[0, 1, 2].map((seg) => {
                const fill = p1Stocks > seg ? 100 : p1Stocks === seg ? p1SubPct : 0;
                return (
                  <div key={seg} className="sa-energy-seg">
                    <div className="sa-energy-fill" style={{ width: `${fill}%` }} />
                  </div>
                );
              })}
            </div>
            <span className="sa-energy-caption">{p1State.energy}/300</span>
          </div>
        </div>

        {/* Center Interactive Skill & Movement Deck */}
        {myState && mySpec && (
          <div className="sa-skill-deck" role="group" aria-label="Bảng kỹ năng và thao tác chiến đấu">
            {/* Compact touch movement pads shown on mobile/touch */}
            <div className="sa-touch-pad">
              <button
                type="button"
                className="sa-pad-btn"
                aria-label="Đi sang trái"
                onPointerDown={() => setTouchFlag('left', true)}
                onPointerUp={() => setTouchFlag('left', false)}
                onPointerLeave={() => setTouchFlag('left', false)}
                onPointerCancel={() => setTouchFlag('left', false)}
              >
                <ArrowLeft size={16} />
              </button>
              <button
                type="button"
                className="sa-pad-btn"
                aria-label="Đi sang phải"
                onPointerDown={() => setTouchFlag('right', true)}
                onPointerUp={() => setTouchFlag('right', false)}
                onPointerLeave={() => setTouchFlag('right', false)}
                onPointerCancel={() => setTouchFlag('right', false)}
              >
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="sa-pad-btn"
                aria-label="Nhảy"
                disabled={!canFight}
                onClick={() => onAction('JUMP', {})}
              >
                <ArrowUp size={16} />
              </button>
            </div>

            <button
              type="button"
              className="sa-skill-btn"
              disabled={!canFight}
              title={mySpec.normalCombo.name}
              onClick={() => onAction('ATTACK', {})}
            >
              <Swords size={15} aria-hidden="true" />
              <span className="sa-sk-label">Đánh</span>
              <span className="sa-combo-pips" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`sa-combo-pip${myState.action === 'ATTACK' && myState.comboStep >= step ? ' is-lit' : ''}`}
                  />
                ))}
              </span>
              <kbd>J</kbd>
            </button>

            <button
              type="button"
              className={`sa-skill-btn${myState.cd1Ms > 0 ? ' is-cooling' : ''}`}
              disabled={!canFight || myState.cd1Ms > 0}
              title={mySpec.skill1.name}
              onClick={() => onAction('SKILL_1', {})}
            >
              <Flame size={15} aria-hidden="true" />
              <span className="sa-sk-label">
                {myState.cd1Ms > 0 ? `${(myState.cd1Ms / 1000).toFixed(1)}s` : 'Chiêu 1'}
              </span>
              <span className="sa-skill-pips" aria-hidden="true">
                <span className={`sa-sk-pip${myState.cd1Ms <= 0 ? ' is-ready' : ''}`} />
              </span>
              {myState.cd1Ms > 0 && mySpec.skill1.cooldownMs > 0 && (
                <span
                  className="sa-cd-bar"
                  aria-hidden="true"
                  style={{ width: `${Math.min(100, (myState.cd1Ms / mySpec.skill1.cooldownMs) * 100)}%` }}
                />
              )}
              <kbd>U</kbd>
            </button>

            <button
              type="button"
              className={`sa-skill-btn${myState.cd2Ms > 0 ? ' is-cooling' : ''}`}
              disabled={!canFight || myState.cd2Ms > 0}
              title={mySpec.skill2.name}
              onClick={() => onAction('SKILL_2', {})}
            >
              <Flame size={15} aria-hidden="true" />
              <span className="sa-sk-label">
                {myState.cd2Ms > 0 ? `${(myState.cd2Ms / 1000).toFixed(1)}s` : 'Chiêu 2'}
              </span>
              <span className="sa-skill-pips" aria-hidden="true">
                <span className={`sa-sk-pip${myState.cd2Ms <= 0 ? ' is-ready' : ''}`} />
              </span>
              {myState.cd2Ms > 0 && mySpec.skill2.cooldownMs > 0 && (
                <span
                  className="sa-cd-bar"
                  aria-hidden="true"
                  style={{ width: `${Math.min(100, (myState.cd2Ms / mySpec.skill2.cooldownMs) * 100)}%` }}
                />
              )}
              <kbd>I</kbd>
            </button>

            <button
              type="button"
              className={`sa-skill-btn is-ult${myState.energy >= 100 ? ' is-ready' : ''}${myState.energy >= 200 ? ' is-super' : ''}`}
              disabled={!canFight || myState.energy < 100}
              title={mySpec.ultimate.name}
              onClick={() => onAction('ULTIMATE', {})}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span className="sa-sk-label">{myState.energy >= 200 ? 'Siêu Ult' : 'Chiêu cuối'}</span>
              <kbd>L</kbd>
            </button>

            <button
              type="button"
              className={`sa-skill-btn is-util${myState.blocking ? ' is-active' : ''}`}
              disabled={!canFight}
              title="Giữ để ngồi xuống & đỡ đòn (-70% sát thương)"
              onPointerDown={() => setTouchFlag('blocking', true)}
              onPointerUp={() => setTouchFlag('blocking', false)}
              onPointerLeave={() => setTouchFlag('blocking', false)}
              onPointerCancel={() => setTouchFlag('blocking', false)}
            >
              <Shield size={15} aria-hidden="true" />
              <span className="sa-sk-label">Ngồi</span>
              <kbd>↓</kbd>
            </button>
          </div>
        )}

        {/* P2 Energy */}
        <div className="sa-energy-box is-p2">
          <div className="sa-energy-meter">
            <div className="sa-energy-segs is-right" aria-label={`Năng lượng P2: ${p2State.energy}/300`}>
              {[0, 1, 2].map((seg) => {
                const fill = p2Stocks > seg ? 100 : p2Stocks === seg ? p2SubPct : 0;
                return (
                  <div key={seg} className="sa-energy-seg">
                    <div className="sa-energy-fill is-right" style={{ width: `${fill}%` }} />
                  </div>
                );
              })}
            </div>
            <span className="sa-energy-caption is-right">{p2State.energy}/300</span>
          </div>
          <div className={`sa-stock-badge${p2Stocks > 0 ? ' is-ready' : ''}`}>{p2Stocks}</div>
        </div>
      </div>
    </div>
  );
}
