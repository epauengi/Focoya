import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
import { ALL_PLAYER_SLOTS, type GameSeatInfo, type PlayerSlot } from '../../engine/gameTypes';
import type { WerewolfPhase, WerewolfPublicState } from './werewolfTypes';

export type ProjectedAnchor = {
  slot: PlayerSlot;
  x: number;
  y: number;
  visible: boolean;
};

type SeatNode = {
  slot: PlayerSlot;
  holder: THREE.Group;
  rigHolder: THREE.Group;
  halo: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  pickMesh: THREE.Mesh;
  rig: CharacterRig | null;
  appearance: CharacterAppearance | null;
  loadingKey: string;
  alive: boolean;
  cheerUntil: number;
};

const FALLBACK_BY_SLOT: Record<PlayerSlot, CharacterAppearance> = {
  P1: makePresetAppearance('skin_doraemon'),
  P2: makePresetAppearance('skin_chiikawa'),
  P3: makePresetAppearance('skin_shizuka'),
  P4: makePresetAppearance('skin_santa'),
  P5: makePresetAppearance('skin_sakura'),
  P6: makePresetAppearance('skin_witch'),
};

const LIGHTING_PRESETS: Record<
  'NIGHT' | 'DAWN' | 'DAY' | 'HUNTER',
  { bg: string; fog: string; hemiSky: string; hemiInt: number; sunCol: string; sunInt: number; fireInt: number }
> = {
  NIGHT: { bg: '#0c1328', fog: '#0c1328', hemiSky: '#7c94cf', hemiInt: 0.72, sunCol: '#9bb8ff', sunInt: 1.05, fireInt: 5.5 },
  DAWN: { bg: '#2c1e34', fog: '#2c1e34', hemiSky: '#fbbf77', hemiInt: 0.9, sunCol: '#fb923c', sunInt: 1.65, fireInt: 3.5 },
  DAY: { bg: '#1e324d', fog: '#1e324d', hemiSky: '#e0f2fe', hemiInt: 1.15, sunCol: '#fff4dc', sunInt: 2.05, fireInt: 2.0 },
  HUNTER: { bg: '#271222', fog: '#271222', hemiSky: '#fca5a5', hemiInt: 0.75, sunCol: '#f87171', sunInt: 1.6, fireInt: 4.5 },
};

export class WerewolfSceneController {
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

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fireLight: THREE.PointLight;
  private flameGroup: THREE.Group;
  private embers: THREE.Points;
  private emberBaseY: Float32Array;
  private bgColor = new THREE.Color('#0c1328');
  private targetBgColor = new THREE.Color('#0c1328');
  private fog: THREE.Fog;

