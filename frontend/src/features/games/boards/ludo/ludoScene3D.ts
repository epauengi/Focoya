import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import {
  applyBoardCharacterPose,
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
  type CharacterRig,
} from '../../../character/characterBuilder3D';
import {
  decodeCharacterAvatarKey,
  encodeCharacterAvatarKey,
  makePresetAppearance,
  sameAppearance,
  type CharacterAppearance,
} from '../../../character/characterModel';
import type { GameSeatInfo, PlayerSlot } from '../../engine/gameTypes';
import {
  gridToWorld,
  LUDO_CAPTAIN_SPOTS,
  LUDO_CELL_SIZE,
  LUDO_COLORS,
  LUDO_HOME_GRID,
  LUDO_LIGHT_COLORS,
  LUDO_SAFE_CELLS,
  LUDO_SLOTS,
  LUDO_TRACK_GRID,
  LUDO_YARD_PADS,
  pawnGridCoord,
  type LudoPublicState,
  type LudoSlot,
} from './ludoTypes';

type CaptainRuntime = {
  slot: LudoSlot;
  holder: THREE.Group;
  rigHolder: THREE.Group;
  haloMat: THREE.MeshBasicMaterial;
  halo: THREE.Mesh;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  cheerUntil: number;
};

type PawnMeshRuntime = {
  slot: LudoSlot;
  pawnIndex: number;
  group: THREE.Group;
  pickMesh: THREE.Mesh;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  timeline: gsap.core.Timeline | null;
  progress: number;
};

const CAPTAIN_FALLBACKS: Record<LudoSlot, CharacterAppearance> = {
  P1: makePresetAppearance('skin_doraemon'),
  P2: makePresetAppearance('skin_chiikawa'),
  P3: makePresetAppearance('skin_shizuka'),
  P4: makePresetAppearance('skin_santa'),
};

function buildDieFaceTexture(pips: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fdf8ef';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#d4af63';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const c = size / 2;
  const o = 62;
  const dot = (x: number, y: number, r = 24) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = pips === 1 || pips === 6 ? '#dc2626' : '#1e293b';
  if (pips === 1) dot(c, c, 32);
  else if (pips === 2) { dot(c - o, c - o); dot(c + o, c + o); }
  else if (pips === 3) { dot(c - o, c - o); dot(c, c); dot(c + o, c + o); }
  else if (pips === 4) { dot(c - o, c - o); dot(c + o, c - o); dot(c - o, c + o); dot(c + o, c + o); }
  else if (pips === 5) { dot(c - o, c - o); dot(c + o, c - o); dot(c, c); dot(c - o, c + o); dot(c + o, c + o); }
  else {
    dot(c - o, c - o); dot(c + o, c - o);
    dot(c - o, c); dot(c + o, c);
    dot(c - o, c + o); dot(c + o, c + o);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const DIE_ROTATIONS: Record<number, [number, number, number]> = {
  // BoxGeometry material order: +X(3), -X(4), +Y(1), -Y(6), +Z(2), -Z(5)
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  5: [Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
};

function createHorsePawnGeometry(colorHex: string): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.22,
    metalness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    roughness: 0.28,
    metalness: 0.65,
  });

  // Stepped chess-style pedestal base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 24), bodyMat);
  base.position.y = 0.07;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 10, 22), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.16;
  group.add(collar);

  // Tapered horse torso / neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.38, 18), bodyMat);
  neck.position.set(0, 0.34, -0.02);
  neck.rotation.x = 0.22;
  neck.castShadow = true;
  group.add(neck);

  // Head + snout
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.16, 0.28), bodyMat);
  head.position.set(0, 0.56, 0.07);
  head.rotation.x = 0.28;
  head.castShadow = true;
  group.add(head);

  // Mane crest
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.1), trimMat);
  mane.position.set(0, 0.5, -0.08);
  mane.rotation.x = 0.32;
  group.add(mane);

  // Tiny ears
  const earGeo = new THREE.ConeGeometry(0.04, 0.11, 8);
  const earL = new THREE.Mesh(earGeo, bodyMat);
  earL.position.set(-0.055, 0.68, -0.02);
  const earR = new THREE.Mesh(earGeo, bodyMat);
  earR.position.set(0.055, 0.68, -0.02);
  group.add(earL, earR);

  return group;
}

