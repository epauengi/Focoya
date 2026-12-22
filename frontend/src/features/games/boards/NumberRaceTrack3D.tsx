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
import { EMOTE_META, type ActiveEmoteMap } from '../components/GameDuelStage3D';
import type { GameSeatInfo, GameStateEvent } from '../engine/gameTypes';

const TRACK_START_X = -3.8;
const TRACK_END_X = 3.8;
const LANE_Z: Record<'P1' | 'P2', number> = { P1: -0.78, P2: 0.78 };
const LANE_COLOR: Record<'P1' | 'P2', string> = { P1: '#3b82f6', P2: '#f43f5e' };

const FALLBACK: Record<'P1' | 'P2', CharacterAppearance> = {
  P1: makePresetAppearance('skin_doraemon'),
  P2: makePresetAppearance('skin_chiikawa'),
};

type Runner = {
  slot: 'P1' | 'P2';
  holder: THREE.Group;
  rigHolder: THREE.Group;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  currentX: number;
  targetX: number;
  hopUntil: number;
  cheerUntil: number;
  lastProgress: number;
};

function resolveAppearance(seat: GameSeatInfo | null, slot: 'P1' | 'P2'): CharacterAppearance {
  return decodeCharacterAvatarKey(seat?.avatarKey) ?? FALLBACK[slot];
}

