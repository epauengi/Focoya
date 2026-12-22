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
  DEFAULT_CHARACTER_APPEARANCE,
  decodeCharacterAvatarKey,
  encodeCharacterAvatarKey,
  makePresetAppearance,
  sameAppearance,
  type CharacterAppearance,
} from '../../../character/characterModel';
import { MONOPOLY_SLOTS, type GameSeatInfo, type MonopolySlot, type PlayerSlot } from '../../engine/gameTypes';
import {
  createCenterCourtTexture,
  createTableSurfaceTexture,
  createTileTexture,
} from './monopolyBoardTextures';
import { createDiceRig, createHotelMesh, createHouseMesh, createVietnamDiorama } from './monopolyLandmarks3D';
import {
  BOARD_HALF,
  BOARD_TOP_Y,
  getPawnTargetPosition,
  getPawnTravelYaw,
  getTileTransform,
  hasFullGroup,
  INNER_SPAN,
  PLAYER_COLORS,
  PLAYER_HALO_COLORS,
  VIETNAM_TILES,
  type MonopolyPublicState,
} from './monopolyTypes';

export type MonopolyCameraMode = 'overview' | 'follow' | 'top';

export type MonopolySceneCallbacks = {
  onSelectTile: (tileIndex: number) => void;
  onHoverTile?: (tileIndex: number | null) => void;
  onHopStep?: (stepIdx: number) => void;
};

type PawnRuntime = {
  slot: MonopolySlot;
  group: THREE.Group;
  rigHolder: THREE.Group;
  turnHalo: THREE.Mesh;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  tileIndex: number;
  inJail: boolean;
  hopActive: boolean;
  moveClip: 'Run' | 'Jump' | null;
  cheerUntil: number;
  timeline: gsap.core.Timeline | null;
};

type TileRuntime = {
  index: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  housesGroup: THREE.Group;
  ownerBar: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  lastOwner: MonopolySlot | null;
  lastMortgaged: boolean;
  lastFullSet: boolean;
  lastHouses: number;
  currentTex: THREE.CanvasTexture | null;
};

const FALLBACK_APPEARANCES: Record<MonopolySlot, CharacterAppearance> = {
  P1: makePresetAppearance('skin_doraemon'),
  P2: makePresetAppearance('skin_chiikawa'),
  P3: {
    ...DEFAULT_CHARACTER_APPEARANCE,
    mode: 'CUSTOM',
    activePresetCode: null,
    baseGender: 'FEMALE',
    baseStyle: 'POLYFORK',
    bodyToneCode: 'p1',
    headgearCode: 'h2',
    outfitCode: 'o4',
    accessoryCode: 'a1',
    auraCode: 'u0',
  },
  P4: {
    ...DEFAULT_CHARACTER_APPEARANCE,
    mode: 'CUSTOM',
    activePresetCode: null,
    baseGender: 'MALE',
    baseStyle: 'QUATERNIUS',
    bodyToneCode: 'p2',
    headgearCode: 'h3',
    outfitCode: 'o0',
    accessoryCode: 'a3',
    auraCode: 'u0',
  },
};

const PAWN_SCALE = 0.66;
const PAWN_FOOT_OFFSET = 0.004;
const TILE_SURFACE_Y = BOARD_TOP_Y + 0.038;

function shortestAngleTo(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff;
}

