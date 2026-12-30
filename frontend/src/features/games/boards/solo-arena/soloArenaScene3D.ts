import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
  type CharacterRig,
} from '../../../character/characterBuilder3D';
import { makePresetAppearance } from '../../../character/characterModel';
import { SoloArenaFighterAnimator } from './soloArenaAnimator';
import {
  getFighterSpec,
  getStageSpec,
  type SoloArenaCombatEvent,
  type SoloArenaFighterRosterEntry,
  type SoloArenaProjectile,
  type SoloArenaState,
} from './soloArenaTypes';
import {
  createArenaPostShader,
  enhanceFighterMaterial,
  type StylizedFighterUniforms,
} from './soloArenaShaders';
import { StageEnvironmentController } from './soloArenaStage3D';
import {
  CombatRibbonTrail,
  FighterAuraVisual,
  GuardBucklerVisual,
  SoloArenaVfxManager,
  StunStarsVisual,
  type ProjectileVisualEntry,
} from './soloArenaVfx';

type FighterVisual = {
  slot: 'P1' | 'P2';
  root: THREE.Group;
  rigHolder: THREE.Group;
  shadowDisc: THREE.Mesh;
  guardBuckler: GuardBucklerVisual;
  ribbonTrail: CombatRibbonTrail;
  aura: FighterAuraVisual;
  stunStars: StunStarsVisual;
  hitLight: THREE.PointLight;
  rig: CharacterRig | null;
  animator: SoloArenaFighterAnimator | null;
  stylizedUniforms: StylizedFighterUniforms[];
  loadedCode: string;
  loadingCode: string;
  displayX: number;
  displayY: number;
  targetX: number;
  targetY: number;
  serverX: number;
  serverY: number;
  serverVx: number;
  serverVy: number;
  lastSyncMs: number;
  prevY: number;
  prevVx: number;
  lastDashStreakMs: number;
  lastAfterimageMs: number;
  lastFootstepMs: number;
  lastWallBounceMs: number;
  currentYaw: number;
};

type AmbientParticle = {
  mesh: THREE.Mesh;
  speedX: number;
  speedY: number;
  phase: number;
  baseX: number;
  baseY: number;
  baseZ: number;
};

