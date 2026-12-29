import * as THREE from 'three';

type RotatingAccent = {
  obj: THREE.Object3D;
  speedY: number;
  speedZ: number;
};

type SwayingProp = {
  obj: THREE.Object3D;
  baseRotZ: number;
  amp: number;
  speed: number;
  phase: number;
};

type FlickerLight = {
  mat: THREE.MeshBasicMaterial;
  baseOpacity: number;
  phase: number;
};

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function buildStageFloorTextures(stageKey: string): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  const c = makeCanvas(512, 512);
  const rc = makeCanvas(512, 512);
  if (!c || !rc) return { map: null, roughnessMap: null };

  const ctx = c.getContext('2d');
  const rctx = rc.getContext('2d');
  if (!ctx || !rctx) return { map: null, roughnessMap: null };

  // Default matte roughness base
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, 512, 512);

  if (stageKey === 'autumn') {
    // Rich cedar wood planks + grain + fallen maple leaves
    ctx.fillStyle = '#6f4628';
    ctx.fillRect(0, 0, 512, 512);
    const plankH = 64;
    for (let row = 0; row < 8; row++) {
      const y = row * plankH;
      const shade = 92 + ((row * 19) % 24);
      ctx.fillStyle = `rgb(${shade + 16}, ${Math.round(shade * 0.65)}, ${Math.round(shade * 0.36)})`;
      ctx.fillRect(0, y + 2, 512, plankH - 3);
      ctx.strokeStyle = 'rgba(42, 22, 10, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();

      // Wood grain streaks
      ctx.strokeStyle = 'rgba(58, 30, 14, 0.16)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = y + 10 + g * 8;
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(170, gy + ((g % 2) ? 4 : -4), 340, gy - ((g % 2) ? 3 : -3), 512, gy);
        ctx.stroke();
      }
      // Vertical joint seam
      const seamX = (row % 2 === 0 ? 180 : 340);
      ctx.strokeStyle = 'rgba(32, 16, 8, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(seamX, y);
      ctx.lineTo(seamX, y + plankH);
      ctx.stroke();
      rctx.fillStyle = row % 2 === 0 ? '#b8b8b8' : '#cfcfcf';
      rctx.fillRect(0, y + 2, 512, plankH - 3);
    }
    // Scattered maple leaves
    const leafColors = ['#dc2626', '#ea580c', '#f59e0b', '#b91c1c'];
    for (let i = 0; i < 34; i++) {
      ctx.save();
      ctx.translate((i * 137) % 490 + 11, (i * 97) % 490 + 11);
      ctx.rotate((i * 0.7) % Math.PI);
      ctx.fillStyle = leafColors[i % leafColors.length];
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8 + (i % 4), 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (stageKey === 'sakura') {
    // Plum-grey stone flagstones with moss seams + pink fallen petals
    ctx.fillStyle = '#4e3c4a';
    ctx.fillRect(0, 0, 512, 512);
    const tileW = 128;
    const tileH = 128;
    for (let ry = 0; ry < 4; ry++) {
      for (let cx = 0; cx < 4; cx++) {
        const ox = ry % 2 === 0 ? 0 : 64;
        const x = (cx * tileW + ox) % 512;
        const y = ry * tileH;
        const v = 114 + ((ry * 7 + cx * 13) % 24);
        ctx.fillStyle = `rgb(${v + 12}, ${v - 10}, ${v + 8})`;
        ctx.fillRect(x + 4, y + 4, tileW - 8, tileH - 8);
        ctx.strokeStyle = 'rgba(255, 228, 240, 0.14)';
        ctx.strokeRect(x + 6, y + 6, tileW - 12, tileH - 12);
        rctx.fillStyle = ((ry + cx) % 2 === 0) ? '#bdbdbd' : '#dadada';
        rctx.fillRect(x + 4, y + 4, tileW - 8, tileH - 8);
      }
    }
    // Fallen sakura petals
    for (let i = 0; i < 42; i++) {
      ctx.save();
      ctx.translate((i * 113) % 500 + 6, (i * 79) % 500 + 6);
      ctx.rotate(i * 0.9);
      ctx.fillStyle = i % 3 === 0 ? '#fce7f3' : '#f9a8d4';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (stageKey === 'sunset') {
    // Wind-rippled golden beach sand with warm amber highlight band
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#9e6b43');
    grad.addColorStop(0.5, '#b67d4f');
    grad.addColorStop(1, '#815232');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 12; y < 512; y += 22) {
      ctx.strokeStyle = 'rgba(254, 215, 170, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(160, y + 8, 350, y - 8, 512, y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(92, 48, 24, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, y + 4);
      ctx.bezierCurveTo(160, y + 12, 350, y - 4, 512, y + 4);
      ctx.stroke();
    }
    rctx.fillStyle = '#e4e4e4';
    rctx.fillRect(0, 0, 512, 512);
  } else if (stageKey === 'space') {
    // Sleek orbital alloy deck panels with hex/grid seams & glowing cyan strips
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#888888';
    rctx.fillRect(0, 0, 512, 512);
    const step = 128;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        ctx.fillStyle = '#28354d';
        ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 6, y + 6, step - 12, step - 12);
        rctx.fillStyle = '#585858';
        rctx.fillRect(x + 4, y + 4, step - 8, step - 8);
        // Inner tech cross
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.beginPath();
        ctx.moveTo(x + 18, y + step / 2);
        ctx.lineTo(x + step - 18, y + step / 2);
        ctx.stroke();
      }
    }
    // Center energy lane
    ctx.fillStyle = 'rgba(99, 102, 241, 0.35)';
    ctx.fillRect(0, 246, 512, 20);
    ctx.fillStyle = '#a5b4fc';
    ctx.fillRect(0, 253, 512, 6);
  } else {
    // Rainy midnight asphalt with painted road line & glossy puddles
    ctx.fillStyle = '#232c3b';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 53) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(gx, gy, 3, 3);
    }
    // Subtle street lane stripe
    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    for (let x = 16; x < 512; x += 96) {
      ctx.fillRect(x, 248, 52, 12);
    }
    // Low-roughness wet puddles catching neon rim light
    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, 512, 512);
    const puddles = [
      { x: 110, y: 140, rx: 72, ry: 42 },
      { x: 350, y: 310, rx: 86, ry: 48 },
      { x: 240, y: 120, rx: 58, ry: 34 },
      { x: 420, y: 160, rx: 52, ry: 30 },
    ];
    for (const p of puddles) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0.12, 0, Math.PI * 2);
      ctx.fill();

      rctx.fillStyle = '#1c1c1c';
      rctx.beginPath();
      rctx.ellipse(p.x, p.y, p.rx, p.ry, 0.12, 0, Math.PI * 2);
      rctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 1);

  return { map, roughnessMap };
}

