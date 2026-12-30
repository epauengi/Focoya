import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CharacterAvatarImage } from '../../../character/CharacterAvatarImage';
import {
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
  type CharacterRig,
} from '../../../character/characterBuilder3D';
import { makePresetAppearance } from '../../../character/characterModel';
import { SoloArenaFighterAnimator } from './soloArenaAnimator';
import { enhanceFighterMaterial } from './soloArenaShaders';
import type { SoloArenaFighterRuntime, SoloArenaFighterSpec } from './soloArenaTypes';
import { CombatRibbonTrail, SoloArenaVfxManager, type ProjectileVisualEntry } from './soloArenaVfx';

export type PreviewMoveCommand = {
  action:
    | 'IDLE'
    | 'RUN'
    | 'DASH'
    | 'JUMP'
    | 'CROUCH'
    | 'INTRO'
    | 'AIR_ATTACK'
    | 'VICTORY'
    | 'ATTACK'
    | 'SKILL_1'
    | 'SKILL_2'
    | 'ULTIMATE';
  seq: number;
};

interface SoloArenaPreview3DProps {
  fighterCode: string;
  spec: SoloArenaFighterSpec;
  previewMove: PreviewMoveCommand | null;
  reducedMotion: boolean;
  slowMo?: boolean;
}

function makePreviewRuntime(fighterCode: string): SoloArenaFighterRuntime {
  return {
    fighterCode,
    locked: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 1000,
    maxHp: 1000,
    energy: 150,
    maxEnergy: 300,
    action: 'IDLE',
    actionSkillSlot: null,
    actionTicks: 0,
    comboStep: 0,
    comboCount: 0,
    stunTicks: 0,
    invulnTicks: 0,
    blocking: false,
    charging: false,
    cd1Ms: 0,
    cd2Ms: 0,
    dashCdMs: 0,
  };
}

/**
 * Interactive 3D turntable pedestal preview inside the Solo Arena fighter inspector.
 * Supports 360-degree drag rotation and live move-card previews (combo, S1, S2, Ultimate).
 * Fully disposes its WebGL context on unmount before combat stage mounts.
 */
