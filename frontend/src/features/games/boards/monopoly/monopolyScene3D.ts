import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  sameAppearance,
  type CharacterAppearance,
} from '../../../character/characterModel';
import { ALL_PLAYER_SLOTS, type GameSeatInfo, type PlayerSlot } from '../../engine/gameTypes';
import { createCenterCourtTexture, createTileTexture } from './monopolyBoardTextures';
import { createDiceRig, createHotelMesh, createHouseMesh, createVietnamDiorama } from './monopolyLandmarks3D';
import {
  BOARD_HALF,
  BOARD_TOP_Y,
  getPawnTargetPosition,
  getPawnTravelYaw,
  getTileTransform,
  INNER_SPAN,
  PLAYER_COLORS,
  PLAYER_HALO_COLORS,
  VIETNAM_TILES,
  type MonopolyPublicState,
} from './monopolyTypes';

export type MonopolyCameraMode = 'overview' | 'follow' | 'top';

type PawnRuntime = {
  slot: PlayerSlot;
  group: THREE.Group;
  rigHolder: THREE.Group;
  pedestal: THREE.Mesh;
  turnHalo: THREE.Mesh;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  tileIndex: number;
  inJail: boolean;
  hopActive: boolean;
  cheerUntil: number;
  timeline: gsap.core.Timeline | null;
};

type TileRuntime = {
  index: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  housesGroup: THREE.Group;
  ownerBar: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  lastOwner: PlayerSlot | null;
  lastMortgaged: boolean;
  lastHouses: number;
  currentTex: THREE.CanvasTexture | null;
};

const FALLBACK_APPEARANCES: Record<PlayerSlot, CharacterAppearance> = {
  P1: DEFAULT_CHARACTER_APPEARANCE,
  P2: { bodyToneCode: 'p1', headgearCode: 'h2', outfitCode: 'o9', accessoryCode: 'a2', auraCode: 'u0' },
  P3: { bodyToneCode: 'p2', headgearCode: 'h4', outfitCode: 'o3', accessoryCode: 'a1', auraCode: 'u0' },
  P4: { bodyToneCode: 'p4', headgearCode: 'h7', outfitCode: 'o8', accessoryCode: 'a3', auraCode: 'u0' },
};

const PAWN_SCALE = 0.56;
const PAWN_FOOT_OFFSET = 1.03 * PAWN_SCALE + 0.08;