export class MonopolySceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private reducedMotion: boolean;
  private maxAnisotropy: number;
  private pmremGenerator: THREE.PMREMGenerator;
  private roomEnv: RoomEnvironment;
  private envRT: THREE.WebGLRenderTarget;

  private tiles: TileRuntime[] = [];
  private tilePickMeshes: THREE.Object3D[] = [];
  private hoverHighlight: THREE.Mesh;
  private selectedHighlight: THREE.Mesh;
  private pawns: Record<MonopolySlot, PawnRuntime>;
  private diorama: ReturnType<typeof createVietnamDiorama>;
  private diceRig: ReturnType<typeof createDiceRig>;
  private dustPoints: THREE.Points | null = null;
  private dustBasePositions: Float32Array | null = null;
  private effectsGroup: THREE.Group;

  private cameraMode: MonopolyCameraMode = 'overview';
  private activeTurn: MonopolySlot | null = 'P1';
  private lastRollSeq = -1;
  private lastMoveSeq = -1;
  private hoveredTile: number | null = null;
  private disposed = false;
  private rafId = 0;
  private startTime = performance.now();
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private callbacks: MonopolySceneCallbacks;
  private seatedSlots: Record<MonopolySlot, boolean> = { P1: false, P2: false, P3: false, P4: false };

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, callbacks: MonopolySceneCallbacks | ((tileIndex: number) => void)) {
    this.container = container;
    this.callbacks = typeof callbacks === 'function' ? { onSelectTile: callbacks } : callbacks;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-label', 'Bàn cờ Cờ Tỷ Phú Việt Nam 3D');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0E131D');
    this.scene.fog = new THREE.Fog('#0E131D', 30, 56);

    // Prefiltered PBR studio environment reflections for brass, ivory, and glass
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(this.roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 0.65;
    }

    this.camera = new THREE.PerspectiveCamera(39, 1, 0.2, 85);
    this.camera.position.set(11.6, 13.6, 14.0);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 8.2;
    this.controls.maxDistance = 30;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI / 2.2;
    this.controls.target.set(0, 0.35, 0);
    this.controls.update();

    this.effectsGroup = new THREE.Group();
    this.scene.add(this.effectsGroup);

    this.setupLighting();
    this.buildTableAndBoard();
    this.buildDustMotes();

    this.diorama = createVietnamDiorama();
    this.scene.add(this.diorama.group);

    this.diceRig = createDiceRig(this.maxAnisotropy);
    this.diceRig.setImmediate(1, 1);
    this.scene.add(this.diceRig.group);

    const hoverMat = new THREE.MeshBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const selMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.disposables.push(hoverMat, selMat);

    this.hoverHighlight = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hoverMat);
    this.hoverHighlight.rotation.x = -Math.PI / 2;
    this.hoverHighlight.position.y = TILE_SURFACE_Y + 0.012;
    this.hoverHighlight.visible = false;
    this.scene.add(this.hoverHighlight);
    this.disposables.push(this.hoverHighlight.geometry);

    this.selectedHighlight = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), selMat);
    this.selectedHighlight.rotation.x = -Math.PI / 2;
    this.selectedHighlight.position.y = TILE_SURFACE_Y + 0.014;
    this.selectedHighlight.visible = false;
    this.scene.add(this.selectedHighlight);
    this.disposables.push(this.selectedHighlight.geometry);

    this.pawns = {
      P1: this.createPawn('P1', PLAYER_COLORS.P1),
      P2: this.createPawn('P2', PLAYER_COLORS.P2),
      P3: this.createPawn('P3', PLAYER_COLORS.P3),
      P4: this.createPawn('P4', PLAYER_COLORS.P4),
    };
    const initialSlots: MonopolySlot[] = ['P1', 'P2', 'P3', 'P4'];
    for (const slot of initialSlots) {
      this.pawns[slot].group.visible = slot === 'P1' || slot === 'P2';
      this.placePawnAtTile(this.pawns[slot], 0, initialSlots, false);
    }

    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);

    this.animate(performance.now());
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight('#FFF6E5', '#173042', 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF0D4', 1.95);
    sun.position.set(11, 19, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 48;
    const d = 12;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#7DD3FC', 0.58);
    rim.position.set(-12, 9, -11);
    this.scene.add(rim);

    // Warm tabletop lantern glow over the center diorama & dice tray
    const warmFill = new THREE.PointLight('#FBBF24', 9.5, 28, 1.75);
    warmFill.position.set(-1.0, 6.2, 1.2);
    this.scene.add(warmFill);

    // Subtle secondary lantern opposite corner
    const cornerGlow = new THREE.PointLight('#F59E0B', 4.5, 20, 1.9);
    cornerGlow.position.set(6.5, 4.2, -6.5);
    this.scene.add(cornerGlow);
  }

  private buildDustMotes() {
    if (this.reducedMotion) return;
    const count = 44;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = 0.9 + Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 18;
    }
    this.dustBasePositions = positions.slice();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#FDE68A',
      size: 0.11,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
    this.disposables.push(geo, mat);
  }

  private buildTableAndBoard() {
    // Walnut lacquer studio tabletop catching soft shadows
    const tableTex = createTableSurfaceTexture(this.maxAnisotropy);
    const tableGeo = new THREE.PlaneGeometry(58, 58);
    const tableMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      roughness: 0.72,
      metalness: 0.14,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.58;
    table.receiveShadow = true;
    this.scene.add(table);
    this.disposables.push(tableGeo, tableMat, tableTex);

    // Raised teakwood outer lacquer frame
    const frameGeo = new THREE.BoxGeometry(BOARD_HALF * 2 + 1.12, 0.86, BOARD_HALF * 2 + 1.12);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#3A2316',
      roughness: 0.38,
      metalness: 0.18,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.15;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.scene.add(frame);
    this.disposables.push(frameGeo, frameMat);

    // Brass inlay trim around the board perimeter
    const trimGeo = new THREE.BoxGeometry(BOARD_HALF * 2 + 0.2, 0.09, BOARD_HALF * 2 + 0.2);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#D49B35',
      roughness: 0.28,
      metalness: 0.76,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = BOARD_TOP_Y - 0.025;
    this.scene.add(trim);
    this.disposables.push(trimGeo, trimMat);

    // 4 Brass corner caps
    const capGeo = new THREE.BoxGeometry(0.46, 0.26, 0.46);
    const capDist = BOARD_HALF + 0.44;
    for (const [cx, cz] of [[capDist, capDist], [-capDist, capDist], [-capDist, -capDist], [capDist, -capDist]]) {
      const cap = new THREE.Mesh(capGeo, trimMat);
      cap.position.set(cx, 0.21, cz);
      cap.castShadow = true;
      this.scene.add(cap);
    }
    this.disposables.push(capGeo);

    // Center East Sea courtyard plane
    const centerGeo = new THREE.PlaneGeometry(INNER_SPAN + 0.04, INNER_SPAN + 0.04);
    const centerTex = createCenterCourtTexture(this.maxAnisotropy);
    const centerMat = new THREE.MeshStandardMaterial({
      map: centerTex,
      roughness: 0.42,
      metalness: 0.2,
    });
    const centerMesh = new THREE.Mesh(centerGeo, centerMat);
    centerMesh.rotation.x = -Math.PI / 2;
    centerMesh.position.y = BOARD_TOP_Y + 0.014;
    centerMesh.receiveShadow = true;
    this.scene.add(centerMesh);
    this.disposables.push(centerGeo, centerMat, centerTex);

    // Shared side material for physical 3D tile plinth slabs
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#D8C7A8',
      roughness: 0.65,
      metalness: 0.08,
    });
    this.disposables.push(plinthMat);

    // 40 Perimeter Tiles (physical base plinth + crisp UV-safe top face)
    for (const tile of VIETNAM_TILES) {
      const tf = getTileTransform(tile.index);

      const plinthGeo = new THREE.BoxGeometry(tf.width - 0.032, 0.036, tf.depth - 0.032);
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.rotation.y = tf.rotY;
      plinth.position.set(tf.x, BOARD_TOP_Y + 0.018, tf.z);
      plinth.receiveShadow = true;
      plinth.castShadow = false;
      this.scene.add(plinth);
      this.disposables.push(plinthGeo);

      const tex = createTileTexture(tile, null, false, this.maxAnisotropy);
      const geo = new THREE.PlaneGeometry(tf.width - 0.034, tf.depth - 0.034);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.66,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = tf.rotY;
      mesh.position.set(tf.x, TILE_SURFACE_Y, tf.z);
      mesh.receiveShadow = true;
      mesh.userData.tileIndex = tile.index;
      this.scene.add(mesh);
      this.tilePickMeshes.push(mesh);
      this.disposables.push(geo, mat);

      // Houses / hotel container anchored on the color band edge
      const housesGroup = new THREE.Group();
      housesGroup.position.set(tf.x, TILE_SURFACE_Y + 0.002, tf.z);
      housesGroup.rotation.y = tf.rotY;
      this.scene.add(housesGroup);

      // 3D owner indicator strip at the outer edge (glows gold on full color set)
      const barGeo = new THREE.BoxGeometry(tf.width - 0.08, 0.052, 0.145);
      const barMat = new THREE.MeshStandardMaterial({
        color: '#94A3B8',
        roughness: 0.34,
        metalness: 0.28,
        emissive: '#000000',
        emissiveIntensity: 0,
      });
      const ownerBar = new THREE.Mesh(barGeo, barMat);
      ownerBar.position.set(0, 0.026, tf.depth / 2 - 0.1);
      ownerBar.visible = false;
      housesGroup.add(ownerBar);
      this.disposables.push(barGeo, barMat);

      this.tiles.push({
        index: tile.index,
        mesh,
        housesGroup,
        ownerBar,
        lastOwner: null,
        lastMortgaged: false,
        lastFullSet: false,
        lastHouses: 0,
        currentTex: tex,
      });
    }
  }

  private createPawn(slot: MonopolySlot, _colorHex: string): PawnRuntime {
    const group = new THREE.Group();

    const haloGeo = new THREE.RingGeometry(0.38, 0.48, 32);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: PLAYER_HALO_COLORS[slot],
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const turnHalo = new THREE.Mesh(haloGeo, haloMat);
    turnHalo.position.y = 0.012;
    turnHalo.visible = false;
    group.add(turnHalo);
    this.disposables.push(haloGeo, haloMat);

    const rigHolder = new THREE.Group();
    group.add(rigHolder);

    this.scene.add(group);
    return {
      slot,
      group,
      rigHolder,
      turnHalo,
      rig: null,
      appearance: null,
      loadingKey: '',
      tileIndex: 0,
      inJail: false,
      hopActive: false,
      moveClip: null,
      cheerUntil: 0,
      timeline: null,
    };
  }

  public syncCharacters(seats: Record<PlayerSlot, GameSeatInfo | null>) {
    for (const slot of MONOPOLY_SLOTS) {
      const seat = seats[slot];
      this.seatedSlots[slot] = Boolean(seat);
      if (!seat) {
        this.pawns[slot].group.visible = false;
        continue;
      }
      this.pawns[slot].group.visible = true;
      const app = decodeCharacterAvatarKey(seat.avatarKey) ?? FALLBACK_APPEARANCES[slot];
      this.ensurePawnAppearance(this.pawns[slot], app);
    }
  }

  private ensurePawnAppearance(pawn: PawnRuntime, appearance: CharacterAppearance) {
    if (pawn.appearance && sameAppearance(pawn.appearance, appearance)) return;
    const loadKey = encodeCharacterAvatarKey(appearance);
    if (pawn.loadingKey === loadKey) return;
    pawn.loadingKey = loadKey;
    pawn.appearance = appearance;

    loadCharacter(appearance)
      .then((source) => {
        if (this.disposed || pawn.loadingKey !== loadKey) return;
        const rig = buildCharacterRig(appearance, source);
        rig.root.scale.setScalar(PAWN_SCALE);
        rig.root.position.y = PAWN_FOOT_OFFSET;
        rig.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) {
            obj.castShadow = true;
          }
        });
        if (pawn.rig) {
          pawn.rigHolder.remove(pawn.rig.root);
          disposeCharacterRig(pawn.rig);
        }
        pawn.rigHolder.add(rig.root);
        pawn.rig = rig;
      })
      .catch(() => {
        // Skip mesh render cleanly if GLB load fails
      });
  }

  public syncState(state: MonopolyPublicState, activeTurn: PlayerSlot | null) {
    this.activeTurn = activeTurn && MONOPOLY_SLOTS.includes(activeTurn as MonopolySlot)
      ? (activeTurn as MonopolySlot)
      : null;

    let diceRolledNow = false;
    if (this.lastRollSeq === -1 || state.rollSeq < this.lastRollSeq) {
      this.diceRig.setImmediate(state.dice[0], state.dice[1]);
      this.lastRollSeq = state.rollSeq;
    } else if (state.rollSeq > this.lastRollSeq) {
      this.diceRig.rollTo(state.dice[0], state.dice[1], this.reducedMotion);
      this.lastRollSeq = state.rollSeq;
      diceRolledNow = true;
    }

    // Update tiles: owner, mortgaged texture, monopoly aura, and 3D buildings
    for (let i = 0; i < 40; i++) {
      const tr = this.tiles[i];
      const owner = state.owners[i];
      const mortgaged = state.mortgaged[i];
      const houseCount = state.houses[i];
      const def = VIETNAM_TILES[i];
      const fullSet = Boolean(owner && def.type === 'PROPERTY' && !mortgaged && hasFullGroup(state.owners, owner, def.group));

      if (tr.lastOwner !== owner || tr.lastMortgaged !== mortgaged || tr.lastFullSet !== fullSet) {
        if (tr.lastOwner !== owner || tr.lastMortgaged !== mortgaged) {
          const nextTex = createTileTexture(def, owner, mortgaged, this.maxAnisotropy);
          if (tr.currentTex) tr.currentTex.dispose();
          tr.currentTex = nextTex;
          tr.mesh.material.map = nextTex;
          tr.mesh.material.needsUpdate = true;
        }

        tr.ownerBar.visible = Boolean(owner);
        if (owner) {
          tr.ownerBar.material.color.set(PLAYER_COLORS[owner]);
          if (fullSet) {
            tr.ownerBar.material.emissive.set('#E6B44C');
            tr.ownerBar.material.emissiveIntensity = 0.55;
          } else {
            tr.ownerBar.material.emissive.set('#000000');
            tr.ownerBar.material.emissiveIntensity = 0;
          }
        }
        tr.lastOwner = owner;
        tr.lastMortgaged = mortgaged;
        tr.lastFullSet = fullSet;
      }

      if (tr.lastHouses !== houseCount) {
        const grew = houseCount > tr.lastHouses;
        this.rebuildTileBuildings(tr, houseCount, grew && !this.reducedMotion);
        if (grew && houseCount >= 5 && !this.reducedMotion) {
          this.spawnCoinBurst(i);
        }
        tr.lastHouses = houseCount;
      }
    }

    // Update visibility & positions for all active pawns in turnOrder
    const activeOrder = state.turnOrder;
    const occupantsByTile = new Map<number, MonopolySlot[]>();
    for (const slot of MONOPOLY_SLOTS) {
      const inMatch = activeOrder.includes(slot);
      const ps = state.players[slot];
      const visible = this.seatedSlots[slot] && (!inMatch || !ps.eliminated);
      this.pawns[slot].group.visible = visible;
      if (visible && inMatch) {
        const list = occupantsByTile.get(ps.position) ?? [];
        list.push(slot);
        occupantsByTile.set(ps.position, list);
      }
    }

    const occupantsOf = (tileIndex: number): MonopolySlot[] => occupantsByTile.get(tileIndex) ?? [];

    const currentMoveSeq = state.lastMove?.seq ?? 0;
    if (this.lastMoveSeq === -1 || currentMoveSeq < this.lastMoveSeq) {
      this.lastMoveSeq = currentMoveSeq;
      for (const slot of activeOrder) {
        const ps = state.players[slot];
        if (!ps.eliminated) {
          this.placePawnAtTile(this.pawns[slot], ps.position, occupantsOf(ps.position), ps.inJail);
        }
      }
      return;
    }

    const move = state.lastMove;
    if (move && move.seq > this.lastMoveSeq) {
      this.lastMoveSeq = move.seq;
      const movingPawn = this.pawns[move.actor];
      const movingState = state.players[move.actor];
      movingPawn.inJail = movingState.inJail;

      if (move.passedGo && !movingState.eliminated) {
        movingPawn.cheerUntil = performance.now() + 2100;
      }

      if (!movingState.eliminated) {
        if (move.sentToJail || this.reducedMotion || move.from === move.to) {
          this.placePawnAtTile(movingPawn, move.to, occupantsOf(move.to), movingPawn.inJail);
          if (!this.reducedMotion) {
            this.spawnLandingRing(move.to, move.sentToJail ? '#EF4444' : PLAYER_HALO_COLORS[move.actor]);
          }
        } else {
          const steps = move.reason === 'CARD_BACK'
            ? -(((move.from - move.to) + 40) % 40)
            : (((move.to - move.from) + 40) % 40);
          // Wait for 3D dice tumble & bounce to settle before hopping tile-by-tile
          const startDelay = diceRolledNow ? 0.62 : 0.08;
          this.animatePawnPath(movingPawn, move.from, steps, occupantsOf(move.to), movingPawn.inJail, startDelay);
        }
      }
      for (const slot of activeOrder) {
        if (slot === move.actor) continue;
        const ps = state.players[slot];
        if (!ps.eliminated) {
          this.placePawnAtTile(this.pawns[slot], ps.position, occupantsOf(ps.position), ps.inJail);
        }
      }
    } else {
      for (const slot of activeOrder) {
        const ps = state.players[slot];
        if (!ps.eliminated && !this.pawns[slot].hopActive) {
          this.placePawnAtTile(this.pawns[slot], ps.position, occupantsOf(ps.position), ps.inJail);
        }
      }
    }
  }

  public triggerCelebrate(slot: PlayerSlot) {
    if (!MONOPOLY_SLOTS.includes(slot as MonopolySlot)) return;
    this.pawns[slot as MonopolySlot].cheerUntil = performance.now() + 2300;
  }

  public spawnLandingRing(tileIndex: number, colorHex: string) {
    if (this.reducedMotion) return;
    const tf = getTileTransform(tileIndex);
    const geo = new THREE.RingGeometry(0.18, 0.3, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.set(tf.x, TILE_SURFACE_Y + 0.025, tf.z);
    this.effectsGroup.add(ring);

    gsap.to(ring.scale, { x: 2.5, y: 1, z: 2.5, duration: 0.62, ease: 'power2.out' });
    gsap.to(mat, {
      opacity: 0,
      duration: 0.62,
      ease: 'power2.out',
      onComplete: () => {
        this.effectsGroup.remove(ring);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  public spawnCoinBurst(tileIndex: number) {
    if (this.reducedMotion) return;
    const tf = getTileTransform(tileIndex);
    const coinCount = 12;
    const coinGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.026, 12);
    for (let i = 0; i < coinCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#FDE68A',
        emissive: '#D49B35',
        emissiveIntensity: 0.65,
        metalness: 0.85,
        roughness: 0.2,
        transparent: true,
        opacity: 1,
      });
      const coin = new THREE.Mesh(coinGeo, mat);
      coin.position.set(tf.x, TILE_SURFACE_Y + 0.25, tf.z);
      this.effectsGroup.add(coin);

      const angle = (i / coinCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const radius = 0.45 + Math.random() * 0.65;
      const peakY = TILE_SURFACE_Y + 1.05 + Math.random() * 0.85;
      const dur = 0.72 + Math.random() * 0.28;

      gsap.to(coin.position, {
        x: tf.x + Math.cos(angle) * radius,
        z: tf.z + Math.sin(angle) * radius,
        duration: dur,
        ease: 'power2.out',
      });
      gsap.to(coin.position, {
        y: peakY,
        duration: dur * 0.45,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(coin.position, { y: TILE_SURFACE_Y + 0.1, duration: dur * 0.55, ease: 'power2.in' });
        },
      });
      gsap.to(coin.rotation, {
        x: Math.PI * 3,
        y: Math.PI * 2 * (Math.random() > 0.5 ? 1 : -1),
        duration: dur,
        ease: 'none',
      });
      gsap.to(mat, {
        opacity: 0,
        delay: dur * 0.5,
        duration: dur * 0.5,
        onComplete: () => {
          this.effectsGroup.remove(coin);
          mat.dispose();
          if (this.effectsGroup.children.length === 0) {
            coinGeo.dispose();
          }
        },
      });
    }
  }

  public setSelectedTile(tileIndex: number | null) {
    if (tileIndex === null) {
      this.selectedHighlight.visible = false;
      return;
    }
    const tf = getTileTransform(tileIndex);
    this.selectedHighlight.scale.set(tf.width + 0.04, tf.depth + 0.04, 1);
    this.selectedHighlight.rotation.z = tf.rotY;
    this.selectedHighlight.position.set(tf.x, TILE_SURFACE_Y + 0.014, tf.z);
    this.selectedHighlight.visible = true;
  }

  public focusTile(tileIndex: number) {
    if (this.cameraMode !== 'overview') return;
    const tf = getTileTransform(tileIndex);
    gsap.to(this.controls.target, {
      x: tf.x * 0.35,
      y: 0.35,
      z: tf.z * 0.35,
      duration: this.reducedMotion ? 0 : 0.55,
      ease: 'power2.out',
    });
  }

  public setCameraMode(mode: MonopolyCameraMode) {
    this.cameraMode = mode;
    if (mode === 'overview') {
      gsap.to(this.camera.position, {
        x: 11.6,
        y: 13.6,
        z: 14.0,
        duration: this.reducedMotion ? 0 : 0.75,
        ease: 'power2.out',
      });
      gsap.to(this.controls.target, {
        x: 0,
        y: 0.35,
        z: 0,
        duration: this.reducedMotion ? 0 : 0.75,
        ease: 'power2.out',
      });
    } else if (mode === 'top') {
      gsap.to(this.camera.position, {
        x: 0,
        y: 22.8,
        z: 4.0,
        duration: this.reducedMotion ? 0 : 0.75,
        ease: 'power2.out',
      });
      gsap.to(this.controls.target, {
        x: 0,
        y: 0.2,
        z: 0,
        duration: this.reducedMotion ? 0 : 0.75,
        ease: 'power2.out',
      });
    }
  }

  private rebuildTileBuildings(tr: TileRuntime, count: number, animate: boolean) {
    // Preserve ownerBar at index 0
    while (tr.housesGroup.children.length > 1) {
      const child = tr.housesGroup.children[tr.housesGroup.children.length - 1];
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
      tr.housesGroup.remove(child);
    }

    if (count <= 0) return;

    const bandZ = -getTileTransform(tr.index).depth / 2 + 0.24;
    if (count >= 5) {
      const hotel = createHotelMesh();
      hotel.position.set(0, 0, bandZ);
      tr.housesGroup.add(hotel);
      if (animate) {
        gsap.from(hotel.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.44, ease: 'back.out(1.7)' });
      }
      return;
    }

    const roofColor = VIETNAM_TILES[tr.index].groupColor;
    const spacing = 0.245;
    const startX = -((count - 1) * spacing) / 2;
    for (let h = 0; h < count; h++) {
      const house = createHouseMesh(roofColor);
      house.position.set(startX + h * spacing, 0, bandZ);
      tr.housesGroup.add(house);
      if (animate && h === count - 1) {
        gsap.from(house.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.36, ease: 'back.out(1.8)' });
      }
    }
  }

  private placePawnAtTile(pawn: PawnRuntime, tileIndex: number, occupants: MonopolySlot[], inJail: boolean) {
    if (pawn.timeline) {
      pawn.timeline.kill();
      pawn.timeline = null;
    }
    pawn.hopActive = false;
    pawn.moveClip = null;
    pawn.tileIndex = tileIndex;
    pawn.inJail = inJail;
    const pos = getPawnTargetPosition(tileIndex, pawn.slot, occupants, inJail);
    pawn.group.position.set(pos.x, TILE_SURFACE_Y + 0.004, pos.z);
    pawn.rigHolder.rotation.y = getPawnTravelYaw(tileIndex);
    pawn.rigHolder.scale.set(1, 1, 1);
  }

  private animatePawnPath(
    pawn: PawnRuntime,
    from: number,
    signedSteps: number,
    occupantsAtEnd: MonopolySlot[],
    inJailAtEnd: boolean,
    startDelay: number,
  ) {
    if (pawn.timeline) {
      pawn.timeline.kill();
    }
    const endTile = ((from + signedSteps) % 40 + 40) % 40;
    const dir = signedSteps >= 0 ? 1 : -1;
    const count = Math.min(Math.abs(signedSteps), 16);
    const tl = gsap.timeline({
      delay: startDelay,
      onComplete: () => {
        pawn.hopActive = false;
        pawn.moveClip = null;
        pawn.timeline = null;
        this.placePawnAtTile(pawn, endTile, occupantsAtEnd, inJailAtEnd);
        this.spawnLandingRing(endTile, PLAYER_HALO_COLORS[pawn.slot]);
        pawn.cheerUntil = Math.max(pawn.cheerUntil, performance.now() + 550);
      },
    });
    pawn.timeline = tl;
    pawn.hopActive = true;

    const baseY = TILE_SURFACE_Y + 0.004;
    const stepDur = count > 8 ? 0.16 : 0.21;
    let prevX = pawn.group.position.x;
    let prevZ = pawn.group.position.z;
    let currentYaw = pawn.rigHolder.rotation.y;

    for (let s = 1; s <= count; s++) {
      const targetTile = ((from + s * dir) % 40 + 40) % 40;
      const isLast = s === count;
      const dest = getPawnTargetPosition(targetTile, pawn.slot, isLast ? occupantsAtEnd : [pawn.slot], isLast ? inJailAtEnd : false);
      const dx = dest.x - prevX;
      const dz = dest.z - prevZ;
      const travelYaw = Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz) : getPawnTravelYaw(targetTile);
      const smoothYaw = shortestAngleTo(currentYaw, travelYaw);
      currentYaw = smoothYaw;
      prevX = dest.x;
      prevZ = dest.z;

      const isJumpStep = count <= 2 || isLast || s % 4 === 0;
      const arcHeight = isJumpStep ? 0.68 : 0.3;
      const t0 = (s - 1) * stepDur;

      tl.call(() => {
        pawn.moveClip = isJumpStep ? 'Jump' : 'Run';
      }, undefined, t0);
      tl.call(() => this.callbacks.onHopStep?.(s), undefined, t0 + stepDur * 0.92);
      tl.to(pawn.rigHolder.rotation, { y: smoothYaw, duration: 0.09, ease: 'power1.out' }, t0);
      tl.to(pawn.group.position, { x: dest.x, z: dest.z, duration: stepDur, ease: isJumpStep ? 'power1.inOut' : 'none' }, t0);
      tl.to(pawn.group.position, { y: baseY + arcHeight, duration: stepDur * 0.46, ease: 'power2.out' }, t0);
      tl.to(pawn.group.position, { y: baseY, duration: stepDur * 0.54, ease: 'power2.in' }, t0 + stepDur * 0.46);

      // Subtle squash-and-stretch on jump takeoff & touchdown
      if (isJumpStep) {
        tl.to(pawn.rigHolder.scale, { x: 0.94, y: 1.1, z: 0.94, duration: stepDur * 0.3, ease: 'power1.out' }, t0);
        tl.to(pawn.rigHolder.scale, { x: 1.07, y: 0.9, z: 1.07, duration: stepDur * 0.22, ease: 'power1.in' }, t0 + stepDur * 0.72);
        tl.to(pawn.rigHolder.scale, { x: 1, y: 1, z: 1, duration: 0.09, ease: 'power1.out' }, t0 + stepDur * 0.94);
      }
    }
    pawn.tileIndex = endTile;
  }

  private getTileFromPointer(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tilePickMeshes, false);
    if (hits.length === 0) return null;
    const idx = hits[0].object.userData.tileIndex;
    return typeof idx === 'number' ? idx : null;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent) => {
    const tileIdx = this.getTileFromPointer(e.clientX, e.clientY);
    if (tileIdx !== this.hoveredTile) {
      this.hoveredTile = tileIdx;
      this.callbacks.onHoverTile?.(tileIdx);
      this.renderer.domElement.style.cursor = tileIdx !== null ? 'pointer' : 'grab';
      if (tileIdx === null) {
        this.hoverHighlight.visible = false;
      } else {
        const tf = getTileTransform(tileIdx);
        this.hoverHighlight.scale.set(tf.width + 0.02, tf.depth + 0.02, 1);
        this.hoverHighlight.rotation.z = tf.rotY;
        this.hoverHighlight.position.set(tf.x, TILE_SURFACE_Y + 0.012, tf.z);
        this.hoverHighlight.visible = true;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) < 6) {
      const tileIdx = this.getTileFromPointer(e.clientX, e.clientY);
      if (tileIdx !== null) {
        this.callbacks.onSelectTile(tileIdx);
      }
    }
  };

  private handlePointerLeave = () => {
    this.hoveredTile = null;
    this.hoverHighlight.visible = false;
    this.callbacks.onHoverTile?.(null);
  };

  private resize() {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private animate = (now: number) => {
    if (this.disposed) return;
    const elapsed = (now - this.startTime) / 1000;

    this.diorama.update(elapsed);

    // Gentle floating golden dust motes
    if (this.dustPoints && this.dustBasePositions) {
      const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const seed = i * 0.37;
        arr[i] = this.dustBasePositions[i] + Math.sin(elapsed * 0.25 + seed) * 0.38;
        arr[i + 1] = this.dustBasePositions[i + 1] + Math.sin(elapsed * 0.4 + seed * 1.3) * 0.26;
      }
      attr.needsUpdate = true;
    }

    // Animate all visible /character rigs with real GLB clips
    MONOPOLY_SLOTS.forEach((slot, idx) => {
      const pawn = this.pawns[slot];
      const isTurn = this.activeTurn === slot;
      pawn.turnHalo.visible = isTurn && pawn.group.visible;
      if (pawn.turnHalo.visible && !this.reducedMotion) {
        const s = 1 + Math.sin(elapsed * 4.2) * 0.08;
        pawn.turnHalo.scale.set(s, s, 1);
      }
      if (pawn.rig && pawn.group.visible) {
        const clip = pawn.hopActive && pawn.moveClip
          ? pawn.moveClip
          : now < pawn.cheerUntil
            ? 'Cheer'
            : pawn.inJail
              ? 'Sit_Floor_Idle'
              : 'Idle';
        applyBoardCharacterPose(pawn.rig, clip, elapsed + idx * 0.35, this.reducedMotion);
      }
    });

    // Radial camera follow frames active pawn cleanly from outside on all 4 sides
    if (this.cameraMode === 'follow' && this.activeTurn) {
      const targetPawn = this.pawns[this.activeTurn];
      const p = targetPawn.group.position;
      const len = Math.hypot(p.x, p.z);
      const ux = len > 0.2 ? p.x / len : 0.707;
      const uz = len > 0.2 ? p.z / len : 0.707;
      this.controls.target.lerp(new THREE.Vector3(p.x * 0.72, 0.5, p.z * 0.72), 0.065);
      const desiredCam = new THREE.Vector3(p.x + ux * 6.8, 8.2, p.z + uz * 6.8);
      this.camera.position.lerp(desiredCam, 0.045);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.rafId = window.requestAnimationFrame(this.animate);
  };

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);

    for (const slot of MONOPOLY_SLOTS) {
      const pawn = this.pawns[slot];
      pawn.timeline?.kill();
      if (pawn.rig) {
        disposeCharacterRig(pawn.rig);
      }
    }

    for (const tr of this.tiles) {
      tr.currentTex?.dispose();
    }

    this.diceRig.dispose();
    this.envRT.dispose();
    this.roomEnv.dispose();
    this.pmremGenerator.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    canvas.remove();
  }
}