/**
 * Manages procedural PBR floor textures, 3D parallax stage architecture,
 * and interactive wall-bounce energy barriers for all 5 Solo Arena stages.
 */
export class StageEnvironmentController {
  readonly group = new THREE.Group();
  private floorMat: THREE.MeshStandardMaterial;
  private disposables: Array<{ dispose: () => void }> = [];
  private rotating: RotatingAccent[] = [];
  private swaying: SwayingProp[] = [];
  private flickers: FlickerLight[] = [];
  private wallMeshes: Record<'left' | 'right', { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; flash: number }>;
  private activeKey = '';

  constructor(scene: THREE.Scene, floorMat: THREE.MeshStandardMaterial) {
    this.floorMat = floorMat;
    scene.add(this.group);

    // Persistent interactive boundary energy barrier planes at x = ±6.65
    const wallGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const makeWall = (side: -1 | 1, colorHex: string) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(wallGeo, mat);
      mesh.position.set(side * 6.55, 1.85, 0);
      mesh.rotation.y = side * Math.PI * 0.5;
      scene.add(mesh);
      return { mesh, mat, flash: 0 };
    };
    this.wallMeshes = {
      left: makeWall(-1, '#60a5fa'),
      right: makeWall(1, '#fb7185'),
    };
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposables.push(m);
    return m;
  }

  flashWall(side: -1 | 1, colorHex?: string) {
    const entry = side < 0 ? this.wallMeshes.left : this.wallMeshes.right;
    if (colorHex) entry.mat.color.set(colorHex);
    entry.flash = 1.0;
  }

  applyStage(stageKey: string) {
    if (this.activeKey === stageKey) return;
    this.activeKey = stageKey;

    // Clear previous stage props & textures
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.rotating = [];
    this.swaying = [];
    this.flickers = [];

    // Apply procedural PBR floor textures
    const oldMap = this.floorMat.map;
    const oldRough = this.floorMat.roughnessMap;
    const { map, roughnessMap } = buildStageFloorTextures(stageKey);
    if (map) {
      this.floorMat.map = map;
      this.floorMat.color.set('#ffffff');
      this.floorMat.roughnessMap = roughnessMap;
      this.floorMat.roughness = stageKey === 'rainy' ? 0.58 : stageKey === 'space' ? 0.45 : 0.78;
      this.floorMat.metalness = stageKey === 'space' ? 0.42 : stageKey === 'rainy' ? 0.25 : 0.08;
      this.floorMat.needsUpdate = true;
    }
    oldMap?.dispose();
    oldRough?.dispose();

    // Build stage-specific 3D parallax architecture
    if (stageKey === 'autumn') {
      const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.75 }));
      const redMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.55 }));
      const lampMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.9 }));

      // Back wooden deck railing
      const rail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(14.8, 0.14, 0.16)), woodMat);
      rail.position.set(0, 0.72, -2.28);
      this.group.add(rail);
      const postGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.85, 0.16));
      for (let x = -6.2; x <= 6.2; x += 3.1) {
        const p = new THREE.Mesh(postGeo, woodMat);
        p.position.set(x, 0.42, -2.28);
        this.group.add(p);
      }
      // Flanking Torii-inspired lantern posts
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 12)), redMat);
        pillar.position.set(side * 6.8, 1.8, -1.6);
        this.group.add(pillar);
        const beam = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 0.18, 0.24)), redMat);
        beam.position.set(side * 6.65, 3.48, -1.6);
        this.group.add(beam);
        const lantern = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.22, 12, 10)), lampMat);
        lantern.scale.set(0.85, 1.25, 0.85);
        lantern.position.set(side * 6.18, 2.95, -1.6);
        this.group.add(lantern);
        this.swaying.push({ obj: lantern, baseRotZ: 0, amp: 0.08, speed: 1.8, phase: side > 0 ? 0.6 : 0 });
        this.flickers.push({ mat: lampMat, baseOpacity: 0.9, phase: side });
      }
    } else if (stageKey === 'sakura') {
      const stoneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 }));
      const coreMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.85 }));
      const blossomMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.68, emissive: '#db2777', emissiveIntensity: 0.14 }));
      const branchMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#3b242c', roughness: 0.86 }));

      for (const side of [-1, 1]) {
        // Stone Toro lantern
        const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.46, 0.24, 0.46)), stoneMat);
        base.position.set(side * 6.65, 0.12, -1.5);
        const col = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 8)), stoneMat);
        col.position.set(side * 6.65, 0.84, -1.5);
        const box = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32)), coreMat);
        box.position.set(side * 6.65, 1.56, -1.5);
        const roof = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.48, 0.34, 4)), stoneMat);
        roof.position.set(side * 6.65, 1.88, -1.5);
        roof.rotation.y = Math.PI / 4;
        this.group.add(base, col, box, roof);
        this.flickers.push({ mat: coreMat, baseOpacity: 0.85, phase: side * 0.7 });

        // Overhanging upper sakura blossom branch cluster
        const branch = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 2.8, 8)), branchMat);
        branch.position.set(side * 6.2, 4.1, -1.8);
        branch.rotation.z = side * 1.15;
        this.group.add(branch);

        const cluster = new THREE.Group();
        cluster.position.set(side * 5.2, 4.35, -1.5);
        for (let i = 0; i < 4; i++) {
          const puff = new THREE.Mesh(this.trackGeo(new THREE.DodecahedronGeometry(0.55 - i * 0.08, 1)), blossomMat);
          puff.position.set(-side * i * 0.42, (i % 2) * 0.24, (i - 1.5) * 0.18);
          cluster.add(puff);
        }
        this.group.add(cluster);
        this.swaying.push({ obj: cluster, baseRotZ: 0, amp: 0.04, speed: 1.4, phase: side * 1.2 });
      }
    } else if (stageKey === 'sunset') {
      const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.82 }));
      const flameMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.92 }));
      const waterMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.26 }));

      const waterStrip = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(34, 6)), waterMat);
      waterStrip.rotation.x = -Math.PI / 2;
      waterStrip.position.set(0, -0.45, -5.2);
      this.group.add(waterStrip);

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 10)), woodMat);
        post.position.set(side * 6.75, 1.1, -1.4);
        const bowl = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.28, 0.16, 0.22, 12)), woodMat);
        bowl.position.set(side * 6.75, 2.24, -1.4);
        const flame = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.2, 0.52, 8)), flameMat);
        flame.position.set(side * 6.75, 2.6, -1.4);
        this.group.add(post, bowl, flame);
        this.flickers.push({ mat: flameMat, baseOpacity: 0.92, phase: side * 1.1 });
        this.swaying.push({ obj: flame, baseRotZ: 0, amp: 0.1, speed: 5.5, phase: side });
      }
    } else if (stageKey === 'space') {
      const metalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.28 }));
      const glowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#818cf8', transparent: true, opacity: 0.88 }));
      const stripMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8' }));

      const backStrip = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(15.2, 0.08, 0.1)), stripMat);
      backStrip.position.set(0, 0.04, -2.35);
      this.group.add(backStrip);

      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 3.2, 0.34)), metalMat);
        pylon.position.set(side * 6.8, 1.55, -1.5);
        pylon.rotation.z = side * -0.1;
        this.group.add(pylon);

        const holoRing = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.46, 0.045, 8, 24)), glowMat);
        holoRing.position.set(side * 6.55, 3.15, -1.5);
        this.group.add(holoRing);
        this.rotating.push({ obj: holoRing, speedY: side * 1.1, speedZ: side * 0.45 });
      }
    } else {
      // Rainy neon night street
      const poleMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.35 }));
      const neonLeft = this.trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9 }));
      const neonRight = this.trackMat(new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.9 }));

      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.1, 4.1, 10)), poleMat);
        pole.position.set(side * 6.8, 2.05, -1.6);
        const arm = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.85, 0.08, 0.08)), poleMat);
        arm.position.set(side * 6.42, 4.02, -1.6);
        const bulbMat = side < 0 ? neonLeft : neonRight;
        const globe = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.22, 14, 12)), bulbMat);
        globe.position.set(side * 6.08, 3.84, -1.6);
        this.group.add(pole, arm, globe);
        this.flickers.push({ mat: bulbMat, baseOpacity: 0.9, phase: side });
      }
    }
  }

  update(dt: number, t: number) {
    for (const r of this.rotating) {
      r.obj.rotation.y += r.speedY * dt;
      r.obj.rotation.z += r.speedZ * dt;
    }
    for (const s of this.swaying) {
      s.obj.rotation.z = s.baseRotZ + Math.sin(t * s.speed + s.phase) * s.amp;
    }
    for (const f of this.flickers) {
      f.mat.opacity = f.baseOpacity * (0.86 + Math.sin(t * 7.2 + f.phase) * 0.14);
    }
    for (const key of ['left', 'right'] as const) {
      const w = this.wallMeshes[key];
      if (w.flash > 0.01) {
        w.flash = Math.max(0, w.flash - dt * 3.2);
        w.mat.opacity = w.flash * 0.62;
      } else {
        w.mat.opacity = 0;
      }
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.floorMat.map?.dispose();
    this.floorMat.roughnessMap?.dispose();
    for (const key of ['left', 'right'] as const) {
      const w = this.wallMeshes[key];
      w.mesh.parent?.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.mat.dispose();
    }
  }
}
