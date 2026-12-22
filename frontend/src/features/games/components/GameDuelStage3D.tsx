import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyBoardCharacterPose,
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
  type CharacterRig,
} from '../../character/characterBuilder3D';
import { CharacterAvatarImage } from '../../character/CharacterAvatarImage';
import {
  decodeCharacterAvatarKey,
  encodeCharacterAvatarKey,
  makePresetAppearance,
  sameAppearance,
  type CharacterAppearance,
} from '../../character/characterModel';
import type { GameEmoteCode, GameSeatInfo, GameStateEvent, PlayerSlot } from '../engine/gameTypes';

export const EMOTE_META: Record<GameEmoteCode, { emoji: string; label: string }> = {
  WAVE: { emoji: '👋', label: 'Chào' },
  GG: { emoji: '👏', label: 'Hay!' },
  THINK: { emoji: '🤔', label: 'Suy nghĩ' },
  SHOCK: { emoji: '😱', label: 'Bất ngờ' },
  FIRE: { emoji: '🔥', label: 'Cháy!' },
  LAUGH: { emoji: '😂', label: 'Cười' },
};

export type DuelStageMode = 'duel' | 'reaction' | 'quiz';

export type ActiveEmoteMap = Partial<
  Record<PlayerSlot, { code: GameEmoteCode; seq: number; displayName: string; at: number }>
>;

type FighterRuntime = {
  slot: 'P1' | 'P2';
  holder: THREE.Group;
  rigHolder: THREE.Group;
  pedestal: THREE.Mesh;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  podium: THREE.Mesh | null;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  baseX: number;
  baseYaw: number;
  reactUntil: number;
  reactKind: 'none' | 'cheer' | 'wave' | 'stumble' | 'lunge';
};

const FALLBACK_DUEL: Record<'P1' | 'P2', CharacterAppearance> = {
  P1: makePresetAppearance('skin_doraemon'),
  P2: makePresetAppearance('skin_chiikawa'),
};

function resolveSeatAppearance(seat: GameSeatInfo | null, slot: 'P1' | 'P2'): CharacterAppearance {
  return decodeCharacterAvatarKey(seat?.avatarKey) ?? FALLBACK_DUEL[slot];
}