export function SoloArenaPreview3D({
  fighterCode,
  spec,
  previewMove,
  reducedMotion,
  slowMo = false,
}: SoloArenaPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  const stateRef = useRef({
    spec,
    fighterCode,
    slowMo,
    userYaw: 0.35,
    dragging: false,
    lastPointerX: 0,
    activeAction: 'IDLE' as PreviewMoveCommand['action'],
    actionElapsedMs: 0,
    actionDurationMs: 0,
    comboStep: 1,
    comboNextMs: 0,
    actionSeq: 1,
    actionTotalTicks: 7,
    pendingCastVfx: false,
    simNowMs: performance.now(),
    hitstopUntilSimMs: 0,
    ringPulse: 0,
  });
  stateRef.current.spec = spec;
  stateRef.current.fighterCode = fighterCode;
  stateRef.current.slowMo = slowMo;

  // Handle click-to-preview move triggers from Inspector buttons
  useEffect(() => {
    if (!previewMove || previewMove.action === 'IDLE') {
      stateRef.current.activeAction = 'IDLE';
      stateRef.current.actionElapsedMs = 0;
      stateRef.current.actionDurationMs = 0;
      return;
    }
    const s = stateRef.current;
    s.activeAction = previewMove.action;
    s.actionElapsedMs = 0;
    s.actionSeq += 1;
    s.hitstopUntilSimMs = 0;
    if (previewMove.action === 'ATTACK') {
      s.comboStep = 1;
      s.comboNextMs = 380;
      s.actionTotalTicks = 7;
      s.actionDurationMs = 1180;
    } else if (previewMove.action === 'AIR_ATTACK') {
      s.comboStep = 1;
      s.comboNextMs = 380;
      s.actionTotalTicks = 7;
      s.actionDurationMs = 1220;
    } else if (previewMove.action === 'INTRO') {
      s.actionTotalTicks = 32;
      s.actionDurationMs = 1600;
    } else if (previewMove.action === 'ULTIMATE') {
      s.actionTotalTicks = 20;
      s.actionDurationMs = 1050;
      s.pendingCastVfx = true;
    } else if (previewMove.action === 'SKILL_1' || previewMove.action === 'SKILL_2') {
      s.actionTotalTicks = 13;
      s.actionDurationMs = 720;
      s.pendingCastVfx = true;
    } else if (previewMove.action === 'DASH') {
      s.actionTotalTicks = 8;
      s.actionDurationMs = 420;
    } else if (previewMove.action === 'JUMP') {
      s.actionTotalTicks = 15;
      s.actionDurationMs = 760;
    } else if (previewMove.action === 'RUN' || previewMove.action === 'CROUCH' || previewMove.action === 'VICTORY') {
      // Sustained state previews until the user clicks another pill or move tab
      s.actionTotalTicks = 12;
      s.actionDurationMs = Number.POSITIVE_INFINITY;
    } else {
      s.actionTotalTicks = 0;
      s.actionDurationMs = 0;
    }
  }, [previewMove]);

  useEffect(() => {
    if (reducedMotion || failed || !hostRef.current) return;
    const container = hostRef.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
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
    scene.environmentIntensity = 0.34;

    const camera = new THREE.PerspectiveCamera(28, 16 / 10, 0.1, 30);
    camera.position.set(0, 1.28, 4.05);
    camera.lookAt(0, 0.82, 0);

    // Calibrated lighting matching combat stage
    scene.add(new THREE.HemisphereLight('#dce7ff', '#1e1b2e', 0.62));
    const keyLight = new THREE.DirectionalLight('#fff4e2', 1.35);
    keyLight.position.set(2.5, 5.2, 4.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.45);
    rimLight.position.set(-2.5, 2.8, -3.5);
    scene.add(rimLight);

    // Holographic pedestal ring tinted to fighter accent
    const ringGeo = new THREE.RingGeometry(0.68, 0.82, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.spec.accentHex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const discGeo = new THREE.CircleGeometry(0.72, 32);
    const discMat = new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.28 });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    scene.add(disc);

    const holder = new THREE.Group();
    scene.add(holder);

    const vfx = new SoloArenaVfxManager(scene);
    const trail = new CombatRibbonTrail(scene);
    const tipPos = new THREE.Vector3();
    const basePos = new THREE.Vector3();
    const previewProjectiles: Array<{ entry: ProjectileVisualEntry; vx: number; bornAt: number; ttlMs: number }> = [];

    let rig: CharacterRig | null = null;
    let animator: SoloArenaFighterAnimator | null = null;
    let loadedCode = '';
    let loadingCode = '';
    let disposed = false;
    let rafId = 0;
    let lastMs = performance.now();
    const startMs = lastMs;

    const ensureRig = async (code: string, accentHex: string) => {
      if (loadedCode === code || loadingCode === code) return;
      loadingCode = code;
      try {
        const appearance = makePresetAppearance(code);
        const assets = await loadCharacter(appearance);
        if (disposed || loadingCode !== code) return;
        const nextRig = buildCharacterRig(appearance, assets);
        nextRig.model.traverse((n) => {
          const m = n as THREE.Mesh;
          if (!m.isMesh) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              enhanceFighterMaterial(mat, accentHex);
            }
          }
        });
        if (rig) {
          animator?.dispose();
          holder.remove(rig.root);
          disposeCharacterRig(rig);
        }
        rig = nextRig;
        animator = new SoloArenaFighterAnimator(nextRig, code);
        loadedCode = code;
        holder.add(nextRig.root);
      } catch {
        // Fallback keeps pedestal visible
      }
    };

    const resize = () => {
      if (disposed) return;
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(140, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    const loop = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(loop);
      const now = performance.now();
      const rawDt = THREE.MathUtils.clamp((now - lastMs) * 0.001, 0.001, 0.05);
      lastMs = now;
      const s = stateRef.current;
      const timeScale = s.slowMo ? 0.35 : 1;
      const dt = rawDt * timeScale;
      s.simNowMs += dt * 1000;
      const simNow = s.simNowMs;
      const t = (simNow - startMs) * 0.001;
      const hitstopFrozen = simNow < s.hitstopUntilSimMs;

      ringMat.color.set(s.spec.accentHex);
      s.ringPulse *= Math.pow(0.04, rawDt);
      ring.scale.setScalar(1 + s.ringPulse * 0.28);
      ringMat.opacity = 0.52 + s.ringPulse * 0.38;
      void ensureRig(s.fighterCode, s.spec.accentHex);

      if (!s.dragging) {
        s.userYaw += Math.sin(t * 0.7) * rawDt * 0.08;
      }
      holder.rotation.y = s.userYaw;

      // Dynamically frame camera to character boundsHeight (1.18m mascots -> 1.76m tall fighters)
      const h = rig?.boundsHeight ?? 1.5;
      const targetLookY = h * 0.52;
      const targetCamY = h * 0.78;
      const targetCamZ = 2.65 + h * 0.88;
      const camLerp = Math.min(1, 6 * rawDt);
      camera.position.y += (targetCamY - camera.position.y) * camLerp;
      camera.position.z += (targetCamZ - camera.position.z) * camLerp;
      camera.lookAt(0, targetLookY, 0);

      if (!hitstopFrozen && s.activeAction !== 'IDLE') {
        s.actionElapsedMs += dt * 1000;
      }
      if (s.activeAction !== 'IDLE' && s.actionElapsedMs > s.actionDurationMs) {
        s.activeAction = 'IDLE';
        s.actionElapsedMs = 0;
      } else if (
        (s.activeAction === 'ATTACK' || s.activeAction === 'AIR_ATTACK')
        && s.actionElapsedMs > s.comboNextMs
        && s.comboStep < 3
      ) {
        s.comboStep += 1;
        s.actionSeq += 1;
        s.actionTotalTicks = s.comboStep === 3 ? 8 : 7;
        s.comboNextMs += 380;
      }

      const act = s.activeAction;
      const rt = makePreviewRuntime(s.fighterCode);
      let isWinner = false;
      let isIntro = false;

      if (act === 'RUN') {
        rt.action = 'IDLE';
        rt.vx = s.spec.moveSpeed;
      } else if (act === 'DASH') {
        rt.action = 'DASH';
        rt.vx = s.spec.moveSpeed * 2.2;
        rt.actionTicks = 8;
        rt.actionTotalTicks = s.actionTotalTicks;
        rt.actionSeq = s.actionSeq;
      } else if (act === 'JUMP') {
        rt.action = 'IDLE';
        const jp = THREE.MathUtils.clamp(s.actionElapsedMs / 760, 0, 1);
        rt.y = Math.sin(jp * Math.PI) * 1.15;
        rt.vy = Math.cos(jp * Math.PI) * 0.45;
      } else if (act === 'AIR_ATTACK') {
        rt.action = 'ATTACK';
        rt.comboStep = s.comboStep;
        rt.actionTicks = s.actionTotalTicks;
        rt.actionTotalTicks = s.actionTotalTicks;
        rt.actionSeq = s.actionSeq;
        const ap = THREE.MathUtils.clamp(s.actionElapsedMs / 1220, 0, 1);
        rt.y = 0.25 + Math.sin(ap * Math.PI) * 0.85;
        rt.vy = Math.cos(ap * Math.PI) * 0.28;
      } else if (act === 'INTRO') {
        rt.action = 'IDLE';
        isIntro = true;
      } else if (act === 'CROUCH') {
        rt.action = 'IDLE';
        rt.blocking = true;
      } else if (act === 'VICTORY') {
        rt.action = 'IDLE';
        isWinner = true;
      } else {
        rt.action = act;
        rt.actionSkillSlot = act === 'IDLE' ? null : act;
        rt.comboStep = act === 'ATTACK' ? s.comboStep : 0;
        rt.actionTicks = act === 'ULTIMATE' ? 20 : act === 'ATTACK' ? 7 : 13;
        rt.actionTotalTicks = s.actionTotalTicks;
        rt.actionSeq = s.actionSeq;
      }

      if (animator) {
        animator.update({
          fighter: rt,
          spec: s.spec,
          dt,
          nowMs: simNow,
          elapsedSec: t,
          isWinner,
          isLoser: false,
          isIntro,
          reducedMotion: false,
          hitstopFrozen,
        });

        holder.position.y = rt.y;

        const slash = animator.consumeSlashCue();
        if (slash) {
          s.ringPulse = 1.0;
          s.hitstopUntilSimMs = simNow + 24;
          vfx.spawnCrescentSlash(0, rt.y + (slash.yOffset ?? 0.95), 1, slash.style, slash.color ?? s.spec.accentHex, slash.secondary ?? s.spec.secondaryHex, slash.radius ?? 1.25);
          vfx.spawnShockRing(0, 0.04, s.spec.accentHex, 1.05, true);
        }
        const extraSlash = animator.consumeExtraSlashCue();
        if (extraSlash) {
          vfx.spawnCrescentSlash(0, rt.y + (extraSlash.yOffset ?? 0.95), 1, extraSlash.style, extraSlash.color ?? s.spec.secondaryHex, extraSlash.secondary ?? '#ffffff', extraSlash.radius ?? 1.15);
        }
        if (s.pendingCastVfx) {
          s.pendingCastVfx = false;
          s.ringPulse = 1.0;
          vfx.spawnSignatureCastCue(animator.vfxSignature, 0, 0.95, 1, s.spec.accentHex);
          const sk = act === 'SKILL_1' ? s.spec.skill1 : act === 'SKILL_2' ? s.spec.skill2 : act === 'ULTIMATE' ? s.spec.ultimate : null;
          if (sk) {
            if (sk.delivery === 'BEAM') {
              vfx.spawnBeam(1.8, 0.95, 1, s.spec.accentHex, act === 'ULTIMATE' ? 0.92 : 0.65, s.spec.vfx);
            } else if (sk.delivery === 'METEOR') {
              vfx.spawnMeteor(1.15, s.spec.accentHex, act === 'ULTIMATE' ? 0.95 : 0.72, s.spec.vfx);
            } else if (sk.delivery === 'AOE_BURST') {
              vfx.spawnAoeBurst(0, s.spec.accentHex, act === 'ULTIMATE' ? 2.1 : 1.55, s.spec.vfx);
            } else if (sk.delivery === 'HEAL_SHOCKWAVE') {
              vfx.spawnHealEffect(0);
              vfx.spawnShockRing(0, 0.1, s.spec.accentHex, 1.5, true);
            } else if (sk.delivery === 'PROJECTILE' || sk.delivery === 'MULTI_SHOT') {
              const count = sk.delivery === 'MULTI_SHOT' ? 3 : 1;
              for (let i = 0; i < count; i++) {
                const entry = vfx.createProjectileVisual(s.spec.accentHex, s.spec.secondaryHex, 0.42, act === 'ULTIMATE', s.spec.vfx);
                entry.group.position.set(0.35, 0.85 + (i - (count - 1) * 0.5) * 0.25, 0.15);
                previewProjectiles.push({ entry, vx: 3.8 + i * 0.45, bornAt: simNow, ttlMs: 640 });
              }
            }
          }
        }
        const dual = animator.getDualTrailWorldPos(tipPos, basePos);
        if (dual.hasBase) {
          trail.updateDual(dual.worldPos, dual.baseWorldPos, dual.active, dual.accentHex, dual.secondaryHex, t);
        } else {
          trail.update(dual.worldPos, dual.active, dual.accentHex, dual.width, t);
        }
      }

      for (let i = previewProjectiles.length - 1; i >= 0; i--) {
        const pp = previewProjectiles[i];
        if (simNow - pp.bornAt >= pp.ttlMs) {
          pp.entry.dispose();
          previewProjectiles.splice(i, 1);
          continue;
        }
        pp.entry.group.position.x += pp.vx * dt;
        pp.entry.halo.rotation.z += 7.4 * dt;
        pp.entry.halo.rotation.x += 3.8 * dt;
      }

      vfx.update(dt, now);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      animator?.dispose();
      trail.dispose();
      for (const pp of previewProjectiles) pp.entry.dispose();
      previewProjectiles.length = 0;
      vfx.dispose();
      if (rig) disposeCharacterRig(rig);
      ringGeo.dispose();
      ringMat.dispose();
      discGeo.dispose();
      discMat.dispose();
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [reducedMotion, failed]);

  if (reducedMotion || failed) {
    return (
      <div className="sa-preview-fallback">
        <CharacterAvatarImage
          appearance={makePresetAppearance(fighterCode)}
          variant="full"
          pose="BREAK"
          size={180}
          className="sa-inspector-img"
          alt={spec.name}
        />
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className="sa-preview-3d"
      role="img"
      aria-label={`Mô hình 3D xoay được của ${spec.name}`}
      onPointerDown={(e) => {
        stateRef.current.dragging = true;
        stateRef.current.lastPointerX = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!stateRef.current.dragging) return;
        const dx = e.clientX - stateRef.current.lastPointerX;
        stateRef.current.lastPointerX = e.clientX;
        stateRef.current.userYaw += dx * 0.014;
      }}
      onPointerUp={(e) => {
        stateRef.current.dragging = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        stateRef.current.dragging = false;
      }}
    />
  );
}