export class MonopolySceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private reducedMotion: boolean;
  private maxAnisotropy: number;

  private tiles: TileRuntime[] = [];
  private tilePickMeshes: THREE.Object3D[] = [];
  private hoverHighlight: THREE.Mesh;
  private selectedHighlight: THREE.Mesh;
  private pawns: Record<PlayerSlot, PawnRuntime>;
  private diorama: ReturnType<typeof createVietnamDiorama>;
  private diceRig: ReturnType<typeof createDiceRig>;

  private cameraMode: MonopolyCameraMode = 'overview';
  private activeTurn: PlayerSlot | null = 'P1';
  private lastRollSeq = -1;
  private lastMoveSeq = -1;
  private hoveredTile: number | null = null;
  private disposed = false;
  private rafId = 0;
  private startTime = performance.now();
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private onSelectTile: (tileIndex: number) => void;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, onSelectTile: (tileIndex: number) => void) {
    this.container = container;
    this.onSelectTile = onSelectTile;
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
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-label', 'Bàn cờ Cờ Tỷ Phú Việt Nam 3D');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#131924');
    this.scene.fog = new THREE.Fog('#131924', 28, 52);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.2, 80);
    this.camera.position.set(11.5, 13.8, 13.8);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 29;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI / 2.22;
    this.controls.target.set(0, 0.35, 0);
    this.controls.update();

    this.setupLighting();
    this.buildTableAndBoard();
    this.diorama = createVietnamDiorama();
    this.scene.add(this.diorama.group);

    this.diceRig = createDiceRig(this.maxAnisotropy);
    this.diceRig.setImmediate(1, 1);
    this.scene.add(this.diceRig.group);

    // Hover & selection tile highlights
    const hiGeo = new THREE.RingGeometry(0.45, 0.52, 4);
    hiGeo.rotateX(-Math.PI / 2);
    hiGeo.rotateY(Math.PI / 4);
    this.disposables.push(hiGeo);

    const hoverMat = new THREE.MeshBasicMaterial({
      color: '#FDE68A',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const selMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.disposables.push(hoverMat, selMat);

    this.hoverHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      hoverMat,
    );
    this.hoverHighlight.rotation.x = -Math.PI / 2;
    this.hoverHighlight.position.y = BOARD_TOP_Y + 0.032;
    this.hoverHighlight.visible = false;
    this.scene.add(this.hoverHighlight);
    this.disposables.push(this.hoverHighlight.geometry);

    this.selectedHighlight = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      selMat,
    );
    this.selectedHighlight.rotation.x = -Math.PI / 2;
    this.selectedHighlight.position.y = BOARD_TOP_Y + 0.035;
    this.selectedHighlight.visible = false;
    this.scene.add(this.selectedHighlight);
    this.disposables.push(this.selectedHighlight.geometry);

    this.pawns = {
      P1: this.createPawn('P1', PLAYER_COLORS.P1),
      P2: this.createPawn('P2', PLAYER_COLORS.P2),
      P3: this.createPawn('P3', PLAYER_COLORS.P3),
      P4: this.createPawn('P4', PLAYER_COLORS.P4),
    };
    const initialSlots: PlayerSlot[] = ['P1', 'P2', 'P3', 'P4'];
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
    const hemi = new THREE.HemisphereLight('#FFF8EC', '#173142', 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF3DC', 2.05);
    sun.position.set(11, 19, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 48;
    const d = 11.5;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#7DD3FC', 0.62);
    rim.position.set(-12, 9, -11);
    this.scene.add(rim);

    const warmFill = new THREE.PointLight('#FBBF24', 8, 26, 1.8);
    warmFill.position.set(0, 6.5, 0);
    this.scene.add(warmFill);
  }

  private buildTableAndBoard() {
    // Ambient dark lacquer table catching soft shadows
    const tableGeo = new THREE.PlaneGeometry(54, 54);
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#171E2B',
      roughness: 0.78,
      metalness: 0.12,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.58;
    table.receiveShadow = true;
    this.scene.add(table);
    this.disposables.push(tableGeo, tableMat);

    // Raised teakwood outer lacquer frame
    const frameGeo = new THREE.BoxGeometry(BOARD_HALF * 2 + 1.05, 0.84, BOARD_HALF * 2 + 1.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#3B2518',
      roughness: 0.42,
      metalness: 0.15,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.15;
    frame.receiveShadow = true;
    frame.castShadow = true;
    this.scene.add(frame);
    this.disposables.push(frameGeo, frameMat);

    // Brass inlay trim around the board perimeter
    const trimGeo = new THREE.BoxGeometry(BOARD_HALF * 2 + 0.18, 0.08, BOARD_HALF * 2 + 0.18);
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#D49B35',
      roughness: 0.34,
      metalness: 0.72,
    });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.y = BOARD_TOP_Y - 0.03;
    this.scene.add(trim);
    this.disposables.push(trimGeo, trimMat);

    // 4 Brass corner caps
    const capGeo = new THREE.BoxGeometry(0.42, 0.24, 0.42);
    const capDist = BOARD_HALF + 0.42;
    for (const [cx, cz] of [[capDist, capDist], [-capDist, capDist], [-capDist, -capDist], [capDist, -capDist]]) {
      const cap = new THREE.Mesh(capGeo, trimMat);
      cap.position.set(cx, 0.2, cz);
      cap.castShadow = true;
      this.scene.add(cap);
    }
    this.disposables.push(capGeo);

    // Center East Sea courtyard plane
    const centerGeo = new THREE.PlaneGeometry(INNER_SPAN + 0.02, INNER_SPAN + 0.02);
    const centerTex = createCenterCourtTexture(this.maxAnisotropy);
    const centerMat = new THREE.MeshStandardMaterial({
      map: centerTex,
      roughness: 0.46,
      metalness: 0.18,
    });
    const centerMesh = new THREE.Mesh(centerGeo, centerMat);
    centerMesh.rotation.x = -Math.PI / 2;
    centerMesh.position.y = BOARD_TOP_Y + 0.008;
    centerMesh.receiveShadow = true;
    this.scene.add(centerMesh);
    this.disposables.push(centerGeo, centerMat, centerTex);

    // 40 Perimeter Tiles
    for (const tile of VIETNAM_TILES) {
      const tf = getTileTransform(tile.index);
      const tex = createTileTexture(tile, null, false, this.maxAnisotropy);
      const geo = new THREE.PlaneGeometry(tf.width - 0.03, tf.depth - 0.03);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.72,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = tf.rotY;
      mesh.position.set(tf.x, BOARD_TOP_Y + 0.015, tf.z);
      mesh.receiveShadow = true;
      mesh.userData.tileIndex = tile.index;
      this.scene.add(mesh);
      this.tilePickMeshes.push(mesh);
      this.disposables.push(geo, mat);

      // Houses / hotel container anchored on the color band edge
      const housesGroup = new THREE.Group();
      housesGroup.position.set(tf.x, BOARD_TOP_Y + 0.02, tf.z);
      housesGroup.rotation.y = tf.rotY;
      this.scene.add(housesGroup);

      // Thin 3D owner indicator strip at the outer edge
      const barGeo = new THREE.BoxGeometry(tf.width - 0.08, 0.045, 0.14);
      const barMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.4, metalness: 0.2 });
      const ownerBar = new THREE.Mesh(barGeo, barMat);
      ownerBar.position.set(0, 0.025, tf.depth / 2 - 0.1);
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
        lastHouses: 0,
        currentTex: tex,
      });
    }
  }

  private createPawn(slot: PlayerSlot, colorHex: string): PawnRuntime {
    const group = new THREE.Group();
    const pedGeo = new THREE.CylinderGeometry(0.36, 0.42, 0.1, 24);
    const pedMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.35,
      metalness: 0.38,
    });
    const pedestal = new THREE.Mesh(pedGeo, pedMat);
    pedestal.position.y = 0.05;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);
    this.disposables.push(pedGeo, pedMat);

    const haloGeo = new THREE.RingGeometry(0.46, 0.56, 32);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: PLAYER_HALO_COLORS[slot],
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const turnHalo = new THREE.Mesh(haloGeo, haloMat);
    turnHalo.position.y = 0.03;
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
      pedestal,
      turnHalo,
      rig: null,
      appearance: null,
      loadingKey: '',
      tileIndex: 0,
      inJail: false,
      hopActive: false,
      cheerUntil: 0,
      timeline: null,
    };
  }

  private seatedSlots: Record<PlayerSlot, boolean> = { P1: false, P2: false, P3: false, P4: false };

  public syncCharacters(seats: Record<PlayerSlot, GameSeatInfo | null>) {
    for (const slot of ALL_PLAYER_SLOTS) {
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
    const loadKey = `${appearance.bodyToneCode}:${appearance.headgearCode}:${appearance.outfitCode}:${appearance.accessoryCode}:${appearance.auraCode}`;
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
          disposeCharacterRig(pawn.rig.root);
        }
        pawn.rigHolder.add(rig.root);
        pawn.rig = rig;
      })
      .catch(() => {
        // Keep colored pedestal visible if GLB load fails
      });
  }

  public syncState(state: MonopolyPublicState, activeTurn: PlayerSlot | null) {
    this.activeTurn = activeTurn;

    // Update dice
    if (this.lastRollSeq === -1) {
      this.diceRig.setImmediate(state.dice[0], state.dice[1]);
      this.lastRollSeq = state.rollSeq;
    } else if (state.rollSeq > this.lastRollSeq) {
      this.diceRig.rollTo(state.dice[0], state.dice[1], this.reducedMotion);
      this.lastRollSeq = state.rollSeq;
    }

    // Update tiles: owner, mortgaged texture, and 3D buildings
    for (let i = 0; i < 40; i++) {
      const tr = this.tiles[i];
      const owner = state.owners[i];
      const mortgaged = state.mortgaged[i];
      const houseCount = state.houses[i];

      if (tr.lastOwner !== owner || tr.lastMortgaged !== mortgaged) {
        const nextTex = createTileTexture(VIETNAM_TILES[i], owner, mortgaged, this.maxAnisotropy);
        if (tr.currentTex) tr.currentTex.dispose();
        tr.currentTex = nextTex;
        tr.mesh.material.map = nextTex;
        tr.mesh.material.needsUpdate = true;

        tr.ownerBar.visible = Boolean(owner);
        if (owner) {
          tr.ownerBar.material.color.set(PLAYER_COLORS[owner]);
        }
        tr.lastOwner = owner;
        tr.lastMortgaged = mortgaged;
      }

      if (tr.lastHouses !== houseCount) {
        this.rebuildTileBuildings(tr, houseCount, houseCount > tr.lastHouses && !this.reducedMotion);
        tr.lastHouses = houseCount;
      }
    }

    // Update visibility & positions for all active pawns in turnOrder
    const activeOrder = state.turnOrder;
    const occupantsByTile = new Map<number, PlayerSlot[]>();
    for (const slot of ALL_PLAYER_SLOTS) {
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

    const occupantsOf = (tileIndex: number): PlayerSlot[] => occupantsByTile.get(tileIndex) ?? [];

    if (this.lastMoveSeq === -1) {
      this.lastMoveSeq = state.lastMove?.seq ?? 0;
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
        movingPawn.cheerUntil = performance.now() + 2000;
      }

      if (!movingState.eliminated) {
        if (move.sentToJail || this.reducedMotion || move.from === move.to) {
          this.placePawnAtTile(movingPawn, move.to, occupantsOf(move.to), movingPawn.inJail);
        } else {
          const steps = move.reason === 'CARD_BACK'
            ? -(((move.from - move.to) + 40) % 40)
            : (((move.to - move.from) + 40) % 40);
          this.animatePawnPath(movingPawn, move.from, steps, occupantsOf(move.to), movingPawn.inJail);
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
    this.pawns[slot].cheerUntil = performance.now() + 2200;
  }

  public setSelectedTile(tileIndex: number | null) {
    if (tileIndex === null) {
      this.selectedHighlight.visible = false;
      return;
    }
    const tf = getTileTransform(tileIndex);
    this.selectedHighlight.scale.set(tf.width + 0.04, tf.depth + 0.04, 1);
    this.selectedHighlight.rotation.z = tf.rotY;
    this.selectedHighlight.position.set(tf.x, BOARD_TOP_Y + 0.036, tf.z);
    this.selectedHighlight.visible = true;
  }

  public setCameraMode(mode: MonopolyCameraMode) {
    this.cameraMode = mode;
    if (mode === 'overview') {
      gsap.to(this.camera.position, {
        x: 11.5,
        y: 13.8,
        z: 13.8,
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
        y: 22.5,
        z: 4.5,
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
    // Remove existing house/hotel meshes (preserve ownerBar at index 0)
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
        gsap.from(hotel.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.42, ease: 'back.out(1.7)' });
      }
      return;
    }

    const roofColor = VIETNAM_TILES[tr.index].groupColor;
    const spacing = 0.24;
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

  private placePawnAtTile(pawn: PawnRuntime, tileIndex: number, occupants: PlayerSlot[], inJail: boolean) {
    if (pawn.timeline) {
      pawn.timeline.kill();
      pawn.timeline = null;
    }
    pawn.hopActive = false;
    pawn.tileIndex = tileIndex;
    pawn.inJail = inJail;
    const pos = getPawnTargetPosition(tileIndex, pawn.slot, occupants, inJail);
    pawn.group.position.set(pos.x, BOARD_TOP_Y + 0.018, pos.z);
    pawn.rigHolder.rotation.y = getPawnTravelYaw(tileIndex);
  }

  private animatePawnPath(
    pawn: PawnRuntime,
    from: number,
    signedSteps: number,
    occupantsAtEnd: PlayerSlot[],
    inJailAtEnd: boolean,
  ) {
    if (pawn.timeline) {
      pawn.timeline.kill();
    }
    const dir = signedSteps >= 0 ? 1 : -1;
    const count = Math.min(Math.abs(signedSteps), 16);
    const tl = gsap.timeline({
      onComplete: () => {
        pawn.hopActive = false;
        pawn.timeline = null;
        this.placePawnAtTile(pawn, ((from + signedSteps) % 40 + 40) % 40, occupantsAtEnd, inJailAtEnd);
      },
    });
    pawn.timeline = tl;
    pawn.hopActive = true;

    const baseY = BOARD_TOP_Y + 0.018;
    const stepDur = count > 8 ? 0.13 : 0.18;

    for (let s = 1; s <= count; s++) {
      const targetTile = ((from + s * dir) % 40 + 40) % 40;
      const isLast = s === count;
      const dest = getPawnTargetPosition(targetTile, pawn.slot, isLast ? occupantsAtEnd : [pawn.slot], isLast ? inJailAtEnd : false);
      const yaw = getPawnTravelYaw(targetTile);

      tl.to(pawn.rigHolder.rotation, { y: yaw, duration: 0.07, ease: 'power1.out' }, (s - 1) * stepDur);
      tl.to(pawn.group.position, { x: dest.x, z: dest.z, duration: stepDur, ease: 'power1.inOut' }, (s - 1) * stepDur);
      tl.to(pawn.group.position, { y: baseY + 0.62, duration: stepDur * 0.5, ease: 'power2.out' }, (s - 1) * stepDur);
      tl.to(pawn.group.position, { y: baseY, duration: stepDur * 0.5, ease: 'power2.in' }, (s - 1) * stepDur + stepDur * 0.5);
    }
    pawn.tileIndex = ((from + signedSteps) % 40 + 40) % 40;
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
      this.renderer.domElement.style.cursor = tileIdx !== null ? 'pointer' : 'grab';
      if (tileIdx === null) {
        this.hoverHighlight.visible = false;
      } else {
        const tf = getTileTransform(tileIdx);
        this.hoverHighlight.scale.set(tf.width + 0.02, tf.depth + 0.02, 1);
        this.hoverHighlight.rotation.z = tf.rotY;
        this.hoverHighlight.position.set(tf.x, BOARD_TOP_Y + 0.032, tf.z);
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
        this.onSelectTile(tileIdx);
      }
    }
  };

  private handlePointerLeave = () => {
    this.hoveredTile = null;
    this.hoverHighlight.visible = false;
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

    // Animate all visible /character rigs with real GLB clips
    ALL_PLAYER_SLOTS.forEach((slot, idx) => {
      const pawn = this.pawns[slot];
      const isTurn = this.activeTurn === slot;
      pawn.turnHalo.visible = isTurn && pawn.group.visible;
      if (pawn.turnHalo.visible && !this.reducedMotion) {
        const s = 1 + Math.sin(elapsed * 4.2) * 0.08;
        pawn.turnHalo.scale.set(s, s, 1);
      }
      if (pawn.rig && pawn.group.visible) {
        const clip = now < pawn.cheerUntil
          ? 'Cheer'
          : pawn.inJail
            ? 'Sit_Floor_Idle'
            : 'Idle';
        applyBoardCharacterPose(pawn.rig, clip, elapsed + idx * 0.35, this.reducedMotion);
      }
    });

    // Smooth camera follow when active
    if (this.cameraMode === 'follow' && this.activeTurn) {
      const targetPawn = this.pawns[this.activeTurn];
      const p = targetPawn.group.position;
      this.controls.target.lerp(new THREE.Vector3(p.x, 0.75, p.z), 0.06);
      const desiredCam = new THREE.Vector3(p.x * 1.45 + 3.2, 7.6, p.z * 1.45 + 4.8);
      this.camera.position.lerp(desiredCam, 0.04);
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

    for (const slot of ALL_PLAYER_SLOTS) {
      const pawn = this.pawns[slot];
      pawn.timeline?.kill();
      if (pawn.rig) {
        disposeCharacterRig(pawn.rig.root);
      }
    }

    for (const tr of this.tiles) {
      tr.currentTex?.dispose();
    }

    this.diceRig.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    canvas.remove();
  }
}
