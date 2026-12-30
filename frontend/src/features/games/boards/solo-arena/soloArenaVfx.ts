import * as THREE from 'three';
import type { SignatureVfxFlavor, SlashArcStyle } from './soloArenaMovesets';
import {
  createCrescentSlashShader,
  createEnergyCoreShader,
  createEnergySlashShader,
  createFresnelShieldShader,
  createGroundCrackShader,
  createGroundRuneShader,
  createKiAuraShader,
  createSwirlBeamShader,
} from './soloArenaShaders';

const RAW_KNOTS = 10;
const TRAIL_SEGMENTS = 28;

/** Zero-allocation Catmull-Rom cubic spline evaluator. */
function catmullRomVec3(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
  return out;
}

/**
 * Dynamic world-space plasma ribbon trail using custom GLSL Energy Slash shader
 * subdivided smoothly via zero-allocation 28-segment Catmull-Rom cubic splines.
 */
export class CombatRibbonTrail {
  readonly mesh: THREE.Mesh;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private positions: Float32Array;
  private uvs: Float32Array;
  private fades: Float32Array;
  private rawTips: THREE.Vector3[] = [];
  private rawBases: THREE.Vector3[] = [];
  private points: THREE.Vector3[] = [];
  private basePoints: THREE.Vector3[] = [];
  private dualMode = false;
  private active = false;
  private width = 0.28;
  private tmpPerp = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private camDir = new THREE.Vector3(0, 0, 1);

  constructor(scene: THREE.Scene) {
    const vertCount = TRAIL_SEGMENTS * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.uvs = new Float32Array(vertCount * 2);
    this.fades = new Float32Array(vertCount);
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      this.points.push(new THREE.Vector3());
      this.basePoints.push(new THREE.Vector3());
    }
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const u = 1 - i / (TRAIL_SEGMENTS - 1);
      this.uvs[i * 4] = u;
      this.uvs[i * 4 + 1] = 0;
      this.uvs[i * 4 + 2] = u;
      this.uvs[i * 4 + 3] = 1;
      this.fades[i * 2] = u;
      this.fades[i * 2 + 1] = u;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geometry.setAttribute('aFade', new THREE.BufferAttribute(this.fades, 1));
    this.geometry.setIndex(indices);