export class SoloArenaSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private postPass: ShaderPass;
  private stageEnv: StageEnvironmentController;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private roomEnv: RoomEnvironment;
  private ro: ResizeObserver;
  private textureLoader = new THREE.TextureLoader();

  private backdropMesh: THREE.Mesh;
  private backdropMat: THREE.MeshBasicMaterial;
  private scrimMat: THREE.MeshBasicMaterial;
  private floorMesh: THREE.Mesh;
  private floorMat: THREE.MeshStandardMaterial;
  private rimLightLeft: THREE.PointLight;
  private rimLightRight: THREE.PointLight;
  private stageParticles: AmbientParticle[] = [];
  private loadedStageKey = '';

  private vfx: SoloArenaVfxManager;
  private fighters: Record<'P1' | 'P2', FighterVisual>;
  private projMeshes = new Map<number, {
    entry: ProjectileVisualEntry;
    serverX: number;
    serverY: number;
    vx: number;
    vy: number;
    lastSyncMs: number;
  }>();

  private latestState: SoloArenaState | null = null;
  private roster: SoloArenaFighterRosterEntry[] = [];
  private lastEventSeq = 0;
  private shakeIntensity = 0;
  private ultZoomUntil = 0;
  private ultCasterSlot: 'P1' | 'P2' | null = null;
  private impactFlashUntil = 0;
  private chromaticPulse = 0;
  private koSlowUntil = 0;
  private introStartMs = 0;
  private lastPhase = '';
  private hitstopUntil = 0;
  private rafId = 0;
  private disposed = false;
  private startedAt = performance.now();
  private lastFrameMs = performance.now();
  private strikeWorldPos = new THREE.Vector3();
  private strikeBasePos = new THREE.Vector3();

  private reducedMotionQuery: MediaQueryList | null = null;
  private reducedMotion = false;
  private onReducedMotionChange = (ev: MediaQueryListEvent) => {
    this.reducedMotion = ev.matches;
  };

  constructor(container: HTMLElement) {
    this.container = container;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = this.reducedMotionQuery.matches;
      this.reducedMotionQuery.addEventListener?.('change', this.onReducedMotionChange);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#121828');
    this.scene.fog = new THREE.Fog('#121828', 18, 42);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(this.roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.34;

    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 85);
    this.camera.position.set(0, 2.25, 11.8);
    this.camera.lookAt(0, 1.05, 0);

    // Selective HDR Bloom + WebGL2 MSAA (samples: 4) + Display-space Vignette/Chromatic pass
    const composerRT = new THREE.WebGLRenderTarget(
      Math.max(320, container.clientWidth),
      Math.max(240, container.clientHeight),
      { type: THREE.HalfFloatType, samples: 4 },
    );
    this.composer = new EffectComposer(this.renderer, composerRT);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(320, container.clientWidth), Math.max(240, container.clientHeight)),
      0.26, // crisp selective VFX glow only
      0.28, // tight halo radius
      1.18, // high threshold so standard lit character surfaces never bloom
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.postPass = new ShaderPass(createArenaPostShader());
    this.composer.addPass(this.postPass);

    // Three-point dramatic arena lighting
    const hemi = new THREE.HemisphereLight('#dce7ff', '#1e1b2e', 0.56);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff4e2', 1.32);
    keyLight.position.set(3.5, 9.0, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    this.scene.add(keyLight);

    const backRim = new THREE.DirectionalLight('#7dd3fc', 0.42);
    backRim.position.set(-2, 4.5, -5);
    this.scene.add(backRim);

    this.rimLightLeft = new THREE.PointLight('#60a5fa', 0.5, 14);
    this.rimLightLeft.position.set(-6.8, 2.2, 1.2);
    this.scene.add(this.rimLightLeft);

    this.rimLightRight = new THREE.PointLight('#fb7185', 0.5, 14);
    this.rimLightRight.position.set(6.8, 2.2, 1.2);
    this.scene.add(this.rimLightRight);

    // Stage cyclorama backdrop plane (widened for ultra-wide aspect-aware framing)
    const bgGeo = new THREE.PlaneGeometry(44, 24);
    this.backdropMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.backdropMesh = new THREE.Mesh(bgGeo, this.backdropMat);
    this.backdropMesh.position.set(0, 4.6, -7.2);
    this.scene.add(this.backdropMesh);

    // Subtle dark gradient scrim between backdrop and stage so fighters pop crisply
    const scrimGeo = new THREE.PlaneGeometry(44, 24);
    this.scrimMat = new THREE.MeshBasicMaterial({
      color: '#090d1a',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const scrim = new THREE.Mesh(scrimGeo, this.scrimMat);
    scrim.position.set(0, 4.6, -6.9);
    this.scene.add(scrim);

    // Ground platform deck
    const floorGeo = new THREE.BoxGeometry(15.6, 0.52, 4.8);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: '#5c3c24',
      roughness: 0.72,
      metalness: 0.14,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.position.set(0, -0.26, 0);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Front brass/slate edge trim along the stage floor
    const trimGeo = new THREE.BoxGeometry(15.7, 0.08, 0.14);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.35,
      metalness: 0.65,
    });
    const frontTrim = new THREE.Mesh(trimGeo, trimMat);
    frontTrim.position.set(0, 0.01, 2.4);
    this.scene.add(frontTrim);

    // Subtle floor center line marker
    const centerLineGeo = new THREE.PlaneGeometry(0.08, 3.8);
    const centerLineMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.28,
    });
    const centerLine = new THREE.Mesh(centerLineGeo, centerLineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = 0.004;
    this.scene.add(centerLine);

    // Stage-specific PBR floor textures, 3D parallax architecture & interactive wall barriers
    this.stageEnv = new StageEnvironmentController(this.scene, this.floorMat);

    this.vfx = new SoloArenaVfxManager(this.scene);

    this.fighters = {
      P1: this.createFighterVisual('P1', -3.2, '#60a5fa'),
      P2: this.createFighterVisual('P2', 3.2, '#fb7185'),
    };

    this.applyStage('autumn');

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();

    this.loop();
  }

  private createFighterVisual(slot: 'P1' | 'P2', startX: number, baseColor: string): FighterVisual {
    const root = new THREE.Group();
    root.position.set(startX, 0, 0);
    this.scene.add(root);

    const rigHolder = new THREE.Group();
    const initialYaw = slot === 'P1' ? Math.PI / 2 - 0.18 : -Math.PI / 2 + 0.18;
    rigHolder.rotation.y = initialYaw;
    // Animator owns baseline scale (1.06) + squash-and-stretch on rig.root
    rigHolder.scale.setScalar(1);
    root.add(rigHolder);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 28),
      new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.42 }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.01;
    root.add(shadowDisc);

    const guardBuckler = new GuardBucklerVisual(root);
    const ribbonTrail = new CombatRibbonTrail(this.scene);
    const aura = new FighterAuraVisual(root);
    const stunStars = new StunStarsVisual(root);

    const hitLight = new THREE.PointLight(baseColor, 0, 5.5);
    hitLight.position.set(0, 1.1, 0.8);
    root.add(hitLight);

    return {
      slot,
      root,
      rigHolder,
      shadowDisc,
      guardBuckler,
      ribbonTrail,
      aura,
      stunStars,
      hitLight,
      rig: null,
      animator: null,
      stylizedUniforms: [],
      loadedCode: '',
      loadingCode: '',
      displayX: startX,
      displayY: 0,
      targetX: startX,
      targetY: 0,
      serverX: startX,
      serverY: 0,
      serverVx: 0,
      serverVy: 0,
      lastSyncMs: performance.now(),
      prevY: 0,
      prevVx: 0,
      lastDashStreakMs: 0,
      lastAfterimageMs: 0,
      lastFootstepMs: 0,
      lastWallBounceMs: 0,
      currentYaw: initialYaw,
    };
  }

  private applyStage(stageKey: string) {
    if (this.loadedStageKey === stageKey) return;
    this.loadedStageKey = stageKey;
    const spec = getStageSpec(stageKey);

    this.floorMat.color.set(spec.floorColor);
    this.stageEnv.applyStage(stageKey);
    this.scene.fog = new THREE.Fog(spec.fogColor, 18, 42);
    this.scene.background = new THREE.Color(spec.fogColor);
    this.rimLightLeft.color.set('#60a5fa');
    this.rimLightRight.color.set(spec.accentColor);

    this.textureLoader.load(
      spec.backdropUrl,
      (tex) => {
        if (this.disposed || this.loadedStageKey !== stageKey) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        const oldMap = this.backdropMat.map;
        this.backdropMat.map = tex;
        this.backdropMat.needsUpdate = true;
        oldMap?.dispose();
      },
      undefined,
      () => {
        // Fallback keeps tinted background color
      },
    );

    // Rebuild ambient stage particles
    for (const p of this.stageParticles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.stageParticles = [];

    const isRain = stageKey === 'rainy';
    const isSpace = stageKey === 'space';
    const count = isRain ? 44 : 24;
    const pColor = stageKey === 'sakura' ? '#f9a8d4'
      : stageKey === 'autumn' ? '#fb923c'
        : stageKey === 'sunset' ? '#fde68a'
          : stageKey === 'space' ? '#c7d2fe'
            : '#bae6fd';

    for (let i = 0; i < count; i++) {
      const geo = isRain
        ? new THREE.BoxGeometry(0.02, 0.36, 0.02)
        : isSpace
          ? new THREE.SphereGeometry(0.04, 6, 6)
          : new THREE.PlaneGeometry(0.16, 0.1);
      const mat = new THREE.MeshBasicMaterial({
        color: pColor,
        transparent: true,
        opacity: isRain ? 0.36 : 0.72,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const baseX = (Math.random() - 0.5) * 18;
      const baseY = 0.6 + Math.random() * 6.5;
      const baseZ = -3.8 + Math.random() * 5.2;
      mesh.position.set(baseX, baseY, baseZ);
      this.scene.add(mesh);
      this.stageParticles.push({
        mesh,
        speedX: isRain ? -0.45 : isSpace ? 0.08 : -0.55 - Math.random() * 0.4,
        speedY: isRain ? -6.5 - Math.random() * 2.5 : isSpace ? 0.15 : -0.42 - Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        baseX,
        baseY,
        baseZ,
      });
    }
  }

  private async ensureFighterRig(visual: FighterVisual, fighterCode: string) {
    if (visual.loadedCode === fighterCode || visual.loadingCode === fighterCode) return;
    visual.loadingCode = fighterCode;
    try {
      // Strictly fixed preset character appearance — never custom avatars.
      const appearance = makePresetAppearance(fighterCode);
      const assets = await loadCharacter(appearance);
      if (this.disposed || visual.loadingCode !== fighterCode) return;
      const rig = buildCharacterRig(appearance, assets);
      if (visual.rig) {
        visual.animator?.dispose();
        visual.rigHolder.remove(visual.rig.root);
        disposeCharacterRig(visual.rig);
      }
      const spec = getFighterSpec(fighterCode, this.roster);
      const stylizedUniforms: StylizedFighterUniforms[] = [];
      rig.model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            stylizedUniforms.push(enhanceFighterMaterial(m, spec.accentHex));
          }
        }
      });

      visual.rig = rig;
      visual.animator = new SoloArenaFighterAnimator(rig, fighterCode);
      visual.stylizedUniforms = stylizedUniforms;
      visual.loadedCode = fighterCode;
      visual.rigHolder.add(rig.root);
    } catch {
      // Keep arena VFX visible if GLB load fails
    }
  }

  syncRoster(roster: SoloArenaFighterRosterEntry[]) {
    this.roster = roster;
  }

  syncState(state: SoloArenaState) {
    const now = performance.now();
    const enteredIntro = state.phase === 'ROUND_INTRO' && this.lastPhase !== 'ROUND_INTRO';
    if (enteredIntro) {
      this.introStartMs = now;
    }
    this.lastPhase = state.phase;
    this.latestState = state;
    this.applyStage(state.stage);

    for (const slot of ['P1', 'P2'] as const) {
      const f = state.fighters[slot];
      const vis = this.fighters[slot];
      if (enteredIntro || Math.abs(f.x - vis.displayX) > 2.4) {
        vis.displayX = f.x;
        vis.displayY = f.y;
      }
      vis.targetX = f.x;
      vis.targetY = f.y;
      vis.serverX = f.x;
      vis.serverY = f.y;
      vis.serverVx = f.vx;
      vis.serverVy = f.vy;
      vis.lastSyncMs = now;
      void this.ensureFighterRig(vis, f.fighterCode);
    }

    this.syncProjectiles(state.projectiles, now);

    // Trigger one-shot VFX for newly arrived combat events
    for (const ev of state.events) {
      if (ev.seq <= this.lastEventSeq) continue;
      this.lastEventSeq = ev.seq;
      this.handleCombatEvent(ev);
    }
  }

  private syncProjectiles(projectiles: SoloArenaProjectile[], nowMs: number) {
    const aliveIds = new Set<number>();
    for (const p of projectiles) {
      aliveIds.add(p.id);
      let pm = this.projMeshes.get(p.id);
      if (!pm) {
        const entry = this.vfx.createProjectileVisual(
          p.accentHex,
          p.secondaryHex,
          p.radius,
          p.empowered,
          p.vfx,
        );
        entry.group.position.set(p.x, p.y, 0.25);
        pm = { entry, serverX: p.x, serverY: p.y, vx: p.vx, vy: p.vy ?? 0, lastSyncMs: nowMs };
        this.projMeshes.set(p.id, pm);
      } else {
        pm.serverX = p.x;
        pm.serverY = p.y;
        pm.vx = p.vx;
        pm.vy = p.vy ?? 0;
        pm.lastSyncMs = nowMs;
      }
      const dirSign = p.vx >= 0 ? 1 : -1;
      pm.entry.group.rotation.y = dirSign >= 0 ? 0 : Math.PI;
    }

    for (const [id, pm] of this.projMeshes) {
      if (!aliveIds.has(id)) {
        pm.entry.dispose();
        this.projMeshes.delete(id);
      }
    }
  }

  private handleCombatEvent(ev: SoloArenaCombatEvent) {
    const now = performance.now();
    if (ev.kind === 'HIT' || ev.kind === 'HEAVY_HIT' || ev.kind === 'CRIT_HIT') {
      const targetSlot = ev.target;
      const tier = ev.kind === 'CRIT_HIT' ? 'crit' : ev.kind === 'HEAVY_HIT' ? 'heavy' : 'light';
      if (targetSlot) {
        const targetVis = this.fighters[targetSlot];
        const targetY = this.latestState?.fighters[targetSlot].y ?? 0;
        const reactTier = tier === 'crit' ? 'crit' : targetY > 0.2 ? 'launch' : tier;
        targetVis.animator?.triggerHitReact(reactTier);
        targetVis.animator?.triggerHitFlash(ev.kind === 'CRIT_HIT' ? '#fef08a' : '#ffffff', ev.kind === 'CRIT_HIT' ? 155 : 110);
        targetVis.hitLight.color.set(ev.colorHex || '#f87171');
        targetVis.hitLight.intensity = tier === 'crit' ? 5.6 : tier === 'heavy' ? 3.8 : 2.3;
      }
      if (!this.reducedMotion) {
        const freezeMs = tier === 'crit' ? 82 : tier === 'heavy' ? 50 : 24;
        this.hitstopUntil = Math.max(this.hitstopUntil, now + freezeMs);
        if (tier === 'crit') {
          this.impactFlashUntil = now + 52;
          this.chromaticPulse = Math.max(this.chromaticPulse, 0.011);
        } else if (tier === 'heavy') {
          this.chromaticPulse = Math.max(this.chromaticPulse, 0.0045);
        }
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, tier === 'crit' ? 0.34 : tier === 'heavy' ? 0.18 : 0.08);
      this.vfx.spawnHitImpact(ev.x, ev.y, ev.colorHex || '#fbbf24', tier);
    } else if (ev.kind === 'BLOCK') {
      const targetSlot = ev.target;
      if (targetSlot) {
        this.fighters[targetSlot].guardBuckler.flash(now);
        this.fighters[targetSlot].animator?.triggerBlockRecoil(150);
      }
      this.vfx.spawnShockRing(ev.x, ev.y, '#7dd3fc', 1.15);
      this.vfx.spawnHitImpact(ev.x, ev.y, '#bae6fd', 'light');
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.06);
    } else if (ev.kind === 'JUMP') {
      this.vfx.spawnDustPuff(ev.x, 0.06, 4, 0.6);
    } else if (ev.kind === 'DASH') {
      const facing = ev.actor && this.latestState ? this.latestState.fighters[ev.actor].facing : 1;
      this.vfx.spawnDustPuff(ev.x, 0.06, 5, 0.72);
      this.vfx.spawnDashStreak(ev.x, 0, facing, ev.colorHex || '#60a5fa');
    } else if (ev.kind === 'SKILL_CAST') {
      if (ev.actor) {
        const actorVis = this.fighters[ev.actor];
        const facing = this.latestState ? this.latestState.fighters[ev.actor].facing : 1;
        if (actorVis.animator) {
          this.vfx.spawnSignatureCastCue(
            actorVis.animator.vfxSignature,
            ev.x,
            ev.y,
            facing,
            ev.colorHex || '#60a5fa',
          );
        }
      }
    } else if (ev.kind === 'ULTIMATE_CAST') {
      this.ultZoomUntil = now + 860;
      this.ultCasterSlot = ev.actor;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      if (!this.reducedMotion) {
        this.chromaticPulse = Math.max(this.chromaticPulse, 0.0085);
      }
      this.vfx.spawnShockRing(ev.x, ev.y, ev.colorHex || '#facc15', ev.value === 2 ? 2.6 : 1.9);
      this.vfx.spawnShockRing(ev.x, 0.08, ev.colorHex || '#facc15', ev.value === 2 ? 3.2 : 2.3, true);
      if (ev.actor) {
        const actorVis = this.fighters[ev.actor];
        const facing = this.latestState ? this.latestState.fighters[ev.actor].facing : 1;
        if (actorVis.animator) {
          this.vfx.spawnSignatureCastCue(
            actorVis.animator.vfxSignature,
            ev.x,
            ev.y,
            facing,
            ev.colorHex || '#facc15',
          );
        }
      }
    } else if (ev.kind === 'AOE_FX') {
      const actorVfx = ev.actor && this.latestState
        ? getFighterSpec(this.latestState.fighters[ev.actor].fighterCode, this.roster).vfx
        : 'ENERGY';
      this.vfx.spawnAoeBurst(ev.x, ev.colorHex || '#f59e0b', ev.value === 2 ? 3.6 : 2.8, actorVfx);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
    } else if (ev.kind === 'BEAM_FX') {
      const actorFacing = ev.actor && this.latestState ? this.latestState.fighters[ev.actor].facing : 1;
      const actorVfx = ev.actor && this.latestState
        ? getFighterSpec(this.latestState.fighters[ev.actor].fighterCode, this.roster).vfx
        : 'ENERGY';
      this.vfx.spawnBeam(ev.x, ev.y, actorFacing, ev.colorHex || '#38bdf8', ev.value === 2 ? 1.25 : 0.88, actorVfx);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.3);
    } else if (ev.kind === 'METEOR_FX') {
      const actorVfx = ev.actor && this.latestState
        ? getFighterSpec(this.latestState.fighters[ev.actor].fighterCode, this.roster).vfx
        : 'ENERGY';
      if (actorVfx === 'LIGHTNING') {
        this.vfx.spawnLightningBolt(ev.x, ev.colorHex || '#facc15', ev.value === 2 ? 1.45 : 1.15);
        this.vfx.spawnGroundCrack(ev.x, ev.colorHex || '#facc15', '#ffffff', ev.value === 2 ? 2.8 : 2.2);
      } else {
        this.vfx.spawnMeteor(ev.x, ev.colorHex || '#facc15', ev.value === 2 ? 1.45 : 1.1, actorVfx);
      }
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.34);
    } else if (ev.kind === 'HEAL') {
      this.vfx.spawnHealEffect(ev.x);
    } else if (ev.kind === 'ROUND_KO') {
      this.shakeIntensity = 0.46;
      this.ultZoomUntil = now + 1150;
      if (!this.reducedMotion) {
        this.hitstopUntil = Math.max(this.hitstopUntil, now + 135);
        this.impactFlashUntil = now + 80;
        this.koSlowUntil = now + 720;
        this.chromaticPulse = Math.max(this.chromaticPulse, 0.014);
      }
      this.vfx.spawnShockRing(ev.x, ev.y, '#fef08a', 2.8);
      this.vfx.spawnGroundCrack(ev.x, '#facc15', '#ffffff', 2.6);
      this.vfx.spawnDustPuff(ev.x, 0.1, 6, 1.1);
    }
  }

  private resize() {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = THREE.MathUtils.clamp((now - this.lastFrameMs) * 0.001, 0.001, 0.05);
    this.lastFrameMs = now;
    const t = (now - this.startedAt) * 0.001;
    const hitstopFrozen = now < this.hitstopUntil;
    const inKoSlowMo = !this.reducedMotion && now < this.koSlowUntil;
    const simDt = inKoSlowMo ? dt * 0.24 : dt;

    this.stageEnv.update(simDt, t);

    // Update ambient stage particles
    for (const p of this.stageParticles) {
      p.mesh.position.x += p.speedX * simDt;
      p.mesh.position.y += p.speedY * simDt;
      if (this.loadedStageKey !== 'rainy') {
        p.mesh.position.x += Math.sin(t * 1.4 + p.phase) * 0.48 * simDt;
        p.mesh.rotation.z = t * 1.2 + p.phase;
        p.mesh.rotation.y = t * 0.9 + p.phase;
      }
      if (p.mesh.position.y < 0.05 || p.mesh.position.x < -10) {
        p.mesh.position.set(p.baseX + 3, 6.8 + Math.random() * 1.5, p.baseZ);
      }
    }

    const state = this.latestState;
    let rawMidX = 0;
    let separation = 5.5;
    let maxY = 0;

    if (state) {
      const roundOver = state.phase === 'ROUND_KO' || state.phase === 'FINISHED';
      const isIntro = state.phase === 'ROUND_INTRO';

      for (const slot of ['P1', 'P2'] as const) {
        const f = state.fighters[slot];
        const vis = this.fighters[slot];
        const spec = getFighterSpec(f.fighterCode, this.roster);

        if (!hitstopFrozen) {
          const subTicks = state.phase === 'FIGHTING'
            ? THREE.MathUtils.clamp((now - vis.lastSyncMs) / 50, 0, 1.15)
            : 0;
          const predX = THREE.MathUtils.clamp(vis.serverX + vis.serverVx * subTicks, -6.2, 6.2);
          const predY = (vis.serverY > 0.01 || vis.serverVy > 0.01)
            ? Math.max(0, vis.serverY + vis.serverVy * subTicks - 0.032 * subTicks * subTicks * 0.5)
            : 0;
          const tx = 1 - Math.exp(-32 * simDt);
          const ty = 1 - Math.exp(-36 * simDt);
          vis.displayX += (predX - vis.displayX) * tx;
          vis.displayY += (predY - vis.displayY) * ty;
        }
        vis.root.position.set(vis.displayX, vis.displayY, 0);

        // Skid-brake dust on sharp sprint direction reversal
        if (!this.reducedMotion && f.y <= 0.05 && vis.prevVx * f.vx < -0.015) {
          this.vfx.spawnSkidDust(vis.displayX, f.vx >= 0 ? 1 : -1);
        }
        vis.prevVx = f.vx;

        // Interactive wall-bounce barrier flash when stunned fighter slams arena edge
        if (
          !this.reducedMotion &&
          f.action === 'STUN' &&
          Math.abs(f.x) >= 5.95 &&
          now - vis.lastWallBounceMs > 320
        ) {
          vis.lastWallBounceMs = now;
          const side: -1 | 1 = f.x > 0 ? 1 : -1;
          this.stageEnv.flashWall(side, spec.accentHex);
          this.vfx.spawnWallBounce(side, vis.displayY + 0.9, spec.accentHex);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
        }

        // Orbiting 3D dizzy stun stars halo on heavy stuns
        vis.stunStars.update(
          f.action === 'STUN' && f.stunTicks >= 5,
          vis.rig?.boundsHeight ?? 1.55,
          t,
          this.reducedMotion,
        );

        const targetYaw = f.facing >= 0 ? Math.PI / 2 - 0.16 : -Math.PI / 2 + 0.16;
        vis.currentYaw += (targetYaw - vis.currentYaw) * Math.min(1, 18 * dt);
        vis.rigHolder.rotation.y = vis.currentYaw;
        vis.rigHolder.rotation.x = 0;
        vis.rigHolder.rotation.z = 0;

        // Ground shadow scales inversely with jump height
        const shadowScale = THREE.MathUtils.clamp(1 - vis.displayY * 0.18, 0.45, 1.05);
        vis.shadowDisc.position.y = -vis.displayY + 0.012;
        vis.shadowDisc.scale.setScalar(shadowScale);

        // Takeoff / landing dust puffs
        if (vis.prevY <= 0.05 && f.y > 0.12) {
          this.vfx.spawnDustPuff(vis.displayX, 0.06, 4, 0.55);
        } else if (vis.prevY > 0.12 && f.y <= 0.05) {
          this.vfx.spawnDustPuff(vis.displayX, 0.06, 5, 0.72);
        }
        vis.prevY = f.y;

        // Dash speed wisps + Shunpo afterimages
        const isDashingOrRush =
          f.action === 'DASH' ||
          (f.action === 'SKILL_1' && spec.skill1.delivery === 'DASH_STRIKE') ||
          (f.action === 'SKILL_2' && spec.skill2.delivery === 'DASH_STRIKE');
        if (!this.reducedMotion && isDashingOrRush && now - vis.lastDashStreakMs > 72) {
          vis.lastDashStreakMs = now;
          this.vfx.spawnDashStreak(vis.displayX, vis.displayY, f.facing, spec.accentHex);
        }
        if (
          !this.reducedMotion &&
          (isDashingOrRush || vis.animator?.wantsAfterimage()) &&
          now - vis.lastAfterimageMs > 68
        ) {
          vis.lastAfterimageMs = now;
          this.vfx.spawnAfterimage(vis.rigHolder, spec.accentHex, f.facing, vis.displayX, vis.displayY);
        }

        // Anime ki aura reflecting charge state & energy stock
        vis.aura.update(
          f.energy,
          f.charging,
          f.action === 'ULTIMATE',
          spec.accentHex,
          spec.secondaryHex,
          t + (slot === 'P1' ? 0 : 1.1),
          this.reducedMotion,
        );

        // Dynamic stylized Fresnel rim intensity boost on charge/super/ult
        const targetRim = f.action === 'ULTIMATE'
          ? 0.42
          : f.charging || f.energy >= 200
            ? 0.3
            : f.energy >= 100
              ? 0.22
              : 0.15;
        for (const u of vis.stylizedUniforms) {
          u.uRimStrength.value += (targetRim - u.uRimStrength.value) * Math.min(1, 10 * dt);
        }

        // Heavyweight footstep dust cadence (Snorlax, Gian, Santa, Mushroom Druid)
        if (
          !this.reducedMotion &&
          vis.animator?.heavyFootsteps &&
          f.action === 'IDLE' &&
          f.y <= 0.05 &&
          Math.abs(f.vx) > 0.05 &&
          now - vis.lastFootstepMs > 280
        ) {
          vis.lastFootstepMs = now;
          this.vfx.spawnDustPuff(vis.displayX, 0.06, 3, 0.55);
        }

        // Sleek curved guard buckler (replaces giant blue beachball)
        const isGuarding = f.blocking && f.action === 'IDLE' && f.y <= 0.05;
        vis.guardBuckler.update(isGuarding, f.facing, now, t);

        // Decay hit light
        vis.hitLight.intensity *= Math.pow(0.04, dt);

        // Update procedural skeletal combat animation
        if (vis.animator) {
          const isWinner = roundOver && state.lastRoundWinner === slot;
          const isLoser = roundOver && state.lastRoundWinner !== null && state.lastRoundWinner !== slot;
          vis.animator.update({
            fighter: f,
            spec,
            dt: simDt,
            nowMs: now,
            elapsedSec: t + (slot === 'P1' ? 0 : 0.7),
            isWinner,
            isLoser,
            isIntro,
            reducedMotion: this.reducedMotion,
            hitstopFrozen,
          });

          // Trigger one-shot 3D Crescent Slash smear arcs on strike apex (+ optional paired extra arc)
          const slashCue = vis.animator.consumeSlashCue();
          if (slashCue && !this.reducedMotion) {
            this.vfx.spawnCrescentSlash(
              vis.displayX,
              vis.displayY + (slashCue.yOffset ?? 1.0),
              f.facing,
              slashCue.style,
              slashCue.color ?? spec.accentHex,
              slashCue.secondary ?? spec.secondaryHex,
              slashCue.radius ?? 1.48,
            );
          }
          const extraSlashCue = vis.animator.consumeExtraSlashCue();
          if (extraSlashCue && !this.reducedMotion) {
            this.vfx.spawnCrescentSlash(
              vis.displayX,
              vis.displayY + (extraSlashCue.yOffset ?? 1.0),
              f.facing,
              extraSlashCue.style,
              extraSlashCue.color ?? spec.secondaryHex,
              extraSlashCue.secondary ?? '#ffffff',
              extraSlashCue.radius ?? 1.38,
            );
          }

          // Use true paired dual-edge blade/limb ribbon trail when available
          const dual = vis.animator.getDualTrailWorldPos(this.strikeWorldPos, this.strikeBasePos);
          if (dual.hasBase) {
            vis.ribbonTrail.updateDual(
              dual.worldPos,
              dual.baseWorldPos,
              dual.active && !this.reducedMotion,
              dual.accentHex,
              dual.secondaryHex,
              t,
            );
          } else {
            vis.ribbonTrail.update(
              dual.worldPos,
              dual.active && !this.reducedMotion,
              dual.accentHex,
              dual.width,
              t,
            );
          }
        } else {
          vis.ribbonTrail.update(this.strikeWorldPos, false, spec.accentHex, 0.28, t);
        }
      }

      const p1X = this.fighters.P1.displayX;
      const p2X = this.fighters.P2.displayX;
      const p1Y = this.fighters.P1.displayY;
      const p2Y = this.fighters.P2.displayY;
      rawMidX = (p1X + p2X) * 0.5;
      separation = Math.abs(p1X - p2X);
      maxY = Math.max(p1Y, p2Y, 0);
    }

    // Smooth 60-144fps sub-tick extrapolation & spin for live projectiles
    for (const [, pm] of this.projMeshes) {
      const subTicks = hitstopFrozen
        ? 0
        : THREE.MathUtils.clamp((now - pm.lastSyncMs) / 50, 0, 1.2);
      pm.entry.group.position.set(
        pm.serverX + pm.vx * subTicks,
        pm.serverY + pm.vy * subTicks,
        0.25,
      );
      pm.entry.halo.rotation.z += 7.2 * simDt;
      pm.entry.halo.rotation.x += 3.4 * simDt;
    }

    // Update layered VFX particles, beams, meteors, dust puffs
    this.vfx.update(hitstopFrozen ? simDt * 0.2 : simDt, now);

    // Ultimate dramatic staging + Round Intro camera sweep + Slow-Mo KO Dutch tilt
    const isUltDrama = now < this.ultZoomUntil;
    const isImpactFlash = !this.reducedMotion && now < this.impactFlashUntil;
    const targetScrim = isUltDrama ? 0.72 : 0.3;
    this.scrimMat.opacity += (targetScrim - this.scrimMat.opacity) * Math.min(1, 9 * dt);
    const targetBloom = isImpactFlash ? 0.54 : isUltDrama ? 0.4 : 0.26;
    this.bloomPass.strength += (targetBloom - this.bloomPass.strength) * Math.min(1, 12 * dt);

    // Update display-space cinematic vignette & chromatic aberration
    this.chromaticPulse *= Math.pow(0.015, dt);
    const targetVig = inKoSlowMo ? 0.54 : isUltDrama ? 0.46 : 0.24;
    this.postPass.uniforms.uVignette.value += (targetVig - this.postPass.uniforms.uVignette.value) * Math.min(1, 8 * dt);
    this.postPass.uniforms.uChromatic.value = this.reducedMotion ? 0 : this.chromaticPulse;
    this.postPass.uniforms.uFlash.value = isImpactFlash ? 1.0 : 0.0;

    // Aspect-aware framing so both fighters stay completely inside the viewport on any ratio
    const aspect = Math.max(0.85, this.camera.aspect || 16 / 9);
    const tanHalfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) * 0.5) * aspect;
    const neededHalfW = Math.max(4.6, separation * 0.5 + 2.55);
    const framingZ = THREE.MathUtils.clamp(neededHalfW / Math.max(0.32, tanHalfH) + maxY * 0.42, 9.8, 17.8);
    const visibleHalfW = framingZ * tanHalfH;
    const maxCamX = Math.max(0, 7.6 - visibleHalfW * 0.86);
    const framedMidX = THREE.MathUtils.clamp(rawMidX, -maxCamX, maxCamX);

    let targetCamX = isUltDrama && this.ultCasterSlot
      ? THREE.MathUtils.clamp(this.fighters[this.ultCasterSlot].displayX * 0.45, -maxCamX, maxCamX)
      : framedMidX;
    let targetCamY = isUltDrama ? 1.8 : 2.15 + maxY * 0.34;
    let targetZ = isUltDrama
      ? Math.max(9.2, framingZ * 0.82)
      : framingZ;
    let targetRoll = 0;

    // Cinematic Round Intro smooth dolly pan (P1 -> whip-pan P2 -> wide 2.5D combat framing)
    if (!this.reducedMotion && state?.phase === 'ROUND_INTRO' && this.introStartMs > 0) {
      const ip = THREE.MathUtils.clamp((now - this.introStartMs) / 1600, 0, 1);
      const p1X = this.fighters.P1.displayX * 0.72;
      const p2X = this.fighters.P2.displayX * 0.72;
      const panToP2 = THREE.MathUtils.smoothstep(ip, 0.34, 0.56);
      const pullOut = THREE.MathUtils.smoothstep(ip, 0.7, 0.98);
      const closeX = THREE.MathUtils.lerp(p1X, p2X, panToP2);
      const closeArcZ = 7.4 + Math.sin(panToP2 * Math.PI) * 1.15;
      targetCamX = THREE.MathUtils.lerp(closeX, framedMidX, pullOut);
      targetCamY = THREE.MathUtils.lerp(1.65, 2.15, pullOut);
      targetZ = THREE.MathUtils.lerp(closeArcZ, Math.max(11.4, framingZ), pullOut);
    }

    if (inKoSlowMo) {
      targetCamX = framedMidX;
      targetCamY = 1.75;
      targetZ = Math.max(8.6, framingZ * 0.76);
      targetRoll = 0.055;
    }

    this.shakeIntensity *= Math.pow(0.02, dt);
    const shakeAmp = this.reducedMotion ? 0 : this.shakeIntensity;
    const sx = (Math.random() - 0.5) * shakeAmp;
    const sy = (Math.random() - 0.5) * shakeAmp;

    this.camera.position.x += (targetCamX - this.camera.position.x) * Math.min(1, 6.5 * dt) + sx;
    this.camera.position.y += (targetCamY - this.camera.position.y) * Math.min(1, 6.5 * dt) + sy;
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, 6.5 * dt);
    this.camera.lookAt(this.camera.position.x * 0.94, 1.05 + maxY * 0.18, 0);
    this.camera.rotation.z += (targetRoll - this.camera.rotation.z) * Math.min(1, 8 * dt);

    if (this.reducedMotion) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.ro.disconnect();
    this.reducedMotionQuery?.removeEventListener?.('change', this.onReducedMotionChange);

    for (const slot of ['P1', 'P2'] as const) {
      const vis = this.fighters[slot];
      vis.animator?.dispose();
      vis.guardBuckler.dispose();
      vis.ribbonTrail.dispose();
      vis.aura.dispose();
      vis.stunStars.dispose();
      if (vis.rig) disposeCharacterRig(vis.rig);
    }
    this.stageEnv.dispose();
    for (const [, pm] of this.projMeshes) {
      pm.entry.dispose();
    }
    this.projMeshes.clear();
    this.vfx.dispose();
    for (const p of this.stageParticles) {
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.backdropMat.map?.dispose();
    this.envRT.dispose();
    this.roomEnv.dispose();
    this.pmrem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