export function GameDuelStage3D({
  gameState,
  mode,
  emotesBySlot,
}: {
  gameState: GameStateEvent;
  mode: DuelStageMode;
  emotesBySlot: ActiveEmoteMap;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const latestStateRef = useRef(gameState);
  const latestModeRef = useRef(mode);
  const latestEmotesRef = useRef(emotesBySlot);
  const lastEmoteSeqRef = useRef<Record<'P1' | 'P2', number>>({ P1: 0, P2: 0 });
  const controllerRef = useRef<{
    syncState: (state: GameStateEvent, stageMode: DuelStageMode) => void;
    triggerEmote: (slot: 'P1' | 'P2', code: GameEmoteCode) => void;
  } | null>(null);

  latestStateRef.current = gameState;
  latestModeRef.current = mode;
  latestEmotesRef.current = emotesBySlot;

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  // Expire visible emote bubbles every 400ms only when an emote is active
  const hasAnyEmote = Boolean(emotesBySlot.P1 || emotesBySlot.P2);
  useEffect(() => {
    if (!hasAnyEmote) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 400);
    return () => clearInterval(id);
  }, [hasAnyEmote, emotesBySlot.P1?.seq, emotesBySlot.P2?.seq]);

  useEffect(() => {
    if (reducedMotion || !hostRef.current) return;
    const container = hostRef.current;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(30, 16 / 5, 0.1, 40);
    camera.position.set(0, 1.85, 6.2);
    camera.lookAt(0, 0.9, 0);

    // Studio three-point lighting
    const hemi = new THREE.HemisphereLight('#e6f0ff', '#1b2033', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 2.0);
    keyLight.position.set(3.2, 5.5, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.85);
    rimLight.position.set(-4, 3.2, -3.5);
    scene.add(rimLight);

    const flashLight = new THREE.PointLight('#22c55e', 0, 9);
    flashLight.position.set(0, 2.2, 1.2);
    scene.add(flashLight);

    // Subtle dark stage deck
    const floorGeo = new THREE.CylinderGeometry(3.5, 3.8, 0.14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#14192b',
      roughness: 0.75,
      metalness: 0.18,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.08;
    floor.receiveShadow = true;
    scene.add(floor);

    const centerStripGeo = new THREE.PlaneGeometry(0.06, 2.4);
    const centerStripMat = new THREE.MeshBasicMaterial({
      color: '#6366f1',
      transparent: true,
      opacity: 0.42,
    });
    const centerStrip = new THREE.Mesh(centerStripGeo, centerStripMat);
    centerStrip.rotation.x = -Math.PI / 2;
    centerStrip.position.y = 0.002;
    scene.add(centerStrip);

    const makeFighter = (slot: 'P1' | 'P2', baseX: number, color: string): FighterRuntime => {
      const holder = new THREE.Group();
      holder.position.set(baseX, 0, 0);
      scene.add(holder);

      const rigHolder = new THREE.Group();
      rigHolder.position.y = 0.08;
      rigHolder.scale.setScalar(0.84);
      const baseYaw = slot === 'P1' ? 0.62 : -0.62;
      rigHolder.rotation.y = baseYaw;
      holder.add(rigHolder);

      const pedGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.1, 32);
      const pedMat = new THREE.MeshStandardMaterial({
        color: '#1e253b',
        roughness: 0.45,
        metalness: 0.35,
      });
      const pedestal = new THREE.Mesh(pedGeo, pedMat);
      pedestal.position.y = 0.03;
      pedestal.receiveShadow = true;
      holder.add(pedestal);

      const haloGeo = new THREE.RingGeometry(0.68, 0.8, 36);
      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.085;
      holder.add(halo);

      let podium: THREE.Mesh | null = null;
      if (latestModeRef.current === 'quiz') {
        const podGeo = new THREE.BoxGeometry(0.7, 0.56, 0.36);
        const podMat = new THREE.MeshStandardMaterial({
          color: slot === 'P1' ? '#1d4ed8' : '#be123c',
          roughness: 0.4,
          metalness: 0.25,
        });
        podium = new THREE.Mesh(podGeo, podMat);
        podium.position.set(0, 0.32, 0.62);
        podium.castShadow = true;
        holder.add(podium);
      }

      return {
        slot,
        holder,
        rigHolder,
        pedestal,
        halo,
        haloMat,
        podium,
        rig: null,
        appearance: null,
        loadingKey: '',
        baseX,
        baseYaw,
        reactUntil: 0,
        reactKind: 'none',
      };
    };

    const fighters: Record<'P1' | 'P2', FighterRuntime> = {
      P1: makeFighter('P1', -1.42, '#60a5fa'),
      P2: makeFighter('P2', 1.42, '#fb7185'),
    };

    let disposed = false;

    const loadSeatRig = async (f: FighterRuntime, appearance: CharacterAppearance) => {
      const key = encodeCharacterAvatarKey(appearance);
      if (f.loadingKey === key || (f.appearance && sameAppearance(f.appearance, appearance))) return;
      f.loadingKey = key;
      try {
        const assets = await loadCharacter(appearance);
        if (disposed || f.loadingKey !== key) return;
        const rig = buildCharacterRig(appearance, assets);
        rig.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) {
            obj.castShadow = true;
          }
        });
        if (f.rig) {
          f.rigHolder.remove(f.rig.root);
          disposeCharacterRig(f.rig);
        }
        f.rig = rig;
        f.appearance = appearance;
        f.rigHolder.add(rig.root);
        applyBoardCharacterPose(rig, 'Idle', 0, false);
      } catch {
        // Keep glowing pedestal visible if GLB load fails
      }
    };

    const syncState = (st: GameStateEvent, stageMode: DuelStageMode) => {
      void loadSeatRig(fighters.P1, resolveSeatAppearance(st.seats.P1, 'P1'));
      void loadSeatRig(fighters.P2, resolveSeatAppearance(st.seats.P2, 'P2'));

      // Toggle quiz podium visibility dynamically
      for (const slot of ['P1', 'P2'] as const) {
        const f = fighters[slot];
        if (stageMode === 'quiz' && !f.podium) {
          const podGeo = new THREE.BoxGeometry(0.7, 0.56, 0.36);
          const podMat = new THREE.MeshStandardMaterial({
            color: slot === 'P1' ? '#1d4ed8' : '#be123c',
            roughness: 0.4,
            metalness: 0.25,
          });
          f.podium = new THREE.Mesh(podGeo, podMat);
          f.podium.position.set(0, 0.32, 0.62);
          f.podium.castShadow = true;
          f.holder.add(f.podium);
        } else if (f.podium) {
          f.podium.visible = stageMode === 'quiz';
        }
      }

      // Reaction battle flash & lunge cues
      const phase = typeof st.state.phase === 'string' ? st.state.phase : '';
      const lastRoundWinner = typeof st.state.lastRoundWinner === 'string' ? st.state.lastRoundWinner : null;
      const lastRoundNote = typeof st.state.lastRoundNote === 'string' ? st.state.lastRoundNote : null;
      const now = performance.now();

      if (stageMode === 'reaction' && (phase === 'ROUND_RESULT' || phase === 'FINISHED')) {
        if (lastRoundWinner === 'P1' || lastRoundWinner === 'P2') {
          const winF = fighters[lastRoundWinner];
          const loseF = fighters[lastRoundWinner === 'P1' ? 'P2' : 'P1'];
          winF.reactKind = 'lunge';
          winF.reactUntil = now + 1100;
          loseF.reactKind = lastRoundNote === 'FALSE_START' ? 'stumble' : 'none';
          loseF.reactUntil = now + 900;
        }
      } else if (stageMode === 'quiz' && (phase === 'RESULT' || phase === 'ROUND_RESULT')) {
        if (lastRoundWinner === 'P1' || lastRoundWinner === 'P2') {
          fighters[lastRoundWinner].reactKind = 'cheer';
          fighters[lastRoundWinner].reactUntil = now + 1200;
        }
      }

      if (st.status === 'FINISHED' && (st.winner === 'P1' || st.winner === 'P2')) {
        fighters[st.winner].reactKind = 'cheer';
        fighters[st.winner].reactUntil = now + 4000;
      }
    };

    const triggerEmote = (slot: 'P1' | 'P2', code: GameEmoteCode) => {
      const f = fighters[slot];
      const now = performance.now();
      f.reactUntil = now + 1400;
      if (code === 'GG' || code === 'FIRE' || code === 'LAUGH') {
        f.reactKind = 'cheer';
      } else if (code === 'SHOCK') {
        f.reactKind = 'stumble';
      } else {
        f.reactKind = 'wave';
      }
    };

    controllerRef.current = { syncState, triggerEmote };
    syncState(latestStateRef.current, latestModeRef.current);

    const resize = () => {
      if (disposed) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let rafId = 0;
    const t0 = performance.now();
    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const t = (now - t0) * 0.001;
      const st = latestStateRef.current;
      const sm = latestModeRef.current;
      const phase = typeof st.state.phase === 'string' ? st.state.phase : '';

      // Reaction battle green/red ambient cue
      if (sm === 'reaction') {
        if (phase === 'GO') {
          flashLight.color.set('#22c55e');
          flashLight.intensity = 2.6 + Math.sin(t * 14) * 0.4;
          centerStripMat.color.set('#22c55e');
          centerStripMat.opacity = 0.9;
        } else if (phase === 'WAITING') {
          flashLight.color.set('#ef4444');
          flashLight.intensity = 1.1 + Math.sin(t * 6) * 0.25;
          centerStripMat.color.set('#ef4444');
          centerStripMat.opacity = 0.65;
        } else {
          flashLight.intensity *= 0.92;
          centerStripMat.color.set('#6366f1');
          centerStripMat.opacity = 0.35;
        }
      } else {
        flashLight.intensity *= 0.9;
        centerStripMat.color.set('#6366f1');
        centerStripMat.opacity = 0.38;
      }

      for (const slot of ['P1', 'P2'] as const) {
        const f = fighters[slot];
        const isActive = st.status === 'PLAYING' && (st.currentTurn === slot || st.mode === 'SIMULTANEOUS');
        const isWinner = st.status === 'FINISHED' && st.winner === slot;
        const targetOpacity = isWinner ? 0.98 : isActive ? 0.78 + Math.sin(t * 4.5) * 0.16 : 0.22;
        f.haloMat.opacity += (targetOpacity - f.haloMat.opacity) * 0.12;
        const targetScale = isWinner ? 1.12 : isActive ? 1.04 : 0.95;
        f.halo.scale.setScalar(f.halo.scale.x + (targetScale - f.halo.scale.x) * 0.1);

        // Pose & body choreography
        let pose: 'idle' | 'cheer' | 'wave' = 'idle';
        let lungeX = 0;
        let tiltZ = 0;
        let crouchY = 0;

        if (now < f.reactUntil) {
          if (f.reactKind === 'cheer') pose = 'cheer';
          else if (f.reactKind === 'wave') pose = 'wave';
          else if (f.reactKind === 'lunge') {
            pose = 'cheer';
            lungeX = slot === 'P1' ? 0.34 : -0.34;
          } else if (f.reactKind === 'stumble') {
            tiltZ = slot === 'P1' ? 0.14 : -0.14;
            crouchY = -0.05;
          }
        } else if (isWinner) {
          pose = 'cheer';
        } else if (sm === 'reaction' && phase === 'WAITING') {
          crouchY = -0.06 + Math.sin(t * 10 + (slot === 'P1' ? 0 : 1.4)) * 0.012;
        }

        const breathX = f.baseX + lungeX;
        f.holder.position.x += (breathX - f.holder.position.x) * 0.16;
        f.rigHolder.position.y += ((0.08 + crouchY) - f.rigHolder.position.y) * 0.16;
        f.rigHolder.rotation.z += (tiltZ - f.rigHolder.rotation.z) * 0.14;

        if (f.rig) {
          const clip =
            now < f.reactUntil && f.reactKind === 'lunge'
              ? 'Jump'
              : now < f.reactUntil && f.reactKind === 'stumble'
                ? 'Sit_Floor_Idle'
                : pose === 'cheer'
                  ? 'Cheer'
                  : pose === 'wave'
                    ? 'Break'
                    : 'Idle';
          applyBoardCharacterPose(f.rig, clip, t + (slot === 'P1' ? 0 : 0.9), false);
        }
      }

      // Gentle breathing camera sway
      camera.position.x = Math.sin(t * 0.35) * 0.16;
      camera.position.y = (sm === 'reaction' && phase === 'GO' ? 1.72 : 1.85) + Math.sin(t * 0.5) * 0.04;
      camera.lookAt(0, 0.88, 0);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controllerRef.current = null;
      for (const slot of ['P1', 'P2'] as const) {
        if (fighters[slot].rig) {
          disposeCharacterRig(fighters[slot].rig);
        }
      }
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [reducedMotion]);

  useEffect(() => {
    controllerRef.current?.syncState(gameState, mode);
  }, [gameState, mode]);

  useEffect(() => {
    for (const slot of ['P1', 'P2'] as const) {
      const em = emotesBySlot[slot];
      if (em && em.seq > lastEmoteSeqRef.current[slot]) {
        lastEmoteSeqRef.current[slot] = em.seq;
        controllerRef.current?.triggerEmote(slot, em.code);
      }
    }
  }, [emotesBySlot]);

  const p1Emote = emotesBySlot.P1 && nowMs - emotesBySlot.P1.at < 2600 ? emotesBySlot.P1 : null;
  const p2Emote = emotesBySlot.P2 && nowMs - emotesBySlot.P2.at < 2600 ? emotesBySlot.P2 : null;

  const p1Active = gameState.status === 'PLAYING' && gameState.currentTurn === 'P1';
  const p2Active = gameState.status === 'PLAYING' && gameState.currentTurn === 'P2';

  return (
    <div className={`duel-stage3d duel-stage3d--${mode}`} aria-label="Sân khấu nhân vật 3D đối kháng">
      {reducedMotion || webglFailed ? (
        <div className="duel-stage3d-fallback">
          <div className={`duel-fallback-slot${p1Active ? ' is-active' : ''}`}>
            <CharacterAvatarImage
              appearance={resolveSeatAppearance(gameState.seats.P1, 'P1')}
              variant="bust"
              pose={gameState.winner === 'P1' ? 'BREAK' : 'STUDYING'}
              className="duel-fallback-avatar"
            />
          </div>
          <span className="duel-stage3d-vs" aria-hidden="true">VS</span>
          <div className={`duel-fallback-slot${p2Active ? ' is-active' : ''}`}>
            <CharacterAvatarImage
              appearance={resolveSeatAppearance(gameState.seats.P2, 'P2')}
              variant="bust"
              pose={gameState.winner === 'P2' ? 'BREAK' : 'STUDYING'}
              className="duel-fallback-avatar"
            />
          </div>
        </div>
      ) : (
        <div ref={hostRef} className="duel-stage3d-canvas" />
      )}

      {/* Compact slot plates & emote bubbles */}
      <div className="duel-stage3d-overlay" aria-hidden="true">
        <div className={`duel-stage3d-plate is-p1${p1Active ? ' is-active' : ''}`}>
          {p1Emote && (
            <span key={p1Emote.seq} className="duel-emote-bubble">
              {EMOTE_META[p1Emote.code].emoji} {EMOTE_META[p1Emote.code].label}
            </span>
          )}
          <span className="duel-plate-name">{gameState.seats.P1?.displayName ?? 'Chờ P1'}</span>
        </div>

        <div className={`duel-stage3d-plate is-p2${p2Active ? ' is-active' : ''}`}>
          {p2Emote && (
            <span key={p2Emote.seq} className="duel-emote-bubble">
              {EMOTE_META[p2Emote.code].emoji} {EMOTE_META[p2Emote.code].label}
            </span>
          )}
          <span className="duel-plate-name">{gameState.seats.P2?.displayName ?? 'Chờ P2'}</span>
        </div>
      </div>
    </div>
  );
}