    this.material = createEnergySlashShader('#60a5fa', '#ffffff');

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  private subdivideKnots(knots: THREE.Vector3[], out: THREE.Vector3[]) {
    const n = knots.length;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const s = (i / (TRAIL_SEGMENTS - 1)) * (n - 1);
      const idx = Math.min(n - 2, Math.floor(s));
      const u = s - idx;
      const p0 = knots[Math.max(0, idx - 1)];
      const p1 = knots[idx];
      const p2 = knots[idx + 1];
      const p3 = knots[Math.min(n - 1, idx + 2)];
      catmullRomVec3(p0, p1, p2, p3, u, out[i]);
    }
  }

  update(worldPos: THREE.Vector3, active: boolean, accentHex: string, width: number, timeSec = 0) {
    this.dualMode = false;
    this.width = width;
    this.material.uniforms.uColor.value.set(accentHex);
    this.material.uniforms.uColor2.value.set('#ffffff');
    this.material.uniforms.uTime.value = timeSec;

    if (active) {
      if (!this.active || this.rawTips.length !== RAW_KNOTS) {
        this.rawTips = [];
        for (let i = 0; i < RAW_KNOTS; i++) {
          this.rawTips.push(worldPos.clone());
        }
      } else {
        const tail = this.rawTips.pop()!;
        tail.copy(worldPos);
        this.rawTips.unshift(tail);
      }
      this.active = true;
    } else if (this.rawTips.length > 0) {
      const head = this.rawTips[0];
      for (let i = 1; i < this.rawTips.length; i++) {
        this.rawTips[i].lerp(head, 0.35);
      }
      if (this.rawTips[this.rawTips.length - 1].distanceToSquared(head) < 0.0004) {
        this.rawTips = [];
      }
      this.active = false;
    }

    if (this.rawTips.length < 2) {
      this.mesh.visible = false;
      return;
    }

    this.subdivideKnots(this.rawTips, this.points);
    this.mesh.visible = true;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const p = this.points[i];
      const next = this.points[Math.min(i + 1, TRAIL_SEGMENTS - 1)];
      const prev = this.points[Math.max(i - 1, 0)];
      this.tmpDir.subVectors(prev, next);
      if (this.tmpDir.lengthSq() < 1e-6) {
        this.tmpDir.set(1, 0, 0);
      } else {
        this.tmpDir.normalize();
      }
      this.tmpPerp.crossVectors(this.tmpDir, this.camDir).normalize();

      const t = 1 - i / (TRAIL_SEGMENTS - 1);
      const halfW = this.width * 0.56 * Math.pow(t, 1.35);

      const idx = i * 6;
      this.positions[idx] = p.x + this.tmpPerp.x * halfW;
      this.positions[idx + 1] = p.y + this.tmpPerp.y * halfW;
      this.positions[idx + 2] = p.z + this.tmpPerp.z * halfW;

      this.positions[idx + 3] = p.x - this.tmpPerp.x * halfW;
      this.positions[idx + 4] = p.y - this.tmpPerp.y * halfW;
      this.positions[idx + 5] = p.z - this.tmpPerp.z * halfW;
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  /**
   * Paired tip+base weapon/limb ribbon smear subdivided via Catmull-Rom cubic splines.
   */
  updateDual(
    tipWorldPos: THREE.Vector3,
    baseWorldPos: THREE.Vector3,
    active: boolean,
    accentHex: string,
    secondaryHex = '#ffffff',
    timeSec = 0,
  ) {
    this.dualMode = true;
    this.material.uniforms.uColor.value.set(accentHex);
    this.material.uniforms.uColor2.value.set(secondaryHex);
    this.material.uniforms.uTime.value = timeSec;

    if (active) {
      if (!this.active || this.rawTips.length !== RAW_KNOTS || this.rawBases.length !== RAW_KNOTS) {
        this.rawTips = [];
        this.rawBases = [];
        for (let i = 0; i < RAW_KNOTS; i++) {
          this.rawTips.push(tipWorldPos.clone());
          this.rawBases.push(baseWorldPos.clone());
        }
      } else {
        const tailTip = this.rawTips.pop()!;
        tailTip.copy(tipWorldPos);
        this.rawTips.unshift(tailTip);
        const tailBase = this.rawBases.pop()!;
        tailBase.copy(baseWorldPos);
        this.rawBases.unshift(tailBase);
      }
      this.active = true;
    } else if (this.rawTips.length > 0 && this.dualMode) {
      const headTip = this.rawTips[0];
      const headBase = this.rawBases[0] ?? headTip;
      for (let i = 1; i < this.rawTips.length; i++) {
        this.rawTips[i].lerp(headTip, 0.36);
        this.rawBases[i]?.lerp(headBase, 0.36);
      }
      if (this.rawTips[this.rawTips.length - 1].distanceToSquared(headTip) < 0.0004) {
        this.rawTips = [];
        this.rawBases = [];
      }
      this.active = false;
    }

    if (this.rawTips.length < 2 || this.rawBases.length < 2) {
      this.mesh.visible = false;
      return;
    }

    this.subdivideKnots(this.rawTips, this.points);
    this.subdivideKnots(this.rawBases, this.basePoints);
    this.mesh.visible = true;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const tip = this.points[i];
      const base = this.basePoints[i];
      const t = 1 - i / (TRAIL_SEGMENTS - 1);
      const shrink = 1 - Math.pow(t, 1.3);
      const bx = base.x + (tip.x - base.x) * shrink * 0.55;
      const by = base.y + (tip.y - base.y) * shrink * 0.55;
      const bz = base.z + (tip.z - base.z) * shrink * 0.55;

      const idx = i * 6;
      this.positions[idx] = tip.x;
      this.positions[idx + 1] = tip.y;
      this.positions[idx + 2] = tip.z;

      this.positions[idx + 3] = bx;
      this.positions[idx + 4] = by;
      this.positions[idx + 5] = bz;
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Compact Fresnel rim-lit holographic energy buckler held in front of crossed guard arms.
 */
export class GuardBucklerVisual {
  readonly group: THREE.Group;
  private arcMat: THREE.ShaderMaterial;
  private rimMat: THREE.MeshBasicMaterial;
  private arcGeo: THREE.BufferGeometry;
  private rimGeo: THREE.BufferGeometry;
  private flashUntilMs = 0;

  constructor(parent: THREE.Object3D) {
    this.group = new THREE.Group();
    this.group.position.set(0.54, 0.72, 0.2);
    this.group.visible = false;

    this.arcGeo = new THREE.SphereGeometry(0.56, 20, 14, -0.68, 1.36, 0.72, 1.45);
    this.arcMat = createFresnelShieldShader('#38bdf8');
    const arc = new THREE.Mesh(this.arcGeo, this.arcMat);
    arc.rotation.y = Math.PI / 2;
    this.group.add(arc);

    this.rimGeo = new THREE.TorusGeometry(0.42, 0.022, 8, 28, Math.PI * 1.15);
    this.rimMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rim = new THREE.Mesh(this.rimGeo, this.rimMat);
    rim.rotation.y = Math.PI / 2;
    rim.rotation.z = -Math.PI * 0.58;
    rim.position.x = 0.26;
    this.group.add(rim);

    parent.add(this.group);
  }

  flash(nowMs: number) {
    this.flashUntilMs = nowMs + 180;
  }

  update(visible: boolean, facing: number, nowMs: number, t: number) {
    const isFlashing = nowMs < this.flashUntilMs;
    this.group.visible = visible || isFlashing;
    if (!this.group.visible) return;

    this.group.position.x = facing * 0.52;
    this.group.position.y = 0.72;
    this.group.rotation.y = facing >= 0 ? 0 : Math.PI;
    this.arcMat.uniforms.uTime.value = t;

    if (isFlashing) {
      const w = (this.flashUntilMs - nowMs) / 180;
      this.group.scale.setScalar(1.0 + (1 - w) * 0.28);
      this.arcMat.uniforms.uFlash.value = w;
      this.arcMat.uniforms.uOpacity.value = 0.92;
      this.rimMat.opacity = 0.72 + w * 0.28;
    } else {
      this.group.scale.setScalar(0.96 + Math.sin(t * 8) * 0.04);
      this.arcMat.uniforms.uFlash.value = 0;
      this.arcMat.uniforms.uOpacity.value = 0.72 + Math.sin(t * 10) * 0.1;
      this.rimMat.opacity = 0.5 + Math.sin(t * 10) * 0.1;
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.arcGeo.dispose();
    this.arcMat.dispose();
    this.rimGeo.dispose();
    this.rimMat.dispose();
  }
}

/**
 * Anime ki / chakra aura shell + ground ring + rising spark motes reflecting energy stocks & charge state.
 */
export class FighterAuraVisual {
  readonly group: THREE.Group;
  private shellMat: THREE.ShaderMaterial;
  private shellMesh: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private ringMesh: THREE.Mesh;
  private motes: Array<{ mesh: THREE.Mesh; phase: number; radius: number; speed: number }> = [];
  private moteMat: THREE.MeshBasicMaterial;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(parent: THREE.Object3D) {
    this.group = new THREE.Group();
    this.group.visible = false;

    const shellGeo = new THREE.CylinderGeometry(0.68, 0.92, 2.2, 20, 1, true);
    this.shellMat = createKiAuraShader('#60a5fa', '#ffffff');
    this.shellMesh = new THREE.Mesh(shellGeo, this.shellMat);
    this.shellMesh.position.y = 1.05;
    this.group.add(this.shellMesh);
    this.disposables.push(shellGeo, this.shellMat);

    const ringGeo = new THREE.RingGeometry(0.66, 0.96, 32);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.03;
    this.group.add(this.ringMesh);
    this.disposables.push(ringGeo, this.ringMat);

    const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
    moteGeo.scale(0.6, 1.8, 0.6);
    this.moteMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(moteGeo, this.moteMat);

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(moteGeo, this.moteMat);
      this.group.add(m);
      this.motes.push({
        mesh: m,
        phase: (i / 6) * Math.PI * 2,
        radius: 0.56 + (i % 2) * 0.24,
        speed: 1.4 + (i % 3) * 0.45,
      });
    }

    parent.add(this.group);
  }

  update(
    energy: number,
    charging: boolean,
    isUlt: boolean,
    accentHex: string,
    secondaryHex: string,
    t: number,
    reducedMotion: boolean,
  ) {
    const level = isUlt ? 3 : charging ? 2.6 : energy >= 200 ? 1.4 : energy >= 100 ? 0.6 : 0;
    if (level <= 0 || reducedMotion) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    const isSuper = energy >= 200 || isUlt;
    const col1 = isSuper ? '#facc15' : accentHex;
    const col2 = isSuper ? '#ffffff' : secondaryHex;

    this.shellMat.uniforms.uColor.value.set(col1);
    this.shellMat.uniforms.uColor2.value.set(col2);
    this.shellMat.uniforms.uTime.value = t * (charging || isUlt ? 1.8 : 0.9);
    this.shellMat.uniforms.uOpacity.value = Math.min(0.85, level * 0.28);
    this.shellMat.uniforms.uIntensity.value = isUlt ? 2.0 : charging ? 1.8 : 1.35;
    this.shellMesh.scale.set(
      0.88 + Math.sin(t * 10) * 0.06 + (charging || isUlt ? 0.16 : 0),
      0.92 + Math.cos(t * 8) * 0.05 + (isUlt ? 0.18 : 0),
      0.88 + Math.sin(t * 10) * 0.06 + (charging || isUlt ? 0.16 : 0),
    );

    this.ringMat.color.set(col1);
    this.ringMat.opacity = Math.min(0.75, level * 0.26);
    const ringScale = 0.85 + Math.sin(t * 9) * 0.1 + (charging || isUlt ? 0.22 : 0);
    this.ringMesh.scale.setScalar(ringScale);

    this.moteMat.color.set(isSuper ? '#fef08a' : col2);
    this.moteMat.opacity = Math.min(0.9, level * 0.34);
    for (const m of this.motes) {
      const cycle = (t * m.speed + m.phase) % 1;
      const ang = m.phase + t * 2.1;
      m.mesh.position.set(
        Math.cos(ang) * m.radius * (1 - cycle * 0.2),
        0.15 + cycle * 1.9,
        Math.sin(ang) * m.radius * (1 - cycle * 0.2),
      );
      m.mesh.scale.setScalar(Math.sin(cycle * Math.PI) * (charging || isUlt ? 1.35 : 0.9));
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.disposables.forEach((d) => d.dispose());
  }
}

/**
 * Orbiting golden 3D dizzy stars halo above fighter head during heavy stun.
 */
export class StunStarsVisual {
  readonly group = new THREE.Group();
  private stars: THREE.Mesh[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(parent: THREE.Object3D) {
    this.group.visible = false;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.11 : 0.048;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
    geo.translate(0, 0, -0.015);
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    this.disposables.push(geo, mat);

    for (let i = 0; i < 3; i++) {
      const star = new THREE.Mesh(geo, mat);
      this.group.add(star);
      this.stars.push(star);
    }
    parent.add(this.group);
  }

  update(active: boolean, headHeight: number, t: number, reducedMotion: boolean) {
    this.group.visible = active && !reducedMotion;
    if (!this.group.visible) return;
    this.group.position.y = headHeight + 0.34;
    for (let i = 0; i < this.stars.length; i++) {
      const ang = t * 5.2 + (i / this.stars.length) * Math.PI * 2;
      this.stars[i].position.set(Math.cos(ang) * 0.42, Math.sin(ang * 2) * 0.05, Math.sin(ang) * 0.32);
      this.stars[i].rotation.z = t * 4.5 + i;
      this.stars[i].rotation.y = ang;
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.disposables.forEach((d) => d.dispose());
  }
}

export type ProjectileVisualEntry = {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  tail: THREE.Mesh;
  dispose: () => void;
};

type TransientEffect = {
  obj: THREE.Object3D;
  startedAt: number;
  durationMs: number;
  update: (progress: number, dt: number) => void;
  dispose: () => void;
};

/** Manages all layered additive combat VFX, dust puffs, projectiles, beams, and meteors. */
export class SoloArenaVfxManager {
  private scene: THREE.Scene;
  private effects: TransientEffect[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  createProjectileVisual(
    accentHex: string,
    secondaryHex: string,
    radius: number,
    empowered: boolean,
    vfxKey = 'ENERGY',
  ): ProjectileVisualEntry {
    const group = new THREE.Group();
    const r = Math.max(0.24, radius * 0.56);
    const disposables: Array<{ dispose: () => void }> = [];

    const add = <T extends THREE.Object3D>(obj: T): T => {
      group.add(obj);
      return obj;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };

    const dummyTailGeo = trackGeo(new THREE.ConeGeometry(r * 0.72, r * 2.6, 10, 1, true));
    const dummyTailMat = trackMat(new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const tail = new THREE.Mesh(dummyTailGeo, dummyTailMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -r * 1.4;

    let core: THREE.Mesh;
    let halo: THREE.Mesh;

    if (vfxKey === 'AZURE_SWORD' || vfxKey === 'EMERALD_BLADE') {
      // Towering vertical Crescent Sword Wave slicing forward!
      const bladeGeo = trackGeo(new THREE.RingGeometry(r * 0.55, r * 1.65, 22, 1, -Math.PI * 0.45, Math.PI * 0.9));
      const bladeMat = trackMat(new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }));
      core = add(new THREE.Mesh(bladeGeo, bladeMat));
      core.scale.set(0.75, 1.35, 1);

      const sheathGeo = trackGeo(new THREE.RingGeometry(r * 0.35, r * 1.9, 22, 1, -Math.PI * 0.48, Math.PI * 0.96));
      const sheathMat = trackMat(createEnergyCoreShader(accentHex, secondaryHex));
      halo = add(new THREE.Mesh(sheathGeo, sheathMat));
      halo.scale.set(0.85, 1.42, 1);
      tail.scale.set(0.65, 1.3, 0.5);
      add(tail);
    } else if (vfxKey === 'CYAN_TECH' && radius >= 0.65) {
      // Stacked futuristic translucent Air Cannon shock-rings
      const ringGeo = trackGeo(new THREE.TorusGeometry(r * 1.15, r * 0.14, 10, 24));
      const ringMat = trackMat(new THREE.MeshBasicMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      core = add(new THREE.Mesh(ringGeo, ringMat));
      core.rotation.y = Math.PI / 2;

      const backRingGeo = trackGeo(new THREE.TorusGeometry(r * 0.85, r * 0.1, 8, 22));
      const backRingMat = trackMat(new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      halo = add(new THREE.Mesh(backRingGeo, backRingMat));
      halo.rotation.y = Math.PI / 2;
      halo.position.x = -r * 0.7;
      add(tail);
    } else if (vfxKey === 'CYAN_TECH') {
      // Spinning golden Dorayaki snack disc!
      const topGeo = trackGeo(new THREE.CylinderGeometry(r * 0.92, r * 0.98, r * 0.34, 18));
      const topMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.55, emissive: '#f59e0b', emissiveIntensity: 0.35 }));
      core = add(new THREE.Mesh(topGeo, topMat));
      core.rotation.x = Math.PI / 2;
      const haloGeo = trackGeo(new THREE.TorusGeometry(r * 1.08, r * 0.08, 8, 20));
      halo = add(new THREE.Mesh(haloGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }))));
      add(tail);
    } else if (vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN' || vfxKey === 'SLINGSHOT_GOLD') {
      // Spinning true 3D 5-point ExtrudeGeometry star!
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 1.25 : r * 0.54;
        const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) shape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else shape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      shape.closePath();
      const starGeo = trackGeo(new THREE.ExtrudeGeometry(shape, { depth: r * 0.28, bevelEnabled: true, bevelThickness: r * 0.05, bevelSize: r * 0.05, bevelSegments: 1 }));
      starGeo.translate(0, 0, -r * 0.14);
      const starMat = trackMat(new THREE.MeshStandardMaterial({
        color: secondaryHex,
        emissive: accentHex,
        emissiveIntensity: empowered ? 2.1 : 1.5,
        roughness: 0.2,
        metalness: 0.3,
      }));
      core = add(new THREE.Mesh(starGeo, starMat));
      const haloGeo = trackGeo(new THREE.TorusGeometry(r * 1.38, r * 0.08, 8, 22));
      halo = add(new THREE.Mesh(haloGeo, trackMat(new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }))));
      add(tail);
    } else if (vfxKey === 'MOON_SILVER') {
      // Rapidly spinning 4-blade silver crescent shuriken
      const starShape = new THREE.Shape();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r * 1.35 : r * 0.36;
        const ang = (i / 8) * Math.PI * 2;
        if (i === 0) starShape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else starShape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      starShape.closePath();
      const shuriGeo = trackGeo(new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }));
      shuriGeo.translate(0, 0, -0.02);
      core = add(new THREE.Mesh(shuriGeo, trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#94a3b8', emissiveIntensity: 1.0, metalness: 0.9, roughness: 0.12 }))));
      const haloGeo = trackGeo(new THREE.RingGeometry(r * 1.0, r * 1.35, 22));
      halo = add(new THREE.Mesh(haloGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }))));
      add(tail);
    } else if (vfxKey === 'FROST_CRIMSON') {
      // Tumbling red & gold wrapped gift box with icy glow trail!
      const boxGeo = trackGeo(new THREE.BoxGeometry(r * 1.25, r * 1.25, r * 1.25));
      core = add(new THREE.Mesh(boxGeo, trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.5, roughness: 0.35 }))));
      const ribbonGeo = trackGeo(new THREE.TorusGeometry(r * 0.95, r * 0.09, 6, 16));
      halo = add(new THREE.Mesh(ribbonGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }))));
      dummyTailMat.color.set('#bae6fd');
      add(tail);
    } else if (vfxKey === 'SHADOW_VIOLET') {
      // Abyssal dark-purple void orb with eerie crimson/violet ghost rim
      const voidGeo = trackGeo(new THREE.SphereGeometry(r * 0.78, 16, 16));
      core = add(new THREE.Mesh(voidGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#090312' }))));
      const auraGeo = trackGeo(new THREE.SphereGeometry(r * 1.26, 18, 18));
      const auraMat = trackMat(createEnergyCoreShader('#a855f7', '#f43f5e'));
      auraMat.uniforms.uIntensity.value = empowered ? 2.2 : 1.7;
      halo = add(new THREE.Mesh(auraGeo, auraMat));
      dummyTailMat.color.set('#7e22ce');
      add(tail);
    } else if (vfxKey === 'WATER_OCEAN') {
      // Pressurized helical hydro-lance spear
      const lanceGeo = trackGeo(new THREE.ConeGeometry(r * 0.65, r * 2.2, 14));
      lanceGeo.rotateZ(-Math.PI / 2);
      core = add(new THREE.Mesh(lanceGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.95 }))));
      const helixGeo = trackGeo(new THREE.TorusGeometry(r * 0.92, r * 0.14, 8, 22));
      const helixMat = trackMat(createEnergyCoreShader('#38bdf8', '#bae6fd'));
      halo = add(new THREE.Mesh(helixGeo, helixMat));
      halo.rotation.y = Math.PI / 2;
      add(tail);
    } else if (vfxKey === 'ROSE_WAVE' || vfxKey === 'LULLABY_PINK') {
      // Glowing floating musical note with petal halo
      const noteHead = trackGeo(new THREE.SphereGeometry(r * 0.62, 12, 10));
      core = add(new THREE.Mesh(noteHead, trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: accentHex, emissiveIntensity: 1.4 }))));
      const stem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(r * 0.18, r * 1.45, r * 0.18)), trackMat(new THREE.MeshBasicMaterial({ color: secondaryHex })));
      stem.position.set(r * 0.48, r * 0.6, 0);
      core.add(stem);
      const ringGeo = trackGeo(new THREE.TorusGeometry(r * 1.25, r * 0.08, 8, 20));
      halo = add(new THREE.Mesh(ringGeo, trackMat(new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }))));
      add(tail);
    } else if (vfxKey === 'LIGHTNING') {
      // Crackling golden-amber Electro Ball plasma core + dual counter-rotating electric arcs
      const orbGeo = trackGeo(new THREE.SphereGeometry(r * 0.66, 16, 16));
      core = add(new THREE.Mesh(orbGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#fef9c3' }))));
      const plasmaGeo = trackGeo(new THREE.SphereGeometry(r * 1.05, 16, 16));
      const plasmaMat = trackMat(createEnergyCoreShader('#facc15', '#ffffff'));
      plasmaMat.uniforms.uIntensity.value = empowered ? 2.4 : 1.95;
      add(new THREE.Mesh(plasmaGeo, plasmaMat));
      const haloGeo = trackGeo(new THREE.TorusKnotGeometry(r * 0.92, r * 0.09, 36, 6, 2, 3));
      const haloMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo = add(new THREE.Mesh(haloGeo, haloMat));
      const outerArcGeo = trackGeo(new THREE.TorusGeometry(r * 1.28, r * 0.06, 8, 20));
      const outerArc = new THREE.Mesh(outerArcGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })));
      outerArc.rotation.x = Math.PI / 3;
      halo.add(outerArc);
      dummyTailMat.color.set('#facc15');
      add(tail);
    } else if (vfxKey === 'FIRE_RED') {
      // Blazing swirling Mario Fireball with crimson-gold plasma shell & ember ring
      const coreGeo = trackGeo(new THREE.SphereGeometry(r * 0.64, 14, 14));
      core = add(new THREE.Mesh(coreGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#fef08a' }))));
      const shellGeo = trackGeo(new THREE.SphereGeometry(r * 1.12, 16, 16));
      const shellMat = trackMat(createEnergyCoreShader('#ef4444', '#f97316'));
      shellMat.uniforms.uIntensity.value = empowered ? 2.3 : 1.9;
      add(new THREE.Mesh(shellGeo, shellMat));
      const haloGeo = trackGeo(new THREE.TorusGeometry(r * 1.32, r * 0.1, 8, 20));
      halo = add(new THREE.Mesh(haloGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }))));
      halo.rotation.x = Math.PI / 4;
      dummyTailMat.color.set('#f97316');
      add(tail);
    } else if (vfxKey === 'TEAL_DRONE' || vfxKey === 'ENERGY') {
      // Sleek sharp dart / ink-energy spear lance
      const spearGeo = trackGeo(new THREE.OctahedronGeometry(r * 0.6, 0));
      spearGeo.scale(2.4, 0.55, 0.55);
      core = add(new THREE.Mesh(spearGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))));
      const haloGeo = trackGeo(new THREE.TorusGeometry(r * 0.95, r * 0.1, 8, 20));
      const haloMat = trackMat(createEnergyCoreShader(accentHex, secondaryHex));
      halo = add(new THREE.Mesh(haloGeo, haloMat));
      halo.rotation.y = Math.PI / 2;
      add(tail);
    } else {
      // Default upgraded layered plasma core (FIRE_RED, SOLAR_PLASMA, ESPRESSO_AMBER, ARCANE_PURPLE, PSYCHIC_GOLD)
      const coreGeo = trackGeo(new THREE.SphereGeometry(r * 0.68, 14, 14));
      core = add(new THREE.Mesh(coreGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }))));
      const auraGeo = trackGeo(new THREE.SphereGeometry(r * 1.18, 18, 18));
      const auraMat = trackMat(createEnergyCoreShader(accentHex, secondaryHex));
      auraMat.uniforms.uIntensity.value = empowered ? 2.15 : 1.65;
      add(new THREE.Mesh(auraGeo, auraMat));
      const haloGeo = trackGeo(new THREE.TorusGeometry(r * 1.38, r * 0.11, 8, 22));
      halo = add(new THREE.Mesh(haloGeo, trackMat(new THREE.MeshBasicMaterial({ color: secondaryHex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }))));
      add(tail);
    }

    this.scene.add(group);
    return {
      group,
      core,
      halo,
      tail,
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    };
  }

  /**
   * Sweeping 3D crescent blade/fist smear arc aligned to attack style.
   */
  spawnCrescentSlash(
    x: number,
    y: number,
    facing: number,
    style: SlashArcStyle,
    colorHex: string,
    secondaryHex = '#ffffff',
    radius = 1.45,
  ) {
    const spawnOne = (rotX: number, rotY: number, rotZ: number, scaleX = 1, scaleY = 1, rad = radius) => {
      const geo = new THREE.RingGeometry(rad * 0.34, rad, 32, 1, 0, Math.PI * 2);
      const mat = createCrescentSlashShader(colorHex, secondaryHex);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + facing * 0.48, y, 0.52);
      mesh.rotation.set(rotX, rotY, rotZ);
      mesh.scale.set(facing >= 0 ? scaleX : -scaleX, scaleY, 1);
      this.scene.add(mesh);

      this.effects.push({
        obj: mesh,
        startedAt: performance.now(),
        durationMs: 220,
        update: (progress) => {
          mat.uniforms.uProgress.value = progress;
          const pop = 0.86 + progress * 0.24;
          mesh.scale.set((facing >= 0 ? scaleX : -scaleX) * pop, scaleY * pop, 1);
        },
        dispose: () => {
          this.scene.remove(mesh);
          geo.dispose();
          mat.dispose();
        },
      });
    };

    switch (style) {
      case 'horiz':
        spawnOne(Math.PI * 0.42, 0, -0.35, 1.15, 0.92);
        break;
      case 'vert':
        spawnOne(0, 0, Math.PI * 0.25, 1.0, 1.15);
        break;
      case 'diag_down':
        spawnOne(0.18, 0, -0.58, 1.08, 1.08);
        break;
      case 'diag_up':
        spawnOne(-0.18, 0, 0.62, 1.08, 1.08);
        break;
      case 'uppercut':
        spawnOne(0, 0.2, 1.15, 0.95, 1.28);
        break;
      case 'spin':
        spawnOne(Math.PI * 0.48, 0, 0, 1.22, 1.22, radius * 1.1);
        break;
      case 'thrust':
        spawnOne(0, 0, 0, 1.55, 0.48, radius * 0.95);
        break;
      case 'claw_x':
        spawnOne(0.12, 0, -0.68, 1.12, 1.12);
        spawnOne(-0.12, 0, 0.72, 1.12, 1.12);
        break;
    }
  }

  /**
   * Shunpo phantom afterimage ghost spawned during dashes & assassin skills.
   */
  spawnAfterimage(sourceRigRoot: THREE.Object3D, colorHex: string, facing: number, x: number, y: number) {
    const group = new THREE.Group();
    group.position.set(x, y + 0.04, -0.05);
    const disposables: Array<{ dispose: () => void }> = [];
    const mats: THREE.MeshBasicMaterial[] = [];

    let totalVerts = 0;
    sourceRigRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        totalVerts += mesh.geometry.attributes?.position?.count ?? 0;
      }
    });

    if (totalVerts > 0 && totalVerts <= 2600 && !(sourceRigRoot.getObjectByProperty('isSkinnedMesh', true))) {
      // Exact static mesh clone snapshot when lightweight
      sourceRigRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const m = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ghost = new THREE.Mesh(mesh.geometry, m);
        ghost.applyMatrix4(mesh.matrixWorld);
        ghost.position.x -= x;
        ghost.position.y -= y;
        group.add(ghost);
        mats.push(m);
        disposables.push(m);
      });
    } else {
      // Ultra-fast stylized anime phantom silhouette + speed wisps (locked 60fps for all rigs)
      const bodyGeo = new THREE.CapsuleGeometry(0.32, 0.72, 6, 12);
      const bodyMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.85;
      body.rotation.z = -facing * 0.28;
      group.add(body);
      mats.push(bodyMat);
      disposables.push(bodyGeo, bodyMat);

      const headGeo = new THREE.SphereGeometry(0.28, 12, 10);
      const headMat = bodyMat.clone();
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(facing * 0.16, 1.48, 0);
      group.add(head);
      mats.push(headMat);
      disposables.push(headGeo, headMat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 250,
      update: (progress) => {
        const fade = (1 - progress) * (1 - progress);
        for (const m of mats) {
          m.opacity = 0.36 * fade;
        }
        group.scale.setScalar(1 + progress * 0.08);
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /**
   * Shattered glowing floor fissure decal + popping rock/debris chunks for heavy impacts.
   */
  spawnGroundCrack(x: number, colorHex: string, secondaryHex = '#fef08a', radius = 2.0) {
    const group = new THREE.Group();
    group.position.set(x, 0.025, 0);
    const disposables: Array<{ dispose: () => void }> = [];

    const decalGeo = new THREE.PlaneGeometry(radius * 2.1, radius * 1.45);
    const decalMat = createGroundCrackShader(colorHex, secondaryHex);
    const decal = new THREE.Mesh(decalGeo, decalMat);
    decal.rotation.x = -Math.PI / 2;
    group.add(decal);
    disposables.push(decalGeo, decalMat);

    const chunkGeo = new THREE.OctahedronGeometry(0.11, 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: '#44403c',
      roughness: 0.88,
      emissive: colorHex,
      emissiveIntensity: 0.25,
    });
    disposables.push(chunkGeo, chunkMat);

    const chunks: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number }> = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(chunkGeo, chunkMat);
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      mesh.position.set(Math.cos(ang) * 0.35, 0.08, Math.sin(ang) * 0.2);
      mesh.scale.setScalar(0.65 + Math.random() * 0.7);
      group.add(mesh);
      chunks.push({
        mesh,
        vx: Math.cos(ang) * (2.2 + Math.random() * 2.0),
        vy: 2.8 + Math.random() * 2.2,
        vz: Math.sin(ang) * 1.1,
        rx: (Math.random() - 0.5) * 12,
      });
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 1200,
      update: (progress, dt) => {
        decalMat.uniforms.uOpacity.value = progress < 0.6 ? 0.94 : 0.94 * (1 - (progress - 0.6) / 0.4);
        decalMat.uniforms.uGlow.value = Math.max(0.25, 1.4 - progress * 1.4);
        for (const c of chunks) {
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y = Math.max(0.02, c.mesh.position.y + c.vy * dt);
          c.mesh.position.z += c.vz * dt;
          c.vy -= 10.5 * dt;
          c.mesh.rotation.x += c.rx * dt;
          c.mesh.scale.multiplyScalar(Math.max(0.5, 1 - dt * 1.1));
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnHitImpact(x: number, y: number, colorHex: string, tier: 'light' | 'heavy' | 'crit') {
    const scale = tier === 'crit' ? 1.55 : tier === 'heavy' ? 1.18 : 0.88;
    const sparkCount = tier === 'crit' ? 14 : tier === 'heavy' ? 10 : 7;
    const group = new THREE.Group();
    group.position.set(x, y, 0.55);
    const disposables: Array<{ dispose: () => void }> = [];

    // Brief central white starburst cross
    const starGeo = new THREE.PlaneGeometry(0.14 * scale, 1.25 * scale);
    const starMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const crossA = new THREE.Mesh(starGeo, starMat);
    crossA.rotation.z = 0.65;
    const crossB = new THREE.Mesh(starGeo, starMat);
    crossB.rotation.z = -0.92;
    group.add(crossA, crossB);
    disposables.push(starGeo, starMat);

    // Radial directional spark needles
    const needles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; mat: THREE.MeshBasicMaterial }> = [];
    const needleGeo = new THREE.OctahedronGeometry(0.065 * scale, 0);
    needleGeo.scale(0.55, 2.6, 0.55);
    disposables.push(needleGeo);

    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(needleGeo, mat);
      const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = (3.4 + Math.random() * 4.2) * scale;
      mesh.rotation.z = angle - Math.PI / 2;
      group.add(mesh);
      needles.push({ mesh, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, mat });
      disposables.push(mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: tier === 'crit' ? 420 : 300,
      update: (progress, dt) => {
        const starW = Math.max(0, 1 - progress * 2.8);
        crossA.visible = starW > 0;
        crossB.visible = starW > 0;
        starMat.opacity = starW;
        crossA.scale.set(starW, 0.7 + (1 - starW) * 0.7, 1);
        crossB.scale.set(starW, 0.7 + (1 - starW) * 0.7, 1);

        const drag = Math.pow(0.08, dt);
        for (const n of needles) {
          n.mesh.position.x += n.vx * dt;
          n.mesh.position.y += n.vy * dt;
          n.vx *= drag;
          n.vy = n.vy * drag - 4.5 * dt;
          n.mat.opacity = Math.max(0, 1 - progress * 1.15);
          n.mesh.scale.setScalar(1 - progress * 0.45);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });

    if (tier === 'heavy' || tier === 'crit') {
      this.spawnShockRing(x, y, tier === 'crit' ? '#fef08a' : colorHex, tier === 'crit' ? 2.1 : 1.45, false);
    }
  }

  /** Vertical wall-bounce impact wave + sparks flying inward from arena boundary. */
  spawnWallBounce(side: -1 | 1, y: number, colorHex: string) {
    const wx = side * 6.38;
    const ringGeo = new THREE.RingGeometry(0.32, 0.52, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(wx, Math.max(0.6, y), 0.35);
    ring.rotation.y = side * Math.PI * 0.5;
    this.scene.add(ring);
    this.effects.push({
      obj: ring,
      startedAt: performance.now(),
      durationMs: 320,
      update: (progress) => {
        const ease = 1 - Math.pow(1 - progress, 3);
        ring.scale.setScalar(0.5 + ease * 2.2);
        ringMat.opacity = 0.92 * (1 - progress);
      },
      dispose: () => {
        this.scene.remove(ring);
        ringGeo.dispose();
        ringMat.dispose();
      },
    });
    this.spawnHitImpact(wx - side * 0.25, Math.max(0.6, y), colorHex, 'heavy');
  }

  /** Directional low-angle dust plume kicked up on sharp sprint reversal. */
  spawnSkidDust(x: number, moveDir: number) {
    const group = new THREE.Group();
    group.position.set(x, 0.08, 0.16);
    const disposables: Array<{ dispose: () => void }> = [];
    const geo = new THREE.SphereGeometry(0.14, 8, 8);
    disposables.push(geo);
    const puffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number }> = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#e7e5e4', transparent: true, opacity: 0.44, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2);
      group.add(mesh);
      puffs.push({ mesh, mat, vx: -moveDir * (1.8 + Math.random() * 1.4), vy: 0.4 + Math.random() * 0.55 });
      disposables.push(mat);
    }
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 360,
      update: (progress, dt) => {
        for (const p of puffs) {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.scale.setScalar(0.7 + progress * 1.3);
          p.mat.opacity = 0.44 * (1 - progress);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnShockRing(x: number, y: number, colorHex: string, maxScale: number, flatOnGround = false) {
    const geo = new THREE.RingGeometry(0.45, 0.62, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, flatOnGround ? 0 : 0.45);
    if (flatOnGround) mesh.rotation.x = -Math.PI / 2;
    this.scene.add(mesh);

    this.effects.push({
      obj: mesh,
      startedAt: performance.now(),
      durationMs: 380,
      update: (progress) => {
        const ease = 1 - Math.pow(1 - progress, 3);
        mesh.scale.setScalar(0.35 + ease * maxScale);
        mat.opacity = (1 - progress) * 0.88;
      },
      dispose: () => {
        this.scene.remove(mesh);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  spawnDustPuff(x: number, y: number, count = 4, spread = 0.55) {
    const group = new THREE.Group();
    group.position.set(x, Math.max(0.08, y), 0.15);
    const disposables: Array<{ dispose: () => void }> = [];
    const puffs: Array<{ mesh: THREE.Mesh; vx: number; vy: number; mat: THREE.MeshBasicMaterial }> = [];
    const geo = new THREE.SphereGeometry(0.16, 8, 8);
    disposables.push(geo);

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#d6d3d1',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const dirX = (i - (count - 1) * 0.5) / Math.max(1, count * 0.5);
      mesh.position.set(dirX * 0.25 * spread, 0, (Math.random() - 0.5) * 0.3);
      group.add(mesh);
      puffs.push({
        mesh,
        vx: dirX * (1.2 + Math.random() * 0.8) * spread,
        vy: 0.35 + Math.random() * 0.45,
        mat,
      });
      disposables.push(mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 420,
      update: (progress, dt) => {
        for (const p of puffs) {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.scale.setScalar(0.8 + progress * 1.35);
          p.mat.opacity = 0.36 * (1 - progress);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnDashStreak(x: number, y: number, facing: number, colorHex: string) {
    const group = new THREE.Group();
    group.position.set(x - facing * 0.25, y + 0.72, 0.2);
    const disposables: Array<{ dispose: () => void }> = [];

    for (let i = 0; i < 3; i++) {
      const geo = new THREE.PlaneGeometry(0.95 + Math.random() * 0.45, 0.06);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? '#ffffff' : colorHex,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const line = new THREE.Mesh(geo, mat);
      line.position.set(0, (i - 1) * 0.28, (Math.random() - 0.5) * 0.15);
      group.add(line);
      disposables.push(geo, mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 210,
      update: (progress, dt) => {
        group.position.x -= facing * 1.6 * dt;
        group.children.forEach((c) => {
          const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
          m.opacity = 0.62 * (1 - progress);
          c.scale.x = 1 + progress * 0.5;
        });
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnBeam(centerX: number, y: number, facing: number, colorHex: string, thickness: number, vfxKey = 'ENERGY') {
    const group = new THREE.Group();
    group.position.set(centerX, y, 0.42);
    const disposables: Array<{ dispose: () => void }> = [];
    const length = 10.6;

    // Bright white laser core
    const coreGeo = new THREE.CylinderGeometry(0.18 * thickness, 0.24 * thickness, length, 14, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.rotation.z = Math.PI / 2;
    group.add(core);
    disposables.push(coreGeo, coreMat);

    // High-velocity swirling helical GLSL sheath
    const sheathGeo = new THREE.CylinderGeometry(0.5 * thickness, 0.64 * thickness, length, 22, 1, true);
    const sheathMat = createSwirlBeamShader(colorHex, '#ffffff');
    const sheath = new THREE.Mesh(sheathGeo, sheathMat);
    sheath.rotation.z = Math.PI / 2;
    group.add(sheath);
    disposables.push(sheathGeo, sheathMat);

    // Glowing muzzle flare ring
    const muzzleGeo = new THREE.RingGeometry(0.28 * thickness, 0.9 * thickness, 26);
    const muzzleMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const muzzle = new THREE.Mesh(muzzleGeo, muzzleMat);
    muzzle.rotation.y = Math.PI / 2;
    muzzle.position.x = -facing * 4.5;
    group.add(muzzle);
    disposables.push(muzzleGeo, muzzleMat);

    // Traveling shockwave rings down the beam
    const rings: THREE.Mesh[] = [];
    const ringGeo = new THREE.TorusGeometry(0.65 * thickness, 0.06, 8, 22);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(ringGeo, ringMat);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = -facing * 4 + i * facing * 1.4;
      group.add(ring);
      rings.push(ring);
    }

    if (vfxKey === 'ROSE_WAVE') {
      this.spawnMusicalNotes(centerX - facing * 2.5, y, facing, colorHex);
    } else if (vfxKey === 'AZURE_SWORD') {
      this.spawnCrescentSlash(centerX, y, facing, 'thrust', colorHex, '#ffffff', 1.8);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 560,
      update: (progress, dt) => {
        const pulse = progress < 0.16 ? progress / 0.16 : 1 - (progress - 0.16) / 0.84;
        const radScale = 0.58 + Math.sin(progress * Math.PI) * 0.68;
        core.scale.set(radScale, 1, radScale);
        sheath.scale.set(radScale * 1.15, 1, radScale * 1.15);
        sheathMat.uniforms.uTime.value = progress * 2.4;
        sheathMat.uniforms.uOpacity.value = pulse * 0.92;
        coreMat.opacity = pulse * 0.96;
        muzzleMat.opacity = pulse * 0.9;
        muzzle.scale.setScalar(0.8 + progress * 0.85);
        ringMat.opacity = pulse * 0.82;
        rings.forEach((r) => {
          r.position.x += facing * 14 * dt;
        });
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnMeteor(strikeX: number, colorHex: string, scale: number, vfxKey = 'ENERGY') {
    if (vfxKey === 'LIGHTNING') {
      this.spawnLightningBolt(strikeX, colorHex, scale * 1.25);
      this.spawnGroundCrack(strikeX, colorHex, '#ffffff', 2.2 * scale);
      return;
    }

    if (vfxKey === 'ARCANE_PURPLE' || vfxKey === 'PSYCHIC_GOLD') {
      this.spawnGroundRune(strikeX, colorHex, '#ffffff', vfxKey === 'ARCANE_PURPLE' ? 0 : 1, 2.5 * scale);
    }

    const group = new THREE.Group();
    group.position.set(strikeX, 8.6, 0.38);
    const disposables: Array<{ dispose: () => void }> = [];

    let head: THREE.Mesh;
    const headMat = new THREE.MeshBasicMaterial({
      color: vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN' ? colorHex : '#ffffff',
      transparent: true,
      opacity: 0.98,
    });
    if (vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN' || vfxKey === 'SLINGSHOT_GOLD') {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const rad = (i % 2 === 0 ? 0.65 : 0.28) * scale;
        const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) shape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else shape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      shape.closePath();
      const headGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.22 * scale, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
      headGeo.translate(0, 0, -0.11 * scale);
      head = new THREE.Mesh(headGeo, headMat);
      disposables.push(headGeo);
    } else if (vfxKey === 'SPORE_CORAL') {
      const capGeo = new THREE.SphereGeometry(0.62 * scale, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
      headMat.color.set('#fb7185');
      head = new THREE.Mesh(capGeo, headMat);
      disposables.push(capGeo);
    } else {
      const headGeo = new THREE.SphereGeometry(0.55 * scale, 16, 16);
      head = new THREE.Mesh(headGeo, headMat);
      disposables.push(headGeo);
    }
    group.add(head);
    disposables.push(headMat);

    const tailGeo = new THREE.ConeGeometry(0.68 * scale, 3.8 * scale, 16, 1, true);
    const tailMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.y = 1.9 * scale;
    group.add(tail);
    disposables.push(tailGeo, tailMat);

    let impacted = false;
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 480,
      update: (progress, dt) => {
        if (progress < 0.45) {
          const drop = Math.pow(progress / 0.45, 1.6);
          group.position.y = 8.6 - drop * 8.2;
          head.rotation.z += dt * 10;
        } else {
          if (!impacted) {
            impacted = true;
            this.spawnShockRing(strikeX, 0.08, colorHex, 3.2 * scale, true);
            this.spawnGroundCrack(strikeX, colorHex, '#ffffff', 2.4 * scale);
            this.spawnHitImpact(strikeX, 0.5, colorHex, 'crit');
            this.spawnDustPuff(strikeX, 0.12, 6, 1.15);
            if (vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN') {
              this.spawnExtrudedStars(strikeX, 0.6, colorHex);
            }
          }
          const fade = (progress - 0.45) / 0.55;
          group.position.y = 0.4;
          group.scale.setScalar(1 + fade * 0.9);
          headMat.opacity = 1 - fade;
          tailMat.opacity = (1 - fade) * 0.6;
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  spawnAoeBurst(x: number, colorHex: string, scale: number, vfxKey = 'ENERGY') {
    this.spawnShockRing(x, 0.08, colorHex, scale * 1.18, true);
    this.spawnShockRing(x, 0.9, '#ffffff', scale * 0.78, false);
    this.spawnGroundCrack(x, colorHex, '#ffffff', scale * 0.92);
    this.spawnHitImpact(x, 0.95, colorHex, 'heavy');
    this.spawnDustPuff(x, 0.1, 6, 1.0);

    // Expanding semi-transparent energy dome
    const domeGeo = new THREE.SphereGeometry(0.9, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const domeMat = createEnergyCoreShader(colorHex, '#ffffff');
    domeMat.uniforms.uOpacity.value = 0.65;
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(x, 0.05, 0.1);
    this.scene.add(dome);
    this.effects.push({
      obj: dome,
      startedAt: performance.now(),
      durationMs: 420,
      update: (progress) => {
        const ease = 1 - Math.pow(1 - progress, 3);
        dome.scale.setScalar(0.5 + ease * scale * 0.9);
        domeMat.uniforms.uTime.value = progress * 2.0;
        domeMat.uniforms.uOpacity.value = (1 - progress) * 0.65;
      },
      dispose: () => {
        this.scene.remove(dome);
        domeGeo.dispose();
        domeMat.dispose();
      },
    });

    if (vfxKey === 'FROST_CRIMSON') {
      this.spawnGroundRune(x, '#bae6fd', '#ffffff', 2, scale * 0.95);
    } else if (vfxKey === 'SONIC_AMBER' || vfxKey === 'LULLABY_PINK') {
      this.spawnSoundWaves(x, 1.0, 1, colorHex);
      this.spawnSoundWaves(x, 1.0, -1, colorHex);
    } else if (vfxKey === 'NATURE_GREEN') {
      this.spawnRootSpikes(x - 0.6, 1, colorHex);
      this.spawnRootSpikes(x + 0.6, -1, colorHex);
    } else if (vfxKey === 'ARCANE_PURPLE' || vfxKey === 'PSYCHIC_GOLD') {
      this.spawnGroundRune(x, colorHex, '#ffffff', vfxKey === 'ARCANE_PURPLE' ? 0 : 1, scale * 0.95);
    }
  }

  spawnHealEffect(x: number) {
    this.spawnShockRing(x, 0.12, '#34d399', 1.6, true);
    const group = new THREE.Group();
    group.position.set(x, 0.25, 0.3);
    const disposables: Array<{ dispose: () => void }> = [];
    const motes: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; speed: number; angle: number }> = [];
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    disposables.push(geo);

    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#34d399' : '#d1fae5',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / 8) * Math.PI * 2;
      mesh.position.set(Math.cos(angle) * 0.68, Math.random() * 0.35, Math.sin(angle) * 0.35);
      group.add(mesh);
      motes.push({ mesh, mat, speed: 1.8 + Math.random() * 1.1, angle });
      disposables.push(mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 700,
      update: (progress, dt) => {
        for (const m of motes) {
          m.mesh.position.y += m.speed * dt;
          m.angle += dt * 2.4;
          m.mesh.position.x = Math.cos(m.angle) * (0.62 - progress * 0.18);
          m.mat.opacity = 0.9 * (1 - progress);
          m.mesh.rotation.y += dt * 4;
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Jagged glowing sky lightning bolt for Pikachu Thunder & Thunderbolt casts. */
  spawnLightningBolt(x: number, colorHex = '#facc15', scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, 0, 0.45);
    const disposables: Array<{ dispose: () => void }> = [];

    const segments = 9;
    const height = 8.4;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const y = height * (1 - i / segments);
      const jitter = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 0.95 * scale;
      pts.push(new THREE.Vector3(jitter, y, (Math.random() - 0.5) * 0.15));
    }

    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(outerMat, coreMat);

    for (let i = 0; i < segments; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const delta = new THREE.Vector3().subVectors(b, a);
      const len = delta.length();
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());

      const outerGeo = new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, len, 6);
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.position.copy(mid);
      outer.quaternion.copy(q);
      group.add(outer);
      disposables.push(outerGeo);

      const coreGeo = new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, len, 6);
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.copy(mid);
      core.quaternion.copy(q);
      group.add(core);
      disposables.push(coreGeo);
    }

    this.spawnShockRing(x, 0.08, colorHex, 2.4 * scale, true);
    this.spawnHitImpact(x, 0.35, colorHex, 'crit');
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 360,
      update: (progress) => {
        const flicker = progress < 0.45 ? (Math.sin(progress * 80) > -0.2 ? 1 : 0.35) : 1 - (progress - 0.45) / 0.55;
        outerMat.opacity = 0.88 * flicker;
        coreMat.opacity = 0.98 * flicker;
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Expanding acoustic arcs + floating musical diamonds for Jigglypuff, Gian, Shizuka. */
  spawnSoundWaves(x: number, y: number, facing: number, colorHex = '#f472b6') {
    const group = new THREE.Group();
    group.position.set(x + facing * 0.3, y, 0.4);
    const disposables: Array<{ dispose: () => void }> = [];
    const arcs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; delay: number }> = [];

    for (let i = 0; i < 3; i++) {
      const geo = new THREE.TorusGeometry(0.4 + i * 0.2, 0.032, 6, 20, Math.PI * 0.9);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#ffffff' : colorHex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const arc = new THREE.Mesh(geo, mat);
      arc.rotation.z = facing >= 0 ? -Math.PI * 0.45 : Math.PI * 0.55;
      group.add(arc);
      arcs.push({ mesh: arc, mat, delay: i * 0.14 });
      disposables.push(geo, mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 520,
      update: (progress) => {
        for (const a of arcs) {
          const lp = THREE.MathUtils.clamp((progress - a.delay) / (1 - a.delay), 0, 1);
          a.mesh.scale.setScalar(0.5 + lp * 2.1);
          a.mesh.position.x = facing * lp * 1.45;
          a.mat.opacity = 0.85 * (1 - lp);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Vibrating concentric mind-wave rings for Psyduck. */
  spawnPsychicRings(x: number, y: number, colorHex = '#fde047') {
    this.spawnShockRing(x, y + 0.45, colorHex, 2.2, false);
    this.spawnShockRing(x, y + 0.45, '#38bdf8', 1.45, false);
  }

  /** Rotating 4-point star sparkles for Kirby & Chiikawa Usagi. */
  spawnStarBurst(x: number, y: number, colorHex = '#fde047') {
    const group = new THREE.Group();
    group.position.set(x, y, 0.5);
    const disposables: Array<{ dispose: () => void }> = [];
    const stars: Array<{ mesh: THREE.Mesh; vx: number; vy: number; mat: THREE.MeshBasicMaterial }> = [];
    const geo = new THREE.OctahedronGeometry(0.13, 0);
    geo.scale(1, 1, 0.35);
    disposables.push(geo);

    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : '#ffffff',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / 8) * Math.PI * 2;
      group.add(mesh);
      stars.push({ mesh, vx: Math.cos(angle) * 2.8, vy: Math.sin(angle) * 2.8 + 0.6, mat });
      disposables.push(mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 420,
      update: (progress, dt) => {
        for (const s of stars) {
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.mesh.rotation.z += dt * 10;
          s.mat.opacity = 0.95 * (1 - progress);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** GLSL Ground Rune circle (0: arcane, 1: psychic, 2: frost, 3: sonic). */
  spawnGroundRune(x: number, colorHex: string, secondaryHex: string, patternMode: number, radius = 2.4) {
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    const mat = createGroundRuneShader(colorHex, secondaryHex, patternMode);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.03, 0);
    this.scene.add(mesh);

    this.effects.push({
      obj: mesh,
      startedAt: performance.now(),
      durationMs: 780,
      update: (progress) => {
        mat.uniforms.uTime.value = progress * 1.6;
        const pop = progress < 0.2 ? 0.4 + (progress / 0.2) * 0.6 : 1 + (progress - 0.2) * 0.2;
        mesh.scale.setScalar(pop);
        mat.uniforms.uOpacity.value = progress < 0.72 ? 0.92 : 0.92 * (1 - (progress - 0.72) / 0.28);
      },
      dispose: () => {
        this.scene.remove(mesh);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  /** True 5-point ExtrudeGeometry 3D star burst for Kirby & Chiikawa Usagi. */
  spawnExtrudedStars(x: number, y: number, colorHex = '#fde047') {
    const shape = new THREE.Shape();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 0.17 : 0.075;
      const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
    geo.translate(0, 0, -0.02);
    const group = new THREE.Group();
    group.position.set(x, y, 0.52);
    const disposables: Array<{ dispose: () => void }> = [geo];
    const stars: Array<{ mesh: THREE.Mesh; vx: number; vy: number; mat: THREE.MeshStandardMaterial }> = [];

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? colorHex : '#fef9c3',
        emissive: colorHex,
        emissiveIntensity: 1.45,
        roughness: 0.2,
        metalness: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      group.add(mesh);
      stars.push({ mesh, vx: Math.cos(ang) * 2.9, vy: Math.sin(ang) * 2.9 + 0.9, mat });
      disposables.push(mat);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 480,
      update: (progress, dt) => {
        for (const s of stars) {
          s.mesh.position.x += s.vx * dt;
          s.mesh.position.y += s.vy * dt;
          s.vy -= 3.8 * dt;
          s.mesh.rotation.z += dt * 9;
          s.mesh.rotation.y += dt * 6;
          s.mesh.scale.setScalar(1 - progress * 0.45);
          s.mat.emissiveIntensity = 1.45 * (1 - progress * 0.7);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Spinning beveled golden coins popping out of Mario's Super Jump Punch! */
  spawnSpinningCoins(x: number, y: number) {
    const geo = new THREE.CylinderGeometry(0.12, 0.12, 0.032, 16);
    const group = new THREE.Group();
    group.position.set(x, y, 0.55);
    const disposables: Array<{ dispose: () => void }> = [geo];
    const coins: Array<{ mesh: THREE.Mesh; vx: number; vy: number }> = [];
    const mat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 1.35,
      metalness: 0.9,
      roughness: 0.15,
    });
    disposables.push(mat);

    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      group.add(mesh);
      coins.push({ mesh, vx: (i - 1.5) * 0.9, vy: 3.4 + Math.random() * 1.1 });
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 560,
      update: (progress, dt) => {
        for (const c of coins) {
          c.mesh.position.x += c.vx * dt;
          c.mesh.position.y += c.vy * dt;
          c.vy -= 7.2 * dt;
          c.mesh.rotation.z += dt * 16;
          c.mesh.scale.setScalar(1 - Math.max(0, progress - 0.65) * 2.5);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Sculpted 3D rising musical notes for Jigglypuff, Gian, and Shizuka. */
  spawnMusicalNotes(x: number, y: number, facing: number, colorHex = '#f472b6') {
    const headGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const stemGeo = new THREE.BoxGeometry(0.025, 0.28, 0.025);
    const group = new THREE.Group();
    group.position.set(x + facing * 0.35, y, 0.5);
    const disposables: Array<{ dispose: () => void }> = [headGeo, stemGeo];
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    disposables.push(mat);

    const notes: Array<{ obj: THREE.Group; phase: number; speedX: number; speedY: number }> = [];
    for (let i = 0; i < 4; i++) {
      const n = new THREE.Group();
      const head = new THREE.Mesh(headGeo, mat);
      const stem = new THREE.Mesh(stemGeo, mat);
      stem.position.set(0.065, 0.14, 0);
      n.add(head, stem);
      n.position.set(i * facing * 0.15, i * 0.18, 0);
      group.add(n);
      notes.push({ obj: n, phase: i * 1.4, speedX: facing * (1.2 + i * 0.25), speedY: 1.15 + Math.random() * 0.6 });
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 680,
      update: (progress, dt) => {
        mat.opacity = 0.95 * (1 - progress);
        for (const n of notes) {
          n.obj.position.x += n.speedX * dt;
          n.obj.position.y += n.speedY * dt + Math.sin(progress * 14 + n.phase) * 0.015;
          n.obj.rotation.z = Math.sin(progress * 10 + n.phase) * 0.25;
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Erupting 3D thorny forest spikes for Mushroom Druid. */
  spawnRootSpikes(x: number, facing: number, colorHex = '#4ade80') {
    const geo = new THREE.ConeGeometry(0.14, 1.05, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: '#15803d',
      emissive: colorHex,
      emissiveIntensity: 0.7,
      roughness: 0.55,
    });
    const group = new THREE.Group();
    group.position.set(x + facing * 1.1, 0, 0.2);
    const disposables: Array<{ dispose: () => void }> = [geo, mat];
    const spikes: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(geo, mat);
      s.position.set((i - 1.5) * 0.42, -0.5, (Math.random() - 0.5) * 0.25);
      s.rotation.z = (i - 1.5) * -0.18;
      group.add(s);
      spikes.push(s);
    }

    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 560,
      update: (progress) => {
        const lift = progress < 0.28 ? progress / 0.28 : 1 - (progress - 0.28) / 0.72;
        spikes.forEach((s, i) => {
          s.position.y = -0.5 + Math.pow(lift, 0.7) * (0.85 + (i % 2) * 0.22);
        });
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Rising warm amber espresso steam puffs + crema swirl ring for Barista. */
  spawnSteamPuffs(x: number, y: number, colorHex = '#d97706') {
    const group = new THREE.Group();
    group.position.set(x, y + 0.1, 0.35);
    const disposables: Array<{ dispose: () => void }> = [];
    const geo = new THREE.SphereGeometry(0.18, 10, 8);
    disposables.push(geo);
    const puffs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number }> = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#fef3c7' : colorHex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((i - 2.5) * 0.22, Math.random() * 0.25, (Math.random() - 0.5) * 0.3);
      group.add(mesh);
      puffs.push({ mesh, mat, vx: (i - 2.5) * 0.35, vy: 1.45 + Math.random() * 0.9 });
      disposables.push(mat);
    }
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 620,
      update: (progress, dt) => {
        for (const p of puffs) {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.scale.setScalar(0.75 + progress * 1.45);
          p.mat.opacity = 0.45 * (1 - progress);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Fluttering golden glowing textbook pages for Nobita's Study Rain & Library Ult. */
  spawnStudyPages(x: number, y: number, facing: number, colorHex = '#facc15') {
    const geo = new THREE.PlaneGeometry(0.24, 0.32);
    const group = new THREE.Group();
    group.position.set(x, y + 0.35, 0.5);
    const disposables: Array<{ dispose: () => void }> = [geo];
    const pages: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number; spin: number }> = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#fef9c3' : colorHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);
      pages.push({
        mesh,
        mat,
        vx: facing * (1.1 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.2,
        vy: 1.5 + Math.random() * 1.6,
        spin: (Math.random() - 0.5) * 10,
      });
      disposables.push(mat);
    }
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 740,
      update: (progress, dt) => {
        for (const p of pages) {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.vy -= 3.2 * dt;
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.z += p.spin * 0.7 * dt;
          p.mat.opacity = 0.92 * (1 - progress);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Stacked futuristic translucent cyan air-pressure rings for Doraemon & Suneo. */
  spawnTechRings(x: number, y: number, facing: number, colorHex = '#38bdf8') {
    const group = new THREE.Group();
    group.position.set(x + facing * 0.35, y, 0.45);
    const disposables: Array<{ dispose: () => void }> = [];
    const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; delay: number }> = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.TorusGeometry(0.32 + i * 0.14, 0.028, 8, 22);
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#e0f2fe' : colorHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const r = new THREE.Mesh(geo, mat);
      r.rotation.y = Math.PI / 2;
      group.add(r);
      rings.push({ mesh: r, mat, delay: i * 0.12 });
      disposables.push(geo, mat);
    }
    this.scene.add(group);
    this.effects.push({
      obj: group,
      startedAt: performance.now(),
      durationMs: 460,
      update: (progress) => {
        for (const r of rings) {
          const lp = THREE.MathUtils.clamp((progress - r.delay) / (1 - r.delay), 0, 1);
          r.mesh.position.x = facing * lp * 1.9;
          r.mesh.scale.setScalar(0.65 + lp * 1.4);
          r.mat.opacity = 0.88 * (1 - lp);
        }
      },
      dispose: () => {
        this.scene.remove(group);
        disposables.forEach((d) => d.dispose());
      },
    });
  }

  /** Dispatch character-flavored signature cast VFX cue. */
  spawnSignatureCastCue(
    flavor: SignatureVfxFlavor,
    x: number,
    y: number,
    facing: number,
    colorHex: string,
  ) {
    if (flavor === 'lightning') {
      this.spawnLightningBolt(x + facing * 1.4, colorHex, 0.75);
    } else if (flavor === 'soundwave' || flavor === 'petals') {
      this.spawnSoundWaves(x, y, facing, colorHex);
      this.spawnMusicalNotes(x, y, facing, colorHex);
      this.spawnGroundRune(x, colorHex, '#ffffff', 3, 2.0);
    } else if (flavor === 'psychic') {
      this.spawnPsychicRings(x, y, colorHex);
      this.spawnGroundRune(x, colorHex, '#38bdf8', 1, 2.3);
    } else if (flavor === 'stars') {
      this.spawnExtrudedStars(x + facing * 0.4, y, colorHex);
    } else if (flavor === 'fire_coin') {
      this.spawnSpinningCoins(x + facing * 0.35, y + 0.35);
    } else if (flavor === 'solar_plasma') {
      this.spawnGroundRune(x, '#fb923c', '#38bdf8', 0, 2.3);
      this.spawnTechRings(x, y, facing, '#fb923c');
    } else if (flavor === 'espresso_steam') {
      this.spawnSteamPuffs(x + facing * 0.3, y, colorHex);
      this.spawnShockRing(x, 0.08, '#f59e0b', 1.85, true);
    } else if (flavor === 'moon_blade') {
      this.spawnCrescentSlash(x, y, facing, 'claw_x', '#e2e8f0', '#64748b', 1.72);
      this.spawnGroundRune(x, '#94a3b8', '#e2e8f0', 1, 1.9);
    } else if (flavor === 'azure_blossom') {
      this.spawnCrescentSlash(x, y, facing, 'diag_up', '#60a5fa', '#eff6ff', 1.75);
      this.spawnStudyPages(x, y - 0.1, facing, '#93c5fd');
    } else if (flavor === 'seismic_earth') {
      this.spawnGroundCrack(x, '#2dd4bf', '#fef3c7', 2.4);
      this.spawnDustPuff(x, 0.1, 6, 1.15);
    } else if (flavor === 'focus_ink') {
      this.spawnGroundRune(x, colorHex, '#dbeafe', 0, 2.1);
      this.spawnDashStreak(x, y - 0.3, facing, colorHex);
    } else if (flavor === 'study_pages') {
      this.spawnStudyPages(x, y, facing, colorHex);
      this.spawnShockRing(x, y, '#facc15', 1.35, false);
    } else if (flavor === 'tech_air') {
      this.spawnTechRings(x, y, facing, colorHex);
      this.spawnGroundRune(x, colorHex, '#e0f2fe', 0, 2.0);
    } else if (flavor === 'arcane') {
      this.spawnGroundRune(x, colorHex, '#e9d5ff', 0, 2.6);
      this.spawnShockRing(x, y, colorHex, 1.5, false);
    } else if (flavor === 'frost') {
      this.spawnGroundRune(x, '#bae6fd', '#ffffff', 2, 2.4);
    } else if (flavor === 'nature') {
      this.spawnRootSpikes(x, facing, colorHex);
      this.spawnGroundRune(x, colorHex, '#bbf7d0', 0, 2.2);
    } else if (flavor === 'shadow') {
      this.spawnGroundRune(x, colorHex, '#1e1b4b', 1, 2.1);
      this.spawnShockRing(x, y, colorHex, 1.5, false);
    } else if (flavor === 'water') {
      this.spawnTechRings(x, y, facing, '#38bdf8');
      this.spawnShockRing(x, 0.1, '#7dd3fc', 1.8, true);
    } else if (flavor === 'spore') {
      this.spawnSteamPuffs(x, y, colorHex);
      this.spawnShockRing(x, 0.12, '#fb7185', 1.75, true);
    }
  }

  update(dt: number, nowMs: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      const progress = (nowMs - fx.startedAt) / fx.durationMs;
      if (progress >= 1) {
        fx.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      fx.update(progress, dt);
    }
  }

  dispose() {
    for (const fx of this.effects) {
      fx.dispose();
    }
    this.effects = [];
  }
}