  private seats: Record<PlayerSlot, SeatNode>;
  private pickMeshes: THREE.Object3D[] = [];
  private activeOrder: PlayerSlot[] = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
  private phase: WerewolfPhase = 'NIGHT';
  private hoveredSlot: PlayerSlot | null = null;
  private selectedSlot: PlayerSlot | null = null;
  private hunterSlot: PlayerSlot | null = null;
  private mySlot: PlayerSlot | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerDown = { x: 0, y: 0 };
  private disposed = false;
  private rafId = 0;
  private startTime = performance.now();
  private lastAnchorEmit = 0;
  private onSelectPlayer: (slot: PlayerSlot) => void;
  private onProjectAnchors: (anchors: ProjectedAnchor[]) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onSelectPlayer: (slot: PlayerSlot) => void;
      onProjectAnchors: (anchors: ProjectedAnchor[]) => void;
    },
  ) {
    this.container = container;
    this.onSelectPlayer = callbacks.onSelectPlayer;
    this.onProjectAnchors = callbacks.onProjectAnchors;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = this.bgColor;
    this.fog = new THREE.Fog('#0c1328', 16, 36);
    this.scene.fog = this.fog;

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(this.roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 70);
    this.camera.position.set(0, 6.4, 13.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 19;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.target.set(0, 0.9, 0);

    // Dynamic lighting rigs
    this.hemiLight = new THREE.HemisphereLight('#7c94cf', '#141a29', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#9bb8ff', 1.05);
    this.sunLight.position.set(6, 12, -8);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -8;
    this.sunLight.shadow.camera.right = 8;
    this.sunLight.shadow.camera.top = 8;
    this.sunLight.shadow.camera.bottom = -8;
    this.scene.add(this.sunLight);

    this.fireLight = new THREE.PointLight('#ff8c3a', 5.5, 14, 1.3);
    this.fireLight.position.set(0, 0.95, 0);
    this.scene.add(this.fireLight);

    this.buildVillageClearing();
    const { flameGroup, embers, baseY } = this.buildCampfire();
    this.flameGroup = flameGroup;
    this.embers = embers;
    this.emberBaseY = baseY;

    // 6 seat nodes arranged dynamically around the campfire
    this.seats = {} as Record<PlayerSlot, SeatNode>;
    for (const slot of ALL_PLAYER_SLOTS) {
      const holder = new THREE.Group();
      holder.visible = false;
      this.scene.add(holder);

      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.78, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: '#2b3446', roughness: 0.78, metalness: 0.08 }),
      );
      ped.position.y = 0.04;
      ped.receiveShadow = true;
      ped.castShadow = true;
      holder.add(ped);

      const haloMat = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 32), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.17;
      holder.add(halo);

      const rigHolder = new THREE.Group();
      rigHolder.position.y = 0.16;
      rigHolder.scale.setScalar(0.95);
      holder.add(rigHolder);

      const pickMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.7, 2.2, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      pickMesh.position.y = 1.1;
      pickMesh.userData = { slot };
      holder.add(pickMesh);
      this.pickMeshes.push(pickMesh);

      this.seats[slot] = {
        slot,
        holder,
        rigHolder,
        halo,
        haloMat,
        pickMesh,
        rig: null,
        appearance: null,
        loadingKey: '',
        alive: true,
        cheerUntil: 0,
      };
    }
    this.layoutCircle(this.activeOrder);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.animate();
  }

  private buildVillageClearing() {
    // Mossy forest clearing ground
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 18, 0.4, 48),
      new THREE.MeshStandardMaterial({ color: '#1b2926', roughness: 0.92, metalness: 0.04 }),
    );
    ground.position.y = -0.22;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Cobblestone circle around campfire
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(5.1, 5.4, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: '#273242', roughness: 0.85, metalness: 0.05 }),
    );
    plaza.position.y = -0.02;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Low-poly pine trees ringing the clearing
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b2518', roughness: 0.95 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: '#1a3830', roughness: 0.88 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: '#204538', roughness: 0.86 });
    const treeCount = 14;
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + (i % 2) * 0.14;
      const dist = 7.4 + (i % 3) * 1.1;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      // Leave camera sightline slightly clear in front
      if (tz > 5.8 && Math.abs(tx) < 3.6) continue;

      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const scale = 0.85 + (i % 4) * 0.16;
      tree.scale.setScalar(scale);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.5, 8), trunkMat);
      trunk.position.y = 0.75;
      trunk.castShadow = true;
      tree.add(trunk);

      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 7), leafMat1);
      c1.position.y = 2.0;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.8, 7), leafMat2);
      c2.position.y = 3.1;
      c2.castShadow = true;
      tree.add(c1, c2);
      this.scene.add(tree);
    }

    // Glowing Full Moon behind the village
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
    );
    moon.position.set(-7.5, 9.2, -21);
    this.scene.add(moon);
  }

  private buildCampfire() {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stoneMat);
      st.position.set(Math.cos(ang) * 0.78, 0.12, Math.sin(ang) * 0.78);
      st.scale.set(1.1, 0.65, 1);
      st.castShadow = true;
      this.scene.add(st);
    }

    const logMat = new THREE.MeshStandardMaterial({ color: '#4a2e1a', roughness: 0.92 });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 8), logMat);
      log.position.y = 0.16;
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.castShadow = true;
      this.scene.add(log);
    }

    const flameGroup = new THREE.Group();
    flameGroup.position.y = 0.22;
    const fOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.05, 8),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.88 }),
    );
    fOuter.position.y = 0.45;
    const fInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.68, 8),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 }),
    );
    fInner.position.y = 0.34;
    flameGroup.add(fOuter, fInner);
    this.scene.add(flameGroup);

    // Rising glowing embers
    const count = 26;
    const pos = new Float32Array(count * 3);
    const baseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.7;
      pos[i * 3 + 1] = 0.3 + Math.random() * 2.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
      baseY[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const embers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#fdba74', size: 0.085, transparent: true, opacity: 0.85 }),
    );
    this.scene.add(embers);
    return { flameGroup, embers, baseY };
  }

  private layoutCircle(order: PlayerSlot[]) {
    const count = order.length;
    const radius = count >= 6 ? 3.85 : 3.45;
    ALL_PLAYER_SLOTS.forEach((slot) => {
      this.seats[slot].holder.visible = false;
    });
    order.forEach((slot, idx) => {
      const ang = Math.PI * 0.5 + ((idx + 0.5) / count) * Math.PI * 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      const node = this.seats[slot];
      node.holder.visible = true;
      node.holder.position.set(x, 0, z);
      node.rigHolder.lookAt(0, 0.16, 0);
    });
  }

  public syncCharacters(seats: Record<PlayerSlot, GameSeatInfo | null>) {
    for (const slot of ALL_PLAYER_SLOTS) {
      const info = seats[slot];
      const node = this.seats[slot];
      const app = decodeCharacterAvatarKey(info?.avatarKey) ?? FALLBACK_BY_SLOT[slot];
      this.ensureRig(node, app);
    }
  }

  private ensureRig(node: SeatNode, app: CharacterAppearance) {
    if (node.appearance && sameAppearance(node.appearance, app)) return;
    const key = encodeCharacterAvatarKey(app);
    if (node.loadingKey === key) return;
    node.loadingKey = key;
    node.appearance = app;

    loadCharacter(app)
      .then((assets) => {
        if (this.disposed || node.loadingKey !== key) return;
        const rig = buildCharacterRig(app, assets);
        rig.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) obj.castShadow = true;
        });
        if (node.rig) {
          node.rigHolder.remove(node.rig.root);
          disposeCharacterRig(node.rig);
        }
        node.rig = rig;
        node.rigHolder.add(rig.root);
      })
      .catch(() => {
        // Keep stone pedestal visible if GLB fails
      });
  }

  public syncState(state: WerewolfPublicState, mySlot: PlayerSlot | null, selectedSlot: PlayerSlot | null) {
    this.mySlot = mySlot;
    this.selectedSlot = selectedSlot;
    this.hunterSlot = state.hunterSlot;
    this.phase = state.phase;

    if (state.turnOrder.join(',') !== this.activeOrder.join(',')) {
      this.activeOrder = [...state.turnOrder];
      this.layoutCircle(this.activeOrder);
    }

    for (const slot of state.turnOrder) {
      const node = this.seats[slot];
      const pState = state.players[slot];
      node.alive = pState ? pState.alive : true;
      if (state.phase === 'FINISHED' && node.alive) {
        node.cheerUntil = performance.now() + 4000;
      }
    }
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDown = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    const slot = hits.length > 0 ? (hits[0].object.userData.slot as PlayerSlot) : null;
    this.hoveredSlot = slot && this.activeOrder.includes(slot) ? slot : null;
    this.renderer.domElement.style.cursor = this.hoveredSlot ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > 8) return;
    if (this.hoveredSlot) {
      this.onSelectPlayer(this.hoveredSlot);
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

    // Smooth atmospheric lighting shift based on phase
    const presetKey = this.phase === 'NIGHT'
      ? 'NIGHT'
      : this.phase === 'DAWN'
        ? 'DAWN'
        : this.phase === 'HUNTER_SHOT'
          ? 'HUNTER'
          : 'DAY';
    const preset = LIGHTING_PRESETS[presetKey];
    this.targetBgColor.set(preset.bg);
    this.bgColor.lerp(this.targetBgColor, 0.04);
    this.fog.color.copy(this.bgColor);
    this.hemiLight.intensity += (preset.hemiInt - this.hemiLight.intensity) * 0.04;
    this.sunLight.intensity += (preset.sunInt - this.sunLight.intensity) * 0.04;
    const flicker = this.reducedMotion ? 1 : 0.92 + Math.sin(t * 11) * 0.06 + Math.sin(t * 19) * 0.04;
    this.fireLight.intensity += (preset.fireInt * flicker - this.fireLight.intensity) * 0.14;

    if (!this.reducedMotion) {
      this.flameGroup.scale.set(
        0.95 + Math.sin(t * 13) * 0.08,
        0.9 + Math.sin(t * 16) * 0.14,
        0.95 + Math.cos(t * 12) * 0.08,
      );
      const attr = this.embers.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.emberBaseY.length; i++) {
        const y = ((this.emberBaseY[i] + t * 0.28) % 1) * 2.5 + 0.28;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // Characters & halos
    this.activeOrder.forEach((slot, idx) => {
      const node = this.seats[slot];
      const isSelected = this.selectedSlot === slot;
      const isHovered = this.hoveredSlot === slot;
      const isHunter = this.phase === 'HUNTER_SHOT' && this.hunterSlot === slot;
      const isMe = this.mySlot === slot;

      if (!node.alive) {
        node.haloMat.color.set('#64748b');
        node.haloMat.opacity = 0.2;
        node.rigHolder.position.y = -0.02;
        node.rigHolder.rotation.z = 0.08;
      } else if (isHunter) {
        node.haloMat.color.set('#ef4444');
        node.haloMat.opacity = 0.85 + Math.sin(t * 7) * 0.15;
        node.rigHolder.position.y = 0.16;
        node.rigHolder.rotation.z = 0;
      } else if (isSelected) {
        node.haloMat.color.set('#fbbf24');
        node.haloMat.opacity = 0.92;
        node.rigHolder.position.y = 0.16;
        node.rigHolder.rotation.z = 0;
      } else if (isHovered) {
        node.haloMat.color.set('#e2e8f0');
        node.haloMat.opacity = 0.72;
        node.rigHolder.position.y = 0.16;
        node.rigHolder.rotation.z = 0;
      } else if (isMe) {
        node.haloMat.color.set('#38bdf8');
        node.haloMat.opacity = 0.62;
        node.rigHolder.position.y = 0.16;
        node.rigHolder.rotation.z = 0;
      } else {
        node.haloMat.color.set('#94a3b8');
        node.haloMat.opacity = 0.28;
        node.rigHolder.position.y = 0.16;
        node.rigHolder.rotation.z = 0;
      }

      if (node.rig) {
        const clip = now < node.cheerUntil ? 'Cheer' : node.alive ? 'Idle' : 'Sit_Floor_Idle';
        applyBoardCharacterPose(node.rig, clip, t + idx * 0.45, this.reducedMotion);
      }
    });

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // Project 2D screen coordinates above each character head (~15fps throttled)
    if (now - this.lastAnchorEmit > 60) {
      this.lastAnchorEmit = now;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      const v = new THREE.Vector3();
      const anchors: ProjectedAnchor[] = this.activeOrder.map((slot) => {
        const node = this.seats[slot];
        v.set(node.holder.position.x, node.alive ? 2.52 : 1.98, node.holder.position.z);
        v.project(this.camera);
        return {
          slot,
          x: (v.x * 0.5 + 0.5) * w,
          y: (-v.y * 0.5 + 0.5) * h,
          visible: v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05,
        };
      });
      this.onProjectAnchors(anchors);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    ALL_PLAYER_SLOTS.forEach((s) => {
      if (this.seats[s].rig) disposeCharacterRig(this.seats[s].rig);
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
  }
}