export class LudoSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private pmrem: THREE.PMREMGenerator;
  private roomEnv: RoomEnvironment;
  private envRT: THREE.WebGLRenderTarget;
  private reducedMotion: boolean;

  private captains: Record<LudoSlot, CaptainRuntime>;
  private pawns: PawnMeshRuntime[] = [];
  private pickMeshes: THREE.Object3D[] = [];
  private dieMesh: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointerDown = { x: 0, y: 0 };

  private activeTurn: LudoSlot | null = 'P1';
  private movableKey = '';
  private movableSet = new Set<number>();
  private lastRollSeq = -1;
  private lastMoveSeq = -1;
  private disposed = false;
  private rafId = 0;
  private startTime = performance.now();
  private onPawnClick: (pawnIndex: number) => void;
  private cameraMode: 'overview' | 'top' = 'overview';

  constructor(container: HTMLElement, onPawnClick: (pawnIndex: number) => void) {
    this.container = container;
    this.onPawnClick = onPawnClick;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f1628');
    this.scene.fog = new THREE.Fog('#0f1628', 26, 48);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(this.roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.7;

    this.camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.1, 80);
    this.camera.position.set(0, 15.6, 15.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.target.set(0, 0.1, 0);

    // Warm studio lighting
    this.scene.add(new THREE.HemisphereLight('#f0f4ff', '#1e2438', 0.92));
    const key = new THREE.DirectionalLight('#fff6e5', 2.1);
    key.position.set(8, 16, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -9;
    key.shadow.camera.right = 9;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#93c5fd', 0.7);
    rim.position.set(-10, 9, -8);
    this.scene.add(rim);

    this.buildBoard();

    // Central glossy die resting on the gold center dais
    const dieFaces = [3, 4, 1, 6, 2, 5].map((n) => new THREE.MeshStandardMaterial({
      map: buildDieFaceTexture(n),
      roughness: 0.25,
      metalness: 0.08,
    }));
    this.dieMesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), dieFaces);
    this.dieMesh.position.set(0, 0.78, 0);
    this.dieMesh.castShadow = true;
    this.scene.add(this.dieMesh);

    // Team Captains (real 3D /character rigs on glowing pedestals beside each corner yard)
    this.captains = {} as Record<LudoSlot, CaptainRuntime>;
    for (const slot of LUDO_SLOTS) {
      const [r, c] = LUDO_CAPTAIN_SPOTS[slot];
      const pos = gridToWorld(r, c);
      const holder = new THREE.Group();
      holder.position.set(pos.x, 0, pos.z);
      this.scene.add(holder);

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 1.04, 0.22, 32),
        new THREE.MeshStandardMaterial({ color: '#1e263d', roughness: 0.4, metalness: 0.35 }),
      );
      ped.position.y = 0.04;
      ped.receiveShadow = true;
      ped.castShadow = true;
      holder.add(ped);

      const haloMat = new THREE.MeshBasicMaterial({
        color: LUDO_COLORS[slot],
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.12, 36), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.16;
      holder.add(halo);

      const rigHolder = new THREE.Group();
      rigHolder.position.y = 0.16;
      rigHolder.scale.setScalar(1.08);
      rigHolder.lookAt(0, 0.16, 0);
      holder.add(rigHolder);

      this.captains[slot] = {
        slot,
        holder,
        rigHolder,
        halo,
        haloMat,
        rig: null,
        appearance: null,
        loadingKey: '',
        cheerUntil: 0,
      };
    }

    // 16 Glossy 3D Horse Pawns (4 per slot)
    for (const slot of LUDO_SLOTS) {
      for (let i = 0; i < 4; i++) {
        const group = createHorsePawnGeometry(LUDO_COLORS[slot]);
        const [r, c] = LUDO_YARD_PADS[slot][i];
        const w = gridToWorld(r, c);
        group.position.set(w.x, 0.18, w.z);
        this.scene.add(group);

        const ringMat = new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.41, 28), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        group.add(ring);

        const pickMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        pickMesh.position.y = 0.42;
        pickMesh.userData = { slot, pawnIndex: i };
        group.add(pickMesh);
        this.pickMeshes.push(pickMesh);

        this.pawns.push({
          slot,
          pawnIndex: i,
          group,
          pickMesh,
          ring,
          ringMat,
          timeline: null,
          progress: -1,
        });
      }
    }

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.animate();
  }

  private buildBoard() {
    const boardSpan = LUDO_CELL_SIZE * 15 + 0.9;
    // Lacquer walnut frame
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(boardSpan, 0.42, boardSpan),
      new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.42, metalness: 0.15 }),
    );
    frame.position.y = -0.14;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.scene.add(frame);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(LUDO_CELL_SIZE * 15, 0.12, LUDO_CELL_SIZE * 15),
      new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.6, metalness: 0.05 }),
    );
    inner.position.y = 0.08;
    inner.receiveShadow = true;
    this.scene.add(inner);

    // 4 Corner Yards
    const yardCenters: Record<LudoSlot, [number, number]> = {
      P1: [11.5, 2.5],
      P2: [2.5, 2.5],
      P3: [2.5, 11.5],
      P4: [11.5, 11.5],
    };
    for (const slot of LUDO_SLOTS) {
      const [r, c] = yardCenters[slot];
      const w = gridToWorld(r, c);
      const yard = new THREE.Mesh(
        new THREE.BoxGeometry(LUDO_CELL_SIZE * 5.6, 0.08, LUDO_CELL_SIZE * 5.6),
        new THREE.MeshStandardMaterial({ color: LUDO_COLORS[slot], roughness: 0.35, metalness: 0.12 }),
      );
      yard.position.set(w.x, 0.14, w.z);
      yard.receiveShadow = true;
      this.scene.add(yard);

      const innerPad = new THREE.Mesh(
        new THREE.BoxGeometry(LUDO_CELL_SIZE * 4.4, 0.05, LUDO_CELL_SIZE * 4.4),
        new THREE.MeshStandardMaterial({ color: '#fdfaf3', roughness: 0.45, metalness: 0.04 }),
      );
      innerPad.position.set(w.x, 0.17, w.z);
      innerPad.receiveShadow = true;
      this.scene.add(innerPad);

      // 4 recessed pawn rings
      for (const [pr, pc] of LUDO_YARD_PADS[slot]) {
        const pw = gridToWorld(pr, pc);
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.34, 0.05, 24),
          new THREE.MeshStandardMaterial({ color: LUDO_LIGHT_COLORS[slot], roughness: 0.4 }),
        );
        pad.position.set(pw.x, 0.19, pw.z);
        pad.receiveShadow = true;
        this.scene.add(pad);
      }
    }

    // 52 Shared Track Cells
    const cellGeo = new THREE.BoxGeometry(LUDO_CELL_SIZE * 0.9, 0.06, LUDO_CELL_SIZE * 0.9);
    LUDO_TRACK_GRID.forEach(([r, c], idx) => {
      const w = gridToWorld(r, c);
      const startColor = idx === 0 ? LUDO_COLORS.P1
        : idx === 13 ? LUDO_COLORS.P2
          : idx === 26 ? LUDO_COLORS.P3
            : idx === 39 ? LUDO_COLORS.P4
              : LUDO_SAFE_CELLS.has(idx) ? '#fde68a'
                : '#faf6ee';
      const tile = new THREE.Mesh(
        cellGeo,
        new THREE.MeshStandardMaterial({ color: startColor, roughness: 0.42, metalness: 0.06 }),
      );
      tile.position.set(w.x, 0.15, w.z);
      tile.receiveShadow = true;
      this.scene.add(tile);

      if (LUDO_SAFE_CELLS.has(idx)) {
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.25, metalness: 0.65 }),
        );
        star.position.set(w.x, 0.18, w.z);
        star.scale.set(1, 0.28, 1);
        this.scene.add(star);
      }
    });

    // 4 Home Columns
    for (const slot of LUDO_SLOTS) {
      LUDO_HOME_GRID[slot].forEach(([r, c]) => {
        const w = gridToWorld(r, c);
        const tile = new THREE.Mesh(
          cellGeo,
          new THREE.MeshStandardMaterial({ color: LUDO_COLORS[slot], roughness: 0.32, metalness: 0.15 }),
        );
        tile.position.set(w.x, 0.16, w.z);
        tile.receiveShadow = true;
        this.scene.add(tile);
      });
    }

    // Center golden finish dais
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.24, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.28, metalness: 0.68 }),
    );
    dais.position.set(0, 0.2, 0);
    dais.receiveShadow = true;
    dais.castShadow = true;
    this.scene.add(dais);
  }

  public setCameraMode(mode: 'overview' | 'top') {
    this.cameraMode = mode;
    if (this.reducedMotion) {
      if (mode === 'top') this.camera.position.set(0, 21.5, 0.1);
      else this.camera.position.set(0, 15.6, 15.8);
      this.controls.target.set(0, 0.1, 0);
      return;
    }
    const targetPos = mode === 'top' ? { x: 0, y: 21.5, z: 0.1 } : { x: 0, y: 15.6, z: 15.8 };
    gsap.to(this.camera.position, { ...targetPos, duration: 0.65, ease: 'power2.out' });
    gsap.to(this.controls.target, { x: 0, y: 0.1, z: 0, duration: 0.65, ease: 'power2.out' });
  }

  public syncCharacters(seats: Record<PlayerSlot, GameSeatInfo | null>) {
    for (const slot of LUDO_SLOTS) {
      const seat = seats[slot];
      const cap = this.captains[slot];
      if (!seat) {
        cap.holder.visible = false;
        continue;
      }
      cap.holder.visible = true;
      const app = decodeCharacterAvatarKey(seat.avatarKey) ?? CAPTAIN_FALLBACKS[slot];
      this.ensureCaptainAppearance(cap, app);
    }
  }

  private ensureCaptainAppearance(cap: CaptainRuntime, app: CharacterAppearance) {
    if (cap.appearance && sameAppearance(cap.appearance, app)) return;
    const key = encodeCharacterAvatarKey(app);
    if (cap.loadingKey === key) return;
    cap.loadingKey = key;
    cap.appearance = app;

    loadCharacter(app)
      .then((assets) => {
        if (this.disposed || cap.loadingKey !== key) return;
        const rig = buildCharacterRig(app, assets);
        rig.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) obj.castShadow = true;
        });
        if (cap.rig) {
          cap.rigHolder.remove(cap.rig.root);
          disposeCharacterRig(cap.rig);
        }
        cap.rig = rig;
        cap.rigHolder.add(rig.root);
      })
      .catch(() => {
        // Keep pedestal visible if GLB fails
      });
  }

  public syncState(state: LudoPublicState, mySlot: PlayerSlot | null) {
    this.activeTurn = state.currentTurn;
    const canPick = mySlot && state.currentTurn === mySlot && state.phase === 'MOVE';
    this.movableSet = new Set(canPick ? state.movablePawns : []);
    this.movableKey = canPick ? `${mySlot}:${state.movablePawns.join(',')}` : '';

    // Roll die animation
    const rollSeq = state.lastRoll?.seq ?? 0;
    if (this.lastRollSeq === -1 || rollSeq < this.lastRollSeq) {
      this.lastRollSeq = rollSeq;
      const val = state.lastRoll?.die ?? state.currentDie ?? 1;
      const [rx, ry, rz] = DIE_ROTATIONS[val] ?? [0, 0, 0];
      this.dieMesh.rotation.set(rx, ry, rz);
    } else if (rollSeq > this.lastRollSeq && state.lastRoll) {
      this.lastRollSeq = rollSeq;
      const val = state.lastRoll.die;
      const [rx, ry, rz] = DIE_ROTATIONS[val] ?? [0, 0, 0];
      if (val === 6) {
        this.captains[state.lastRoll.actor].cheerUntil = performance.now() + 2000;
      }
      if (!this.reducedMotion) {
        gsap.killTweensOf(this.dieMesh.position);
        gsap.killTweensOf(this.dieMesh.rotation);
        const tl = gsap.timeline();
        tl.to(this.dieMesh.position, { y: 2.25, duration: 0.28, ease: 'power2.out' })
          .to(this.dieMesh.position, { y: 0.78, duration: 0.36, ease: 'bounce.out' });
        gsap.to(this.dieMesh.rotation, {
          x: rx + Math.PI * 2,
          y: ry + Math.PI * 2,
          z: rz,
          duration: 0.64,
          ease: 'power3.out',
        });
      } else {
        this.dieMesh.rotation.set(rx, ry, rz);
      }
    }

    // Update pawn visibility & positions
    const activeSet = new Set(state.turnOrder);
    const moveSeq = state.lastMove?.seq ?? 0;
    const isNewMove = this.lastMoveSeq !== -1 && moveSeq > this.lastMoveSeq && state.lastMove;

    if (isNewMove && state.lastMove) {
      this.lastMoveSeq = moveSeq;
      const mv = state.lastMove;
      if (mv.captured || mv.finished) {
        this.captains[mv.actor].cheerUntil = performance.now() + 2400;
      }
      const moving = this.pawns.find((p) => p.slot === mv.actor && p.pawnIndex === mv.pawnIndex);
      if (moving && !this.reducedMotion) {
        this.animatePawnHop(moving, mv.from, mv.to);
      }
      if (mv.captured) {
        for (const cap of mv.capturedList) {
          const knocked = this.pawns.find((p) => p.slot === cap.slot && p.pawnIndex === cap.pawnIndex);
          if (knocked && !this.reducedMotion) {
            this.animateKnockbackToYard(knocked);
          }
        }
      }
    } else if (this.lastMoveSeq === -1 || moveSeq < this.lastMoveSeq) {
      this.lastMoveSeq = moveSeq;
    }

    for (const pm of this.pawns) {
      const active = activeSet.has(pm.slot) && !state.players[pm.slot].eliminated;
      pm.group.visible = active;
      if (!active) continue;
      const targetProg = state.players[pm.slot].pawns[pm.pawnIndex] ?? -1;
      if (pm.timeline?.isActive()) continue;
      if (pm.progress !== targetProg || !isNewMove) {
        pm.progress = targetProg;
        const [r, c] = pawnGridCoord(pm.slot, pm.pawnIndex, targetProg);
        const w = gridToWorld(r, c);
        pm.group.position.set(w.x, 0.18, w.z);
      }
    }
  }

  private animatePawnHop(pm: PawnMeshRuntime, from: number, to: number) {
    pm.timeline?.kill();
    const steps: number[] = [];
    if (from < 0) {
      steps.push(0);
    } else {
      for (let p = from + 1; p <= to; p++) steps.push(p);
    }
    const tl = gsap.timeline();
    steps.forEach((step) => {
      const [r, c] = pawnGridCoord(pm.slot, pm.pawnIndex, step);
      const w = gridToWorld(r, c);
      tl.to(pm.group.position, { x: w.x, z: w.z, duration: 0.16, ease: 'power1.inOut' }, '>')
        .to(pm.group.position, { y: 0.82, duration: 0.08, ease: 'power2.out' }, '<')
        .to(pm.group.position, { y: 0.18, duration: 0.08, ease: 'power2.in' }, '>-0.01');
    });
    pm.progress = to;
    pm.timeline = tl;
  }

  private animateKnockbackToYard(pm: PawnMeshRuntime) {
    pm.timeline?.kill();
    const [r, c] = pawnGridCoord(pm.slot, pm.pawnIndex, -1);
    const w = gridToWorld(r, c);
    const tl = gsap.timeline();
    tl.to(pm.group.position, { x: w.x, z: w.z, duration: 0.48, ease: 'power2.inOut' })
      .to(pm.group.position, { y: 2.0, duration: 0.24, ease: 'power2.out' }, '<')
      .to(pm.group.position, { y: 0.18, duration: 0.24, ease: 'bounce.out' }, '>-0.01');
    pm.progress = -1;
    pm.timeline = tl;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.movableKey) return;
    if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > 8) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    for (const hit of hits) {
      const { slot, pawnIndex } = hit.object.userData as { slot: LudoSlot; pawnIndex: number };
      if (this.movableKey.startsWith(`${slot}:`) && this.movableSet.has(pawnIndex)) {
        this.onPawnClick(pawnIndex);
        return;
      }
    }
  };

  private resize() {
    if (this.disposed) return;
    const w = Math.max(280, this.container.clientWidth);
    const h = Math.max(280, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const t = (now - this.startTime) * 0.001;

    LUDO_SLOTS.forEach((slot, idx) => {
      const cap = this.captains[slot];
      const isTurn = this.activeTurn === slot;
      cap.haloMat.opacity = isTurn ? 0.72 + Math.sin(t * 4.2) * 0.22 : 0.25;
      cap.halo.scale.setScalar(isTurn ? 1.05 + Math.sin(t * 3.8) * 0.05 : 0.96);
      if (cap.rig && cap.holder.visible) {
        const clip = now < cap.cheerUntil ? 'Cheer' : 'Idle';
        applyBoardCharacterPose(cap.rig, clip, t + idx * 0.4, this.reducedMotion);
      }
    });

    // Pulse golden ring under movable pawns
    for (const pm of this.pawns) {
      const isMovable = this.movableKey.startsWith(`${pm.slot}:`) && this.movableSet.has(pm.pawnIndex);
      if (isMovable) {
        pm.ringMat.opacity = 0.65 + Math.sin(t * 7) * 0.3;
        pm.ring.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
      } else {
        pm.ringMat.opacity = 0;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.pawns.forEach((p) => p.timeline?.kill());
    LUDO_SLOTS.forEach((s) => {
      if (this.captains[s].rig) disposeCharacterRig(this.captains[s].rig);
    });
    this.envRT.dispose();
    this.roomEnv.dispose();
    this.pmrem.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    this.container.innerHTML = '';
    // avoid unused var warning
    void this.cameraMode;
  }
}