export function NumberRaceTrack3D({
  gameState,
  progressP1,
  progressP2,
  target,
  emotesBySlot,
}: {
  gameState: GameStateEvent;
  progressP1: number;
  progressP2: number;
  target: number;
  emotesBySlot?: ActiveEmoteMap;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const latestRef = useRef({ gameState, progressP1, progressP2, target });
  const syncRef = useRef<((st: GameStateEvent, p1: number, p2: number, tgt: number) => void) | null>(null);

  latestRef.current = { gameState, progressP1, progressP2, target };

  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  const hasEmote = Boolean(emotesBySlot?.P1 || emotesBySlot?.P2);
  useEffect(() => {
    if (!hasEmote) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 400);
    return () => clearInterval(id);
  }, [hasEmote, emotesBySlot?.P1?.seq, emotesBySlot?.P2?.seq]);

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

    const camera = new THREE.PerspectiveCamera(29, 16 / 4.8, 0.1, 40);
    camera.position.set(0, 3.05, 6.2);
    camera.lookAt(0, 0.45, 0);

    scene.add(new THREE.HemisphereLight('#e6f0ff', '#161b2e', 1.0));
    const key = new THREE.DirectionalLight('#fff5e6', 2.0);
    key.position.set(4, 6.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#67e8f9', 0.8);
    rim.position.set(-4, 3, -3.5);
    scene.add(rim);

    // Dual-lane neon sprint deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.16, 3.2),
      new THREE.MeshStandardMaterial({ color: '#141a2e', roughness: 0.72, metalness: 0.22 }),
    );
    deck.position.y = -0.09;
    deck.receiveShadow = true;
    scene.add(deck);

    // Lane carpets
    for (const slot of ['P1', 'P2'] as const) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(8.0, 0.02, 1.12),
        new THREE.MeshStandardMaterial({
          color: slot === 'P1' ? '#1e3a8a' : '#881337',
          roughness: 0.55,
          metalness: 0.15,
        }),
      );
      strip.position.set(0, 0.004, LANE_Z[slot]);
      strip.receiveShadow = true;
      scene.add(strip);

      // Glowing side rail
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(8.0, 0.04, 0.06),
        new THREE.MeshBasicMaterial({ color: LANE_COLOR[slot], transparent: true, opacity: 0.72 }),
      );
      rail.position.set(0, 0.02, LANE_Z[slot] + (slot === 'P1' ? -0.58 : 0.58));
      scene.add(rail);
    }

    // Milestone stripes (5, 10, 15, 20)
    for (let i = 1; i <= 4; i++) {
      const mx = TRACK_START_X + (TRACK_END_X - TRACK_START_X) * (i / 5);
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.05, 2.55),
        new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.35 }),
      );
      line.rotation.x = -Math.PI / 2;
      line.position.set(mx, 0.018, 0);
      scene.add(line);
    }

    // Start & Finish gates
    const buildArch = (x: number, color: string) => {
      const group = new THREE.Group();
      group.position.set(x, 0, 0);
      const postMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.5, emissive: color, emissiveIntensity: 0.25 });
      const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 1.55, 16);
      const pL = new THREE.Mesh(postGeo, postMat);
      pL.position.set(0, 0.77, -1.42);
      pL.castShadow = true;
      const pR = new THREE.Mesh(postGeo, postMat);
      pR.position.set(0, 0.77, 1.42);
      pR.castShadow = true;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 2.98), postMat);
      bar.position.set(0, 1.56, 0);
      bar.castShadow = true;
      group.add(pL, pR, bar);
      scene.add(group);
    };
    buildArch(TRACK_START_X - 0.16, '#64748b');
    buildArch(TRACK_END_X + 0.16, '#f59e0b');

    const progressToX = (prog: number, tgt: number) => {
      const ratio = Math.max(0, Math.min(1, tgt > 0 ? prog / tgt : 0));
      return TRACK_START_X + (TRACK_END_X - TRACK_START_X) * ratio;
    };

    const makeRunner = (slot: 'P1' | 'P2'): Runner => {
      const holder = new THREE.Group();
      const startX = progressToX(slot === 'P1' ? latestRef.current.progressP1 : latestRef.current.progressP2, latestRef.current.target);
      holder.position.set(startX, 0, LANE_Z[slot]);
      scene.add(holder);

      const rigHolder = new THREE.Group();
      rigHolder.rotation.y = Math.PI / 2;
      rigHolder.scale.setScalar(0.68);
      holder.add(rigHolder);

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.06, 24),
        new THREE.MeshStandardMaterial({ color: LANE_COLOR[slot], roughness: 0.35, metalness: 0.4 }),
      );
      ped.position.y = 0.03;
      ped.castShadow = true;
      holder.add(ped);

      return {
        slot,
        holder,
        rigHolder,
        rig: null,
        appearance: null,
        loadingKey: '',
        currentX: startX,
        targetX: startX,
        hopUntil: 0,
        cheerUntil: 0,
        lastProgress: slot === 'P1' ? latestRef.current.progressP1 : latestRef.current.progressP2,
      };
    };

    const runners: Record<'P1' | 'P2', Runner> = {
      P1: makeRunner('P1'),
      P2: makeRunner('P2'),
    };

    let disposed = false;

    const ensureRig = async (r: Runner, app: CharacterAppearance) => {
      const key = encodeCharacterAvatarKey(app);
      if (r.loadingKey === key || (r.appearance && sameAppearance(r.appearance, app))) return;
      r.loadingKey = key;
      try {
        const assets = await loadCharacter(app);
        if (disposed || r.loadingKey !== key) return;
        const rig = buildCharacterRig(app, assets);
        rig.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) obj.castShadow = true;
        });
        if (r.rig) {
          r.rigHolder.remove(r.rig.root);
          disposeCharacterRig(r.rig);
        }
        r.rig = rig;
        r.appearance = app;
        r.rigHolder.add(rig.root);
      } catch {
        // Keep colored runner disc visible if GLB load fails
      }
    };

    const sync = (st: GameStateEvent, p1: number, p2: number, tgt: number) => {
      void ensureRig(runners.P1, resolveAppearance(st.seats.P1, 'P1'));
      void ensureRig(runners.P2, resolveAppearance(st.seats.P2, 'P2'));
      const now = performance.now();
      for (const [slot, prog] of [['P1', p1], ['P2', p2]] as const) {
        const r = runners[slot];
        r.targetX = progressToX(prog, tgt);
        if (prog > r.lastProgress) {
          r.hopUntil = now + 420;
        }
        r.lastProgress = prog;
        if (st.status === 'FINISHED' && st.winner === slot) {
          r.cheerUntil = now + 5000;
        }
      }
    };

    syncRef.current = sync;
    sync(latestRef.current.gameState, latestRef.current.progressP1, latestRef.current.progressP2, latestRef.current.target);

    const resize = () => {
      if (disposed) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(110, container.clientHeight);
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

      for (const slot of ['P1', 'P2'] as const) {
        const r = runners[slot];
        r.currentX += (r.targetX - r.currentX) * 0.14;
        const hopRemaining = Math.max(0, r.hopUntil - now) / 420;
        const hopY = Math.sin(hopRemaining * Math.PI) * 0.36;
        r.holder.position.x = r.currentX;
        r.rigHolder.position.y = 0.06 + hopY;
        const moving = Math.abs(r.targetX - r.currentX) > 0.035;
        const cheering = now < r.cheerUntil;
        if (r.rig) {
          const clip = cheering
            ? 'Cheer'
            : hopRemaining > 0.22
              ? 'Jump'
              : moving
                ? 'Run'
                : 'Idle';
          applyBoardCharacterPose(r.rig, clip, t + (slot === 'P1' ? 0 : 0.7), false);
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      syncRef.current = null;
      for (const slot of ['P1', 'P2'] as const) {
        if (runners[slot].rig) disposeCharacterRig(runners[slot].rig);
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
    syncRef.current?.(gameState, progressP1, progressP2, target);
  }, [gameState, progressP1, progressP2, target]);

  const p1Emote = emotesBySlot?.P1 && nowMs - emotesBySlot.P1.at < 2600 ? emotesBySlot.P1 : null;
  const p2Emote = emotesBySlot?.P2 && nowMs - emotesBySlot.P2.at < 2600 ? emotesBySlot.P2 : null;

  return (
    <div className="nr-track3d" aria-label="Đường đua nhân vật 3D">
      {reducedMotion || webglFailed ? (
        <div className="nr-track3d-fallback">
          <div className="nr-fb-lane">
            <div className="nr-fb-runner" style={{ left: `${Math.min(100, (progressP1 / Math.max(1, target)) * 100)}%` }}>
              <CharacterAvatarImage
                appearance={resolveAppearance(gameState.seats.P1, 'P1')}
                variant="bust"
                pose={gameState.winner === 'P1' ? 'BREAK' : 'STUDYING'}
                className="nr-fb-avatar"
              />
            </div>
          </div>
          <div className="nr-fb-lane">
            <div className="nr-fb-runner" style={{ left: `${Math.min(100, (progressP2 / Math.max(1, target)) * 100)}%` }}>
              <CharacterAvatarImage
                appearance={resolveAppearance(gameState.seats.P2, 'P2')}
                variant="bust"
                pose={gameState.winner === 'P2' ? 'BREAK' : 'STUDYING'}
                className="nr-fb-avatar"
              />
            </div>
          </div>
        </div>
      ) : (
        <div ref={hostRef} className="nr-track3d-canvas" />
      )}

      {(p1Emote || p2Emote) && (
        <div className="nr-track3d-emotes" aria-hidden="true">
          <span>{p1Emote ? `${EMOTE_META[p1Emote.code].emoji} ${gameState.seats.P1?.displayName ?? 'P1'}` : ''}</span>
          <span>{p2Emote ? `${EMOTE_META[p2Emote.code].emoji} ${gameState.seats.P2?.displayName ?? 'P2'}` : ''}</span>
        </div>
      )}
    </div>
  );
}
