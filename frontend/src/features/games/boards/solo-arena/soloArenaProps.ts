import * as THREE from 'three';

export type CombatPropKind =
  | 'piko_hammer'
  | 'air_cannon'
  | 'dorayaki'
  | 'yaha_stick'
  | 'microphone'
  | 'violin'
  | 'rc_controller'
  | 'book'
  | 'slingshot'
  | 'ruler_blade'
  | 'katana'
  | 'witch_staff'
  | 'plasma_gun'
  | 'gift_sack'
  | 'snow_bell'
  | 'espresso_pitcher'
  | 'latte_cup'
  | 'root_staff'
  | 'fountain_pen'
  | 'one_up_shroom'
  | 'violin_bow'
  | 'take_copter'
  | 'rc_drone'
  | 'twin_claw'
  | 'fire_orb'
  | 'portafilter'
  | 'pomodoro_halo'
  | 'desk_lamp'
  | 'sasumata'
  | 'baseball_bat'
  | 'megaphone'
  | 'shock_gun'
  | 'small_light'
  | 'anywhere_door'
  | 'marker_mic'
  | 'squirtle_shades'
  | 'katana_saya'
  | 'spell_grimoire';

export type PropMountTarget = 'left' | 'right' | 'head' | 'back';

export type PropGripMode =
  | 'sword'
  | 'forearm_gun'
  | 'violin_body'
  | 'scabbard'
  | 'hanging_sack'
  | 'upright_item'
  | 'head_crown'
  | 'head_visor'
  | 'hover_companion'
  | 'back_halo';

export const ALL_COMBAT_PROP_KINDS: readonly CombatPropKind[] = [
  'piko_hammer',
  'air_cannon',
  'dorayaki',
  'yaha_stick',
  'microphone',
  'violin',
  'rc_controller',
  'book',
  'slingshot',
  'ruler_blade',
  'katana',
  'witch_staff',
  'plasma_gun',
  'gift_sack',
  'snow_bell',
  'espresso_pitcher',
  'latte_cup',
  'root_staff',
  'fountain_pen',
  'one_up_shroom',
  'violin_bow',
  'take_copter',
  'rc_drone',
  'twin_claw',
  'fire_orb',
  'portafilter',
  'pomodoro_halo',
  'desk_lamp',
  'sasumata',
  'baseball_bat',
  'megaphone',
  'shock_gun',
  'small_light',
  'anywhere_door',
  'marker_mic',
  'squirtle_shades',
  'katana_saya',
  'spell_grimoire',
];

const PROP_GRIP_MODE: Record<CombatPropKind, PropGripMode> = {
  piko_hammer: 'sword',
  yaha_stick: 'sword',
  ruler_blade: 'sword',
  katana: 'sword',
  witch_staff: 'sword',
  root_staff: 'sword',
  fountain_pen: 'sword',
  violin_bow: 'sword',
  sasumata: 'sword',
  baseball_bat: 'sword',

  air_cannon: 'forearm_gun',
  plasma_gun: 'forearm_gun',
  shock_gun: 'forearm_gun',
  small_light: 'forearm_gun',
  slingshot: 'forearm_gun',
  rc_controller: 'forearm_gun',
  desk_lamp: 'forearm_gun',
  twin_claw: 'forearm_gun',

  violin: 'violin_body',
  katana_saya: 'scabbard',
  gift_sack: 'hanging_sack',

  dorayaki: 'upright_item',
  microphone: 'upright_item',
  marker_mic: 'upright_item',
  megaphone: 'upright_item',
  book: 'upright_item',
  snow_bell: 'upright_item',
  espresso_pitcher: 'upright_item',
  latte_cup: 'upright_item',
  portafilter: 'upright_item',
  one_up_shroom: 'upright_item',
  fire_orb: 'upright_item',

  take_copter: 'head_crown',
  squirtle_shades: 'head_visor',

  rc_drone: 'hover_companion',
  spell_grimoire: 'hover_companion',
  anywhere_door: 'hover_companion',

  pomodoro_halo: 'back_halo',
};

type BuiltProp = {
  group: THREE.Group;
  baseLocal: THREE.Vector3;
  tipLocal: THREE.Vector3;
  gripMode: PropGripMode;
  disposables: Array<{ dispose: () => void }>;
  tintMat?: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  spinParts?: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }>;
  localOffset?: THREE.Vector3;
};

function track<T extends { dispose: () => void }>(list: Array<{ dispose: () => void }>, item: T): T {
  list.push(item);
  return item;
}

function stdMat(
  disposables: Array<{ dispose: () => void }>,
  color: string,
  opts: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number } = {},
) {
  return track(
    disposables,
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.45,
      metalness: opts.metalness ?? 0.15,
      emissive: opts.emissive ?? '#000000',
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    }),
  );
}

function buildPropMesh(kind: CombatPropKind): BuiltProp {
  const group = new THREE.Group();
  const d: Array<{ dispose: () => void }> = [];
  let baseLocal = new THREE.Vector3(0, 0.08, 0);
  let tipLocal = new THREE.Vector3(0, 0.55, 0);
  let tintMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | undefined;
  let spinParts: BuiltProp['spinParts'];
  let localOffset: THREE.Vector3 | undefined;

  switch (kind) {
    case 'piko_hammer': {
      // Sculpted Doraemon Piko Hammer using LatheGeometry barrel + beveled shock caps
      const handle = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.024, 0.03, 0.44, 12)),
        stdMat(d, '#b45309', { roughness: 0.65 }),
      );
      handle.position.y = 0.2;
      const lathePts = [
        new THREE.Vector2(0.0, -0.155),
        new THREE.Vector2(0.118, -0.155),
        new THREE.Vector2(0.128, -0.11),
        new THREE.Vector2(0.105, -0.05),
        new THREE.Vector2(0.114, 0.0),
        new THREE.Vector2(0.105, 0.05),
        new THREE.Vector2(0.128, 0.11),
        new THREE.Vector2(0.118, 0.155),
        new THREE.Vector2(0.0, 0.155),
      ];
      const head = new THREE.Mesh(
        track(d, new THREE.LatheGeometry(lathePts, 18)),
        stdMat(d, '#ef4444', { roughness: 0.3, metalness: 0.08 }),
      );
      head.rotation.z = Math.PI / 2;
      head.position.y = 0.46;
      const capMat = stdMat(d, '#facc15', { roughness: 0.22, emissive: '#eab308', emissiveIntensity: 0.72 });
      const capGeo = track(d, new THREE.CylinderGeometry(0.12, 0.12, 0.032, 18));
      const capL = new THREE.Mesh(capGeo, capMat);
      capL.rotation.z = Math.PI / 2;
      capL.position.set(0.15, 0.46, 0);
      const capR = new THREE.Mesh(capGeo, capMat);
      capR.rotation.z = Math.PI / 2;
      capR.position.set(-0.15, 0.46, 0);
      group.add(handle, head, capL, capR);
      baseLocal = new THREE.Vector3(0, 0.28, 0);
      tipLocal = new THREE.Vector3(0, 0.62, 0);
      tintMat = capMat;
      break;
    }
    case 'air_cannon': {
      // Sculpted futuristic LatheGeometry tapered Air Cannon with HDR glowing muzzle core
      const cannonPts = [
        new THREE.Vector2(0.15, 0.0),
        new THREE.Vector2(0.155, 0.09),
        new THREE.Vector2(0.132, 0.22),
        new THREE.Vector2(0.118, 0.42),
        new THREE.Vector2(0.13, 0.46),
        new THREE.Vector2(0.088, 0.46),
      ];
      const body = new THREE.Mesh(
        track(d, new THREE.LatheGeometry(cannonPts, 20)),
        stdMat(d, '#cbd5e1', { metalness: 0.78, roughness: 0.2 }),
      );
      const collar = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.14, 0.02, 8, 22)),
        stdMat(d, '#1e293b', { metalness: 0.72, roughness: 0.3 }),
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.12;
      const ringMat = stdMat(d, '#7dd3fc', { emissive: '#38bdf8', emissiveIntensity: 1.55, roughness: 0.15 });
      const ring = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.11, 0.024, 10, 24)), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.45;
      const core = new THREE.Mesh(track(d, new THREE.CircleGeometry(0.082, 18)), ringMat);
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.455;
      group.add(body, collar, ring, core);
      tipLocal = new THREE.Vector3(0, 0.5, 0);
      tintMat = ringMat;
      break;
    }
    case 'dorayaki': {
      // Sweet pancake disc
      const top = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.12, 0.13, 0.045, 18)), stdMat(d, '#d97706', { roughness: 0.62 }));
      top.position.y = 0.03;
      const filling = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.115, 0.115, 0.022, 18)), stdMat(d, '#451a03', { roughness: 0.8 }));
      const bot = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.13, 0.115, 0.04, 18)), stdMat(d, '#b45309', { roughness: 0.62 }));
      bot.position.y = -0.025;
      group.add(top, filling, bot);
      tipLocal = new THREE.Vector3(0, 0.08, 0);
      break;
    }
    case 'yaha_stick': {
      // Chiikawa Usagi's golden battle stick with glowing end tips
      const shaft = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.022, 0.022, 0.78, 12)), stdMat(d, '#fde047', { roughness: 0.3, emissive: '#eab308', emissiveIntensity: 0.45 }));
      shaft.position.y = 0.28;
      const tipMat = stdMat(d, '#fef9c3', { emissive: '#facc15', emissiveIntensity: 1.0 });
      const tip = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.042, 12, 12)), tipMat);
      tip.position.y = 0.68;
      const pom = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.032, 10, 10)), tipMat);
      pom.position.y = -0.1;
      group.add(shaft, tip, pom);
      baseLocal = new THREE.Vector3(0, 0.1, 0);
      tipLocal = new THREE.Vector3(0, 0.72, 0);
      tintMat = tipMat;
      break;
    }
    case 'microphone': {
      // Versatile mic (tinted pink for Jigglypuff, amber/silver for Gian)
      const handle = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.024, 0.02, 0.22, 12)), stdMat(d, '#334155', { metalness: 0.6, roughness: 0.32 }));
      handle.position.y = 0.1;
      const meshMat = stdMat(d, '#f9a8d4', { metalness: 0.45, roughness: 0.35, emissive: '#f472b6', emissiveIntensity: 0.35 });
      const head = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.056, 14, 14)), meshMat);
      head.position.y = 0.24;
      group.add(handle, head);
      tipLocal = new THREE.Vector3(0, 0.28, 0);
      tintMat = meshMat;
      break;
    }
    case 'violin': {
      // Sculpted figure-8 ExtrudeGeometry violin body + neck + arched bow
      const woodMat = stdMat(d, '#b45309', { roughness: 0.34, metalness: 0.1 });
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(0, -0.02);
      bodyShape.bezierCurveTo(0.14, -0.02, 0.15, 0.12, 0.055, 0.15);
      bodyShape.bezierCurveTo(0.035, 0.17, 0.035, 0.2, 0.06, 0.22);
      bodyShape.bezierCurveTo(0.115, 0.25, 0.105, 0.34, 0, 0.34);
      bodyShape.bezierCurveTo(-0.105, 0.34, -0.115, 0.25, -0.06, 0.22);
      bodyShape.bezierCurveTo(-0.035, 0.2, -0.035, 0.17, -0.055, 0.15);
      bodyShape.bezierCurveTo(-0.15, 0.12, -0.14, -0.02, 0, -0.02);
      const bodyGeo = track(
        d,
        new THREE.ExtrudeGeometry(bodyShape, {
          depth: 0.036,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
          curveSegments: 10,
        }),
      );
      bodyGeo.translate(0, 0, -0.018);
      const bodyMesh = new THREE.Mesh(bodyGeo, woodMat);
      const neck = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.026, 0.25, 0.026)), stdMat(d, '#451a03'));
      neck.position.y = 0.42;
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, 0.18, 0.06),
        new THREE.Vector3(0.02, 0.22, 0.075),
        new THREE.Vector3(0.28, 0.24, 0.06),
      ]);
      const bow = new THREE.Mesh(
        track(d, new THREE.TubeGeometry(bowCurve, 12, 0.007, 6, false)),
        stdMat(d, '#fef3c7', { emissive: '#f472b6', emissiveIntensity: 0.8 }),
      );
      group.add(bodyMesh, neck, bow);
      tipLocal = new THREE.Vector3(0, 0.56, 0);
      break;
    }
    case 'rc_controller': {
      // Suneo's teal RC remote with silver whip antenna
      const bodyMat = stdMat(d, '#0ea5e9', { roughness: 0.3, metalness: 0.4 });
      const body = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.2, 0.14, 0.08)), bodyMat);
      body.position.y = 0.08;
      const stickGeo = track(d, new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8));
      const stickMat = stdMat(d, '#0f172a');
      const sL = new THREE.Mesh(stickGeo, stickMat);
      sL.position.set(-0.048, 0.09, 0.055);
      sL.rotation.x = Math.PI / 2;
      const sR = new THREE.Mesh(stickGeo, stickMat);
      sR.position.set(0.048, 0.09, 0.055);
      sR.rotation.x = Math.PI / 2;
      const antenna = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.007, 0.01, 0.36, 8)), stdMat(d, '#e2e8f0', { metalness: 0.85, roughness: 0.18 }));
      antenna.position.set(0.04, 0.31, 0);
      group.add(body, sL, sR, antenna);
      tipLocal = new THREE.Vector3(0.04, 0.49, 0);
      tintMat = bodyMat;
      break;
    }
    case 'book': {
      // Hardcover textbook for Nobita
      const cover = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.22, 0.3, 0.055)), stdMat(d, '#1d4ed8', { roughness: 0.52 }));
      cover.position.y = 0.15;
      const pages = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.2, 0.28, 0.042)), stdMat(d, '#fef9c3', { roughness: 0.8 }));
      pages.position.set(0.012, 0.15, 0);
      group.add(cover, pages);
      tipLocal = new THREE.Vector3(0, 0.3, 0);
      break;
    }
    case 'slingshot': {
      // Smooth curved TubeGeometry Y-fork slingshot with glowing yellow elastic band
      const wood = stdMat(d, '#92400e', { roughness: 0.68 });
      const stem = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.02, 0.024, 0.16, 10)), wood);
      stem.position.y = 0.07;
      const forkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.095, 0.3, 0),
        new THREE.Vector3(-0.065, 0.2, 0),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(0.065, 0.2, 0),
        new THREE.Vector3(0.095, 0.3, 0),
      ]);
      const fork = new THREE.Mesh(track(d, new THREE.TubeGeometry(forkCurve, 16, 0.017, 8, false)), wood);
      const bandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.095, 0.3, 0),
        new THREE.Vector3(0, 0.29, -0.055),
        new THREE.Vector3(0.095, 0.3, 0),
      ]);
      const band = new THREE.Mesh(
        track(d, new THREE.TubeGeometry(bandCurve, 12, 0.008, 6, false)),
        stdMat(d, '#fde047', { emissive: '#eab308', emissiveIntensity: 0.9 }),
      );
      group.add(stem, fork, band);
      tipLocal = new THREE.Vector3(0, 0.33, 0);
      break;
    }
    case 'ruler_blade': {
      // Crisp geometric beveled emerald ruler-blade with gold guard and graduation glow
      const handle = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.022, 0.024, 0.18, 12)), stdMat(d, '#0f172a', { metalness: 0.65, roughness: 0.28 }));
      handle.position.y = 0.06;
      const guard = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.14, 0.022, 0.044)), stdMat(d, '#fbbf24', { metalness: 0.88, roughness: 0.18 }));
      guard.position.y = 0.155;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.026, 0.16);
      bladeShape.lineTo(0.028, 0.16);
      bladeShape.lineTo(0.022, 0.76);
      bladeShape.lineTo(0, 0.84);
      bladeShape.lineTo(-0.026, 0.76);
      bladeShape.closePath();
      const bladeGeo = track(
        d,
        new THREE.ExtrudeGeometry(bladeShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }),
      );
      bladeGeo.translate(0, 0, -0.006);
      const bladeMat = stdMat(d, '#4ade80', { metalness: 0.45, roughness: 0.16, emissive: '#22c55e', emissiveIntensity: 1.05 });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      group.add(handle, guard, blade);
      baseLocal = new THREE.Vector3(0, 0.18, 0);
      tipLocal = new THREE.Vector3(0, 0.84, 0);
      tintMat = bladeMat;
      break;
    }
    case 'katana': {
      // True curved beveled ExtrudeGeometry anime katana with ornate gold tsuba
      const grip = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.02, 0.022, 0.22, 10)), stdMat(d, '#1e3a8a', { roughness: 0.58 }));
      grip.position.y = 0.06;
      const tsuba = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.068, 0.068, 0.018, 16)), stdMat(d, '#f59e0b', { metalness: 0.9, roughness: 0.18 }));
      tsuba.position.y = 0.18;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(-0.018, 0.19);
      bladeShape.quadraticCurveTo(-0.024, 0.65, -0.002, 1.09);
      bladeShape.quadraticCurveTo(0.03, 0.98, 0.026, 0.62);
      bladeShape.lineTo(0.022, 0.19);
      bladeShape.closePath();
      const bladeGeo = track(
        d,
        new THREE.ExtrudeGeometry(bladeShape, {
          depth: 0.01,
          bevelEnabled: true,
          bevelThickness: 0.003,
          bevelSize: 0.003,
          bevelSegments: 2,
          curveSegments: 10,
        }),
      );
      bladeGeo.translate(0, 0, -0.005);
      const bladeMat = stdMat(d, '#e0f2fe', { metalness: 0.88, roughness: 0.1, emissive: '#60a5fa', emissiveIntensity: 1.05 });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.y = Math.PI / 2;
      group.add(grip, tsuba, blade);
      baseLocal = new THREE.Vector3(0, 0.2, 0);
      tipLocal = new THREE.Vector3(0, 1.09, 0.01);
      tintMat = bladeMat;
      break;
    }
    case 'witch_staff': {
      // Curved TubeGeometry crescent-moon staff with glowing HDR purple crystal
      const shaftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.14, 0),
        new THREE.Vector3(0.025, 0.25, 0),
        new THREE.Vector3(-0.015, 0.62, 0),
        new THREE.Vector3(0, 0.84, 0),
      ]);
      const shaft = new THREE.Mesh(
        track(d, new THREE.TubeGeometry(shaftCurve, 18, 0.022, 8, false)),
        stdMat(d, '#3b0764', { roughness: 0.55 }),
      );
      const ring = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.12, 0.024, 10, 24, Math.PI * 1.48)),
        stdMat(d, '#f59e0b', { metalness: 0.82, roughness: 0.22 }),
      );
      ring.position.y = 0.95;
      ring.rotation.z = -0.35;
      const gemMat = stdMat(d, '#e9d5ff', { emissive: '#a855f7', emissiveIntensity: 1.75 });
      const gem = new THREE.Mesh(track(d, new THREE.OctahedronGeometry(0.078, 0)), gemMat);
      gem.position.y = 0.95;
      group.add(shaft, ring, gem);
      baseLocal = new THREE.Vector3(0, 0.42, 0);
      tipLocal = new THREE.Vector3(0, 1.06, 0);
      tintMat = gemMat;
      break;
    }
    case 'plasma_gun': {
      // Sleek orbital plasma rifle with glowing heatsink vents & HDR muzzle core
      const grip = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.06, 0.14, 0.08)), stdMat(d, '#1e293b', { metalness: 0.5, roughness: 0.4 }));
      grip.position.set(0, 0.04, -0.02);
      const body = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.11, 0.34, 0.13)), stdMat(d, '#f1f5f9', { metalness: 0.55, roughness: 0.22 }));
      body.position.set(0, 0.22, 0.04);
      const stripe = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.118, 0.18, 0.04)), stdMat(d, '#fb923c', { emissive: '#f97316', emissiveIntensity: 1.25 }));
      stripe.position.set(0, 0.24, 0.06);
      const barrel = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.036, 0.052, 0.26, 14)), stdMat(d, '#334155', { metalness: 0.85, roughness: 0.18 }));
      barrel.position.set(0, 0.46, 0.04);
      const coil = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.056, 0.012, 8, 18)), stdMat(d, '#fb923c', { emissive: '#f97316', emissiveIntensity: 1.4 }));
      coil.rotation.x = Math.PI / 2;
      coil.position.set(0, 0.42, 0.04);
      const glowMat = stdMat(d, '#fef08a', { emissive: '#fb923c', emissiveIntensity: 2.0 });
      const muzzle = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.052, 12, 12)), glowMat);
      muzzle.position.set(0, 0.59, 0.04);
      group.add(grip, body, stripe, barrel, coil, muzzle);
      baseLocal = new THREE.Vector3(0, 0.28, 0.04);
      tipLocal = new THREE.Vector3(0, 0.61, 0.04);
      tintMat = glowMat;
      break;
    }
    case 'gift_sack': {
      // Plump red Santa sack hanging realistically downward from its gold-cord grip tie
      const tie = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.085, 0.02, 8, 16)), stdMat(d, '#facc15', { metalness: 0.6 }));
      tie.rotation.x = Math.PI / 2;
      tie.position.y = 0.04;
      const cinch = new THREE.Mesh(track(d, new THREE.ConeGeometry(0.09, 0.12, 14)), stdMat(d, '#dc2626', { roughness: 0.72 }));
      cinch.position.y = 0.11;
      cinch.rotation.x = Math.PI;
      const bag = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.24, 14, 12)), stdMat(d, '#dc2626', { roughness: 0.72 }));
      bag.scale.set(0.95, 1.15, 0.88);
      bag.position.y = 0.3;
      const trim = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.11, 0.018, 6, 16)), stdMat(d, '#fef2f2', { roughness: 0.9 }));
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.06;
      group.add(bag, cinch, tie, trim);
      baseLocal = new THREE.Vector3(0, 0.05, 0);
      tipLocal = new THREE.Vector3(0, 0.54, 0);
      break;
    }
    case 'snow_bell': {
      // Golden holiday bell
      const bellMat = stdMat(d, '#facc15', { metalness: 0.85, roughness: 0.18, emissive: '#ca8a04', emissiveIntensity: 0.35 });
      const bell = new THREE.Mesh(track(d, new THREE.ConeGeometry(0.11, 0.18, 16)), bellMat);
      bell.position.y = 0.16;
      const handle = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8)), stdMat(d, '#dc2626'));
      handle.position.y = 0.05;
      group.add(bell, handle);
      tipLocal = new THREE.Vector3(0, 0.26, 0);
      tintMat = bellMat;
      break;
    }
    case 'espresso_pitcher': {
      // Brushed steel espresso pitcher
      const pitcher = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.085, 0.11, 0.22, 16)), stdMat(d, '#e2e8f0', { metalness: 0.88, roughness: 0.2 }));
      pitcher.position.y = 0.14;
      const coffee = new THREE.Mesh(track(d, new THREE.CircleGeometry(0.08, 14)), stdMat(d, '#78350f', { roughness: 0.35 }));
      coffee.rotation.x = -Math.PI / 2;
      coffee.position.y = 0.252;
      group.add(pitcher, coffee);
      tipLocal = new THREE.Vector3(0, 0.28, 0);
      break;
    }
    case 'latte_cup': {
      // Warm ceramic mug
      const cup = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.085, 0.072, 0.16, 14)), stdMat(d, '#fef3c7', { roughness: 0.35 }));
      cup.position.y = 0.1;
      const foam = new THREE.Mesh(track(d, new THREE.CircleGeometry(0.078, 14)), stdMat(d, '#d97706', { roughness: 0.6 }));
      foam.rotation.x = -Math.PI / 2;
      foam.position.y = 0.182;
      group.add(cup, foam);
      tipLocal = new THREE.Vector3(0, 0.22, 0);
      break;
    }
    case 'root_staff': {
      // Sculpted gnarled TubeGeometry forest guardian staff with glowing emerald orb
      const gnarled = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.14, 0),
        new THREE.Vector3(-0.032, 0.22, 0.02),
        new THREE.Vector3(0.035, 0.56, -0.02),
        new THREE.Vector3(-0.015, 0.88, 0.01),
      ]);
      const wood = new THREE.Mesh(
        track(d, new THREE.TubeGeometry(gnarled, 20, 0.028, 8, false)),
        stdMat(d, '#713f12', { roughness: 0.82 }),
      );
      const orbMat = stdMat(d, '#bbf7d0', { emissive: '#22c55e', emissiveIntensity: 1.65 });
      const orb = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.095, 16, 16)), orbMat);
      orb.position.y = 0.96;
      const crown = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.115, 0.02, 6, 16)), stdMat(d, '#854d0e'));
      crown.position.y = 0.92;
      crown.rotation.x = Math.PI / 3;
      group.add(wood, orb, crown);
      baseLocal = new THREE.Vector3(0, 0.42, 0);
      tipLocal = new THREE.Vector3(0, 1.06, 0);
      tintMat = orbMat;
      break;
    }
    case 'fountain_pen': {
      // Oversized focus fountain pen with metallic clip ring & glowing ink nib
      const body = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.03, 0.034, 0.46, 14)), stdMat(d, '#1d4ed8', { metalness: 0.55, roughness: 0.2 }));
      body.position.y = 0.22;
      const ring = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.034, 0.008, 8, 16)), stdMat(d, '#fbbf24', { metalness: 0.9, roughness: 0.16 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.44;
      const nibMat = stdMat(d, '#fde047', { metalness: 0.92, roughness: 0.14, emissive: '#38bdf8', emissiveIntensity: 0.75 });
      const nib = new THREE.Mesh(track(d, new THREE.ConeGeometry(0.036, 0.18, 4)), nibMat);
      nib.position.y = 0.54;
      group.add(body, ring, nib);
      baseLocal = new THREE.Vector3(0, 0.14, 0);
      tipLocal = new THREE.Vector3(0, 0.63, 0);
      tintMat = nibMat;
      break;
    }
    case 'one_up_shroom': {
      // Bright green 1-Up mushroom for Toad Skill 2
      const stem = new THREE.Mesh(track(d, new THREE.CylinderGeometry(0.068, 0.08, 0.12, 12)), stdMat(d, '#fef3c7', { roughness: 0.6 }));
      stem.position.y = 0.06;
      const capMat = stdMat(d, '#22c55e', { roughness: 0.3, emissive: '#16a34a', emissiveIntensity: 0.4 });
      const cap = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)), capMat);
      cap.position.y = 0.11;
      const spotMat = stdMat(d, '#ffffff', { roughness: 0.4 });
      const spotGeo = track(d, new THREE.SphereGeometry(0.04, 8, 8));
      const sp1 = new THREE.Mesh(spotGeo, spotMat);
      sp1.position.set(0.08, 0.17, 0.08);
      const sp2 = new THREE.Mesh(spotGeo, spotMat);
      sp2.position.set(-0.08, 0.17, -0.05);
      group.add(stem, cap, sp1, sp2);
      tipLocal = new THREE.Vector3(0, 0.26, 0);
      tintMat = capMat;
      break;
    }
    case 'violin_bow': {
      // Sleek arched wooden bow with glowing rose-pink horsehair ribbon
      const stickCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.06, 0),
        new THREE.Vector3(0, 0.22, -0.032),
        new THREE.Vector3(0, 0.54, -0.025),
        new THREE.Vector3(0, 0.72, 0.015),
      ]);
      const stick = new THREE.Mesh(
        track(d, new THREE.TubeGeometry(stickCurve, 16, 0.012, 8, false)),
        stdMat(d, '#78350f', { roughness: 0.32, metalness: 0.12 }),
      );
      const hairMat = stdMat(d, '#fbcfe8', { emissive: '#f472b6', emissiveIntensity: 1.05, roughness: 0.2 });
      const hair = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.005, 0.005, 0.72, 6)),
        hairMat,
      );
      hair.position.set(0, 0.33, 0.014);
      const frog = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.028, 0.055, 0.03)),
        stdMat(d, '#facc15', { metalness: 0.85, roughness: 0.18 }),
      );
      frog.position.set(0, 0.0, 0);
      group.add(stick, hair, frog);
      baseLocal = new THREE.Vector3(0, 0.06, 0);
      tipLocal = new THREE.Vector3(0, 0.74, 0.01);
      tintMat = hairMat;
      break;
    }
    case 'take_copter': {
      // Doraemon's golden bamboo-copter mast + spinning twin rotor blades
      const baseCap = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.068, 0.088, 0.055, 16)),
        stdMat(d, '#facc15', { roughness: 0.26, metalness: 0.22 }),
      );
      baseCap.position.y = 0.03;
      const mast = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10)),
        stdMat(d, '#eab308', { roughness: 0.25, metalness: 0.35 }),
      );
      mast.position.y = 0.17;
      const rotorHub = new THREE.Group();
      rotorHub.position.y = 0.29;
      const bladeMat = stdMat(d, '#fef08a', { emissive: '#f59e0b', emissiveIntensity: 0.7, roughness: 0.2 });
      const bladeGeo = track(d, new THREE.BoxGeometry(0.68, 0.018, 0.068));
      const b1 = new THREE.Mesh(bladeGeo, bladeMat);
      const b2 = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.068, 0.018, 0.68)), bladeMat);
      const tipCap = new THREE.Mesh(
        track(d, new THREE.SphereGeometry(0.036, 10, 10)),
        stdMat(d, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 1.25 }),
      );
      rotorHub.add(b1, b2, tipCap);
      group.add(baseCap, mast, rotorHub);
      baseLocal = new THREE.Vector3(0, 0.06, 0);
      tipLocal = new THREE.Vector3(0, 0.34, 0);
      tintMat = bladeMat;
      spinParts = [{ obj: rotorHub, axis: 'y', speed: 28 }];
      localOffset = new THREE.Vector3(0, 0.28, 0);
      break;
    }
    case 'rc_drone': {
      // Suneo's hovering teal-and-silver twin-rotor mecha quadcopter
      const hull = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.24, 0.1, 0.2)),
        stdMat(d, '#0ea5e9', { metalness: 0.58, roughness: 0.24 }),
      );
      const visorMat = stdMat(d, '#e0f2fe', { emissive: '#38bdf8', emissiveIntensity: 1.85 });
      const visor = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.18, 0.042, 0.03)), visorMat);
      visor.position.set(0, 0, 0.1);
      const armGeo = track(d, new THREE.BoxGeometry(0.46, 0.022, 0.035));
      const armMat = stdMat(d, '#334155', { metalness: 0.72, roughness: 0.28 });
      const armL = new THREE.Mesh(armGeo, armMat);
      armL.rotation.y = Math.PI * 0.22;
      const armR = new THREE.Mesh(armGeo, armMat);
      armR.rotation.y = -Math.PI * 0.22;
      group.add(hull, visor, armL, armR);

      const spinList: NonNullable<BuiltProp['spinParts']> = [];
      const rotorGeo = track(d, new THREE.BoxGeometry(0.18, 0.01, 0.032));
      const rotorMat = stdMat(d, '#bae6fd', { emissive: '#38bdf8', emissiveIntensity: 0.9 });
      for (const sx of [-0.18, 0.18]) {
        for (const sz of [-0.14, 0.14]) {
          const hub = new THREE.Group();
          hub.position.set(sx, 0.042, sz);
          const rA = new THREE.Mesh(rotorGeo, rotorMat);
          const rB = new THREE.Mesh(rotorGeo, rotorMat);
          rB.rotation.y = Math.PI / 2;
          hub.add(rA, rB);
          group.add(hub);
          spinList.push({ obj: hub, axis: 'y', speed: sx > 0 ? 30 : -30 });
        }
      }
      baseLocal = new THREE.Vector3(0, 0, 0);
      tipLocal = new THREE.Vector3(0, 0, 0.18);
      tintMat = visorMat;
      spinParts = spinList;
      localOffset = new THREE.Vector3(0.42, 0.44, 0.2);
      break;
    }
    case 'twin_claw': {
      // Cat Kid's curved triple-pronged silver moon shinobi wrist-claw
      const cuff = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.048, 0.052, 0.1, 12)),
        stdMat(d, '#1e293b', { metalness: 0.72, roughness: 0.26 }),
      );
      cuff.position.y = 0.04;
      const bladeMat = stdMat(d, '#f1f5f9', { metalness: 0.92, roughness: 0.1, emissive: '#94a3b8', emissiveIntensity: 1.05 });
      group.add(cuff);
      for (const offset of [-0.042, 0, 0.042]) {
        const shape = new THREE.Shape();
        shape.moveTo(-0.012, 0.08);
        shape.quadraticCurveTo(0.004, 0.32, 0.055, offset === 0 ? 0.56 : 0.48);
        shape.quadraticCurveTo(0.022, 0.26, 0.014, 0.08);
        shape.closePath();
        const geo = track(
          d,
          new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }),
        );
        geo.translate(0, 0, -0.004);
        const prong = new THREE.Mesh(geo, bladeMat);
        prong.position.set(offset, 0, 0);
        prong.rotation.y = Math.PI / 2;
        group.add(prong);
      }
      baseLocal = new THREE.Vector3(0, 0.1, 0);
      tipLocal = new THREE.Vector3(0, 0.56, 0.04);
      tintMat = bladeMat;
      break;
    }
    case 'fire_orb': {
      // Mario's swirling HDR crimson-gold flame core with orbiting ember halo
      const coreMat = stdMat(d, '#fef08a', { emissive: '#ef4444', emissiveIntensity: 2.1, roughness: 0.12 });
      const core = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.115, 16, 16)), coreMat);
      core.position.y = 0.16;
      const ring = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.165, 0.02, 8, 22)),
        stdMat(d, '#fb923c', { emissive: '#f97316', emissiveIntensity: 1.75 }),
      );
      ring.position.y = 0.16;
      ring.rotation.x = Math.PI / 3;
      const ring2 = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.195, 0.014, 8, 20)),
        stdMat(d, '#fde047', { emissive: '#facc15', emissiveIntensity: 1.5 }),
      );
      ring2.position.y = 0.16;
      ring2.rotation.y = Math.PI / 2;
      group.add(core, ring, ring2);
      baseLocal = new THREE.Vector3(0, 0.08, 0);
      tipLocal = new THREE.Vector3(0, 0.28, 0);
      tintMat = coreMat;
      spinParts = [
        { obj: ring, axis: 'z', speed: 12 },
        { obj: ring2, axis: 'x', speed: -10 },
      ];
      break;
    }
    case 'portafilter': {
      // Barista's brushed-chrome espresso portafilter with dark walnut grip
      const handle = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.022, 0.028, 0.28, 12)),
        stdMat(d, '#451a03', { roughness: 0.56 }),
      );
      handle.position.y = 0.12;
      const neck = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.018, 0.02, 0.09, 10)),
        stdMat(d, '#e2e8f0', { metalness: 0.9, roughness: 0.16 }),
      );
      neck.position.y = 0.29;
      const basket = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.072, 0.062, 0.085, 16)),
        stdMat(d, '#cbd5e1', { metalness: 0.88, roughness: 0.18 }),
      );
      basket.rotation.x = Math.PI / 2;
      basket.position.y = 0.36;
      const crema = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.058, 0.058, 0.015, 14)),
        stdMat(d, '#d97706', { emissive: '#b45309', emissiveIntensity: 0.55, roughness: 0.3 }),
      );
      crema.rotation.x = Math.PI / 2;
      crema.position.set(0, 0.36, 0.042);
      group.add(handle, neck, basket, crema);
      baseLocal = new THREE.Vector3(0, 0.12, 0);
      tipLocal = new THREE.Vector3(0, 0.42, 0.04);
      tintMat = crema.material as THREE.MeshStandardMaterial;
      break;
    }
    case 'pomodoro_halo': {
      // Student's glowing 3D Pomodoro clockwork focus ring mounted behind chest/head
      const ringMat = stdMat(d, '#60a5fa', { emissive: '#38bdf8', emissiveIntensity: 1.6, metalness: 0.45, roughness: 0.2 });
      const halo = new THREE.Mesh(track(d, new THREE.TorusGeometry(0.46, 0.026, 10, 36)), ringMat);
      const clockGroup = new THREE.Group();
      const handMat = stdMat(d, '#fef08a', { emissive: '#facc15', emissiveIntensity: 1.75 });
      const handA = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.026, 0.28, 0.016)), handMat);
      handA.position.y = 0.12;
      const handB = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.022, 0.2, 0.016)), handMat);
      handB.position.set(0.09, 0.02, 0);
      handB.rotation.z = -Math.PI * 0.42;
      clockGroup.add(handA, handB);

      const tickGeo = track(d, new THREE.BoxGeometry(0.04, 0.1, 0.024));
      for (let i = 0; i < 4; i++) {
        const tick = new THREE.Mesh(tickGeo, handMat);
        const ang = (i / 4) * Math.PI * 2;
        tick.position.set(Math.sin(ang) * 0.46, Math.cos(ang) * 0.46, 0);
        tick.rotation.z = -ang;
        halo.add(tick);
      }
      group.add(halo, clockGroup);
      baseLocal = new THREE.Vector3(0, 0, 0);
      tipLocal = new THREE.Vector3(0, 0.46, 0);
      tintMat = ringMat;
      spinParts = [
        { obj: halo, axis: 'z', speed: 1.8 },
        { obj: clockGroup, axis: 'z', speed: -5.5 },
      ];
      localOffset = new THREE.Vector3(0, 0.18, -0.34);
      break;
    }
    case 'desk_lamp': {
      // Nobita's articulated cobalt-blue study desk lamp cannon with bright gold bulb
      const armLow = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.022, 0.026, 0.24, 10)),
        stdMat(d, '#1d4ed8', { metalness: 0.45, roughness: 0.28 }),
      );
      armLow.position.y = 0.12;
      const joint = new THREE.Mesh(
        track(d, new THREE.SphereGeometry(0.036, 10, 10)),
        stdMat(d, '#facc15', { metalness: 0.8, roughness: 0.22 }),
      );
      joint.position.y = 0.24;
      const shade = new THREE.Mesh(
        track(d, new THREE.ConeGeometry(0.145, 0.22, 18, 1, true)),
        stdMat(d, '#2563eb', { metalness: 0.4, roughness: 0.25 }),
      );
      shade.position.set(0, 0.36, 0.04);
      shade.rotation.x = Math.PI;
      const bulbMat = stdMat(d, '#fef9c3', { emissive: '#fde047', emissiveIntensity: 2.2 });
      const bulb = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.075, 14, 12)), bulbMat);
      bulb.position.set(0, 0.42, 0.04);
      group.add(armLow, joint, shade, bulb);
      baseLocal = new THREE.Vector3(0, 0.24, 0);
      tipLocal = new THREE.Vector3(0, 0.48, 0.04);
      tintMat = bulbMat;
      break;
    }
    case 'sasumata': {
      // Chiikawa Usagi's iconic pastel-pink & warm-gold U-forked subjugation staff
      const shaft = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.022, 0.026, 0.72, 12)),
        stdMat(d, '#f9a8d4', { roughness: 0.34, metalness: 0.18 }),
      );
      shaft.position.y = 0.3;
      const collar = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.042, 0.032, 0.08, 12)),
        stdMat(d, '#fde047', { metalness: 0.65, roughness: 0.24 }),
      );
      collar.position.y = 0.66;
      const forkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.15, 0.92, 0),
        new THREE.Vector3(-0.13, 0.74, 0),
        new THREE.Vector3(0, 0.67, 0),
        new THREE.Vector3(0.13, 0.74, 0),
        new THREE.Vector3(0.15, 0.92, 0),
      ]);
      const forkMat = stdMat(d, '#facc15', { metalness: 0.75, roughness: 0.2, emissive: '#eab308', emissiveIntensity: 0.75 });
      const fork = new THREE.Mesh(track(d, new THREE.TubeGeometry(forkCurve, 18, 0.02, 8, false)), forkMat);
      const tipGeo = track(d, new THREE.ConeGeometry(0.026, 0.08, 8));
      const tipL = new THREE.Mesh(tipGeo, forkMat);
      tipL.position.set(-0.15, 0.95, 0);
      const tipR = new THREE.Mesh(tipGeo, forkMat);
      tipR.position.set(0.15, 0.95, 0);
      group.add(shaft, collar, fork, tipL, tipR);
      baseLocal = new THREE.Vector3(0, 0.18, 0);
      tipLocal = new THREE.Vector3(0, 0.96, 0);
      tintMat = forkMat;
      break;
    }
    case 'baseball_bat': {
      // Chaien's polished oak Jaian Giants slugger bat with dark grip tape
      const batPts = [
        new THREE.Vector2(0.0, -0.08),
        new THREE.Vector2(0.036, -0.08),
        new THREE.Vector2(0.028, -0.04),
        new THREE.Vector2(0.024, 0.18),
        new THREE.Vector2(0.032, 0.36),
        new THREE.Vector2(0.056, 0.66),
        new THREE.Vector2(0.06, 0.86),
        new THREE.Vector2(0.048, 0.92),
        new THREE.Vector2(0.0, 0.93),
      ];
      const batMat = stdMat(d, '#d97706', { roughness: 0.34, metalness: 0.08 });
      const bat = new THREE.Mesh(track(d, new THREE.LatheGeometry(batPts, 18)), batMat);
      const grip = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.027, 0.027, 0.24, 14)),
        stdMat(d, '#1e293b', { roughness: 0.82 }),
      );
      grip.position.y = 0.08;
      const band = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.058, 0.008, 6, 18)),
        stdMat(d, '#facc15', { emissive: '#f59e0b', emissiveIntensity: 0.65 }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.76;
      group.add(bat, grip, band);
      baseLocal = new THREE.Vector3(0, 0.18, 0);
      tipLocal = new THREE.Vector3(0, 0.92, 0);
      tintMat = band.material as THREE.MeshStandardMaterial;
      break;
    }
    case 'megaphone': {
      // Chaien's loud orange-purple acoustic concert megaphone
      const handle = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.022, 0.026, 0.18, 10)),
        stdMat(d, '#1e293b', { roughness: 0.5 }),
      );
      handle.position.set(0, 0.06, -0.04);
      const coneMat = stdMat(d, '#fb923c', { roughness: 0.28, metalness: 0.25, emissive: '#ea580c', emissiveIntensity: 0.45 });
      const horn = new THREE.Mesh(
        track(d, new THREE.ConeGeometry(0.18, 0.34, 20, 1, true)),
        coneMat,
      );
      horn.rotation.x = -Math.PI / 2;
      horn.position.set(0, 0.18, 0.12);
      const rim = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.18, 0.018, 8, 22)),
        stdMat(d, '#a855f7', { emissive: '#9333ea', emissiveIntensity: 1.1 }),
      );
      rim.position.set(0, 0.18, 0.28);
      const backCap = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.065, 0.055, 0.09, 14)),
        stdMat(d, '#7e22ce', { roughness: 0.35 }),
      );
      backCap.rotation.x = Math.PI / 2;
      backCap.position.set(0, 0.18, -0.05);
      group.add(handle, horn, rim, backCap);
      baseLocal = new THREE.Vector3(0, 0.18, 0.0);
      tipLocal = new THREE.Vector3(0, 0.18, 0.32);
      tintMat = rim.material as THREE.MeshStandardMaterial;
      break;
    }
    case 'shock_gun': {
      // Nobita's classic red-and-chrome futuristic Doraemon Shock Ray Pistol
      const grip = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.05, 0.14, 0.07)),
        stdMat(d, '#dc2626', { roughness: 0.35, metalness: 0.22 }),
      );
      grip.position.set(0, 0.04, -0.02);
      grip.rotation.x = -0.2;
      const receiver = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.085, 0.22, 0.1)),
        stdMat(d, '#e2e8f0', { metalness: 0.85, roughness: 0.18 }),
      );
      receiver.position.set(0, 0.2, 0.02);
      const barrel = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.022, 0.036, 0.24, 14)),
        stdMat(d, '#dc2626', { metalness: 0.38, roughness: 0.25 }),
      );
      barrel.position.set(0, 0.4, 0.02);
      const fin = new THREE.Mesh(
        track(d, new THREE.TorusGeometry(0.044, 0.01, 8, 16)),
        stdMat(d, '#facc15', { emissive: '#facc15', emissiveIntensity: 1.4 }),
      );
      fin.rotation.x = Math.PI / 2;
      fin.position.set(0, 0.38, 0.02);
      const tipMat = stdMat(d, '#fef08a', { emissive: '#fde047', emissiveIntensity: 2.1 });
      const muzzle = new THREE.Mesh(track(d, new THREE.SphereGeometry(0.036, 12, 12)), tipMat);
      muzzle.position.set(0, 0.53, 0.02);
      group.add(grip, receiver, barrel, fin, muzzle);
      baseLocal = new THREE.Vector3(0, 0.2, 0.02);
      tipLocal = new THREE.Vector3(0, 0.55, 0.02);
      tintMat = tipMat;
      break;
    }
    case 'small_light': {
      // Doraemon/Nobita's iconic red-and-silver Small Light flashlight with glowing beam
      const bodyPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.052, 0.0),
        new THREE.Vector2(0.052, 0.2),
        new THREE.Vector2(0.068, 0.26),
        new THREE.Vector2(0.105, 0.34),
        new THREE.Vector2(0.095, 0.36),
        new THREE.Vector2(0.0, 0.34),
      ];
      const body = new THREE.Mesh(
        track(d, new THREE.LatheGeometry(bodyPts, 18)),
        stdMat(d, '#ef4444', { roughness: 0.28, metalness: 0.2 }),
      );
      const btn = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.034, 0.065, 0.03)),
        stdMat(d, '#facc15', { roughness: 0.25 }),
      );
      btn.position.set(0, 0.14, 0.056);
      const lensMat = stdMat(d, '#fef9c3', { emissive: '#fde047', emissiveIntensity: 2.1 });
      const lens = new THREE.Mesh(track(d, new THREE.CircleGeometry(0.092, 18)), lensMat);
      lens.rotation.x = -Math.PI / 2;
      lens.position.y = 0.356;
      const beamMat = track(
        d,
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const beam = new THREE.Mesh(track(d, new THREE.ConeGeometry(0.24, 0.62, 16, 1, true)), beamMat);
      beam.position.y = 0.66;
      beam.rotation.x = Math.PI;
      group.add(body, btn, lens, beam);
      baseLocal = new THREE.Vector3(0, 0.16, 0);
      tipLocal = new THREE.Vector3(0, 0.62, 0);
      tintMat = lensMat;
      break;
    }
    case 'anywhere_door': {
      // Doraemon's pink Dokodemo Door miniature portal frame floating behind/beside him
      const frameMat = stdMat(d, '#f472b6', { roughness: 0.32, metalness: 0.12 });
      const postL = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.08, 1.05, 0.08)), frameMat);
      postL.position.set(-0.34, 0.0, 0);
      const postR = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.08, 1.05, 0.08)), frameMat);
      postR.position.set(0.34, 0.0, 0);
      const topBar = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.76, 0.08, 0.09)), frameMat);
      topBar.position.set(0, 0.5, 0);
      const botBar = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.76, 0.08, 0.09)), frameMat);
      botBar.position.set(0, -0.5, 0);
      const portalMat = stdMat(d, '#7dd3fc', { emissive: '#38bdf8', emissiveIntensity: 1.55, roughness: 0.12 });
      const portal = new THREE.Mesh(track(d, new THREE.PlaneGeometry(0.6, 0.92)), portalMat);
      portal.material.side = THREE.DoubleSide;
      const knob = new THREE.Mesh(
        track(d, new THREE.SphereGeometry(0.036, 10, 10)),
        stdMat(d, '#facc15', { metalness: 0.85, roughness: 0.18 }),
      );
      knob.position.set(0.24, -0.02, 0.05);
      group.add(postL, postR, topBar, botBar, portal, knob);
      baseLocal = new THREE.Vector3(0, -0.45, 0);
      tipLocal = new THREE.Vector3(0, 0.45, 0);
      tintMat = portalMat;
      localOffset = new THREE.Vector3(-0.36, 0.14, -0.45);
      break;
    }
    case 'marker_mic': {
      // Anime Jigglypuff's iconic teal-green capped marker-pen microphone
      const body = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.028, 0.026, 0.24, 14)),
        stdMat(d, '#e2e8f0', { roughness: 0.25, metalness: 0.18 }),
      );
      body.position.y = 0.12;
      const capMat = stdMat(d, '#14b8a6', { roughness: 0.24, metalness: 0.2, emissive: '#0d9488', emissiveIntensity: 0.42 });
      const cap = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.032, 0.03, 0.11, 14)),
        capMat,
      );
      cap.position.y = 0.27;
      const ring = new THREE.Mesh(
        track(d, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14)),
        stdMat(d, '#f472b6', { emissive: '#ec4899', emissiveIntensity: 0.65 }),
      );
      ring.position.y = 0.21;
      const tip = new THREE.Mesh(
        track(d, new THREE.ConeGeometry(0.022, 0.055, 12)),
        stdMat(d, '#0f172a', { roughness: 0.7 }),
      );
      tip.position.y = 0.345;
      group.add(body, cap, ring, tip);
      baseLocal = new THREE.Vector3(0, 0.04, 0);
      tipLocal = new THREE.Vector3(0, 0.36, 0);
      tintMat = capMat;
      break;
    }
    case 'squirtle_shades': {
      // Iconic sharp V-wing black Squirtle Squad anime sunglasses
      const lensMat = stdMat(d, '#0f172a', { metalness: 0.92, roughness: 0.08, emissive: '#38bdf8', emissiveIntensity: 0.28 });
      const rimMat = stdMat(d, '#e2e8f0', { metalness: 0.9, roughness: 0.18 });
      const mkWing = (side: -1 | 1) => {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0.02);
        shape.lineTo(side * 0.24, 0.11);
        shape.lineTo(side * 0.15, -0.06);
        shape.lineTo(side * 0.02, -0.04);
        shape.closePath();
        const geo = track(
          d,
          new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 }),
        );
        return new THREE.Mesh(geo, lensMat);
      };
      const leftLens = mkWing(1);
      const rightLens = mkWing(-1);
      const bridge = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.08, 0.026, 0.024)), rimMat);
      bridge.position.set(0, 0.015, 0.01);
      group.add(leftLens, rightLens, bridge);
      baseLocal = new THREE.Vector3(0, 0, 0);
      tipLocal = new THREE.Vector3(0, 0.08, 0.04);
      tintMat = lensMat;
      break;
    }
    case 'katana_saya': {
      // Azure-lacquered Iaido scabbard with gold koiguchi collar at left hip
      const body = new THREE.Mesh(
        track(d, new THREE.BoxGeometry(0.036, 0.88, 0.056)),
        stdMat(d, '#1e3a8a', { roughness: 0.24, metalness: 0.32 }),
      );
      body.position.y = -0.34;
      const collarMat = stdMat(d, '#facc15', { metalness: 0.9, roughness: 0.16 });
      const collar = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.044, 0.06, 0.066)), collarMat);
      collar.position.y = 0.09;
      const endCap = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.042, 0.055, 0.064)), collarMat);
      endCap.position.y = -0.78;
      group.add(body, collar, endCap);
      baseLocal = new THREE.Vector3(0, 0.09, 0);
      tipLocal = new THREE.Vector3(0, -0.78, 0);
      tintMat = collarMat;
      localOffset = new THREE.Vector3(0.28, -0.22, -0.1);
      break;
    }
    case 'spell_grimoire': {
      // Open floating arcane grimoire with glowing violet rune pages
      const coverMat = stdMat(d, '#3b0764', { roughness: 0.45, metalness: 0.35 });
      const pageMat = stdMat(d, '#f3e8ff', { emissive: '#a855f7', emissiveIntensity: 1.35, roughness: 0.25 });
      const coverL = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.18, 0.24, 0.018)), coverMat);
      coverL.position.set(-0.088, 0, 0);
      coverL.rotation.y = 0.32;
      const coverR = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.18, 0.24, 0.018)), coverMat);
      coverR.position.set(0.088, 0, 0);
      coverR.rotation.y = -0.32;
      const pageL = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.155, 0.21, 0.016)), pageMat);
      pageL.position.set(-0.08, 0, 0.015);
      pageL.rotation.y = 0.32;
      const pageR = new THREE.Mesh(track(d, new THREE.BoxGeometry(0.155, 0.21, 0.016)), pageMat);
      pageR.position.set(0.08, 0, 0.015);
      pageR.rotation.y = -0.32;
      const orb = new THREE.Mesh(track(d, new THREE.OctahedronGeometry(0.055, 0)), pageMat);
      orb.position.set(0, 0.19, 0.04);
      group.add(coverL, coverR, pageL, pageR, orb);
      baseLocal = new THREE.Vector3(0, -0.1, 0);
      tipLocal = new THREE.Vector3(0, 0.22, 0.04);
      tintMat = pageMat;
      spinParts = [{ obj: orb, axis: 'y', speed: 4.5 }];
      localOffset = new THREE.Vector3(0.46, 0.34, 0.18);
      break;
    }
  }

  return {
    group,
    baseLocal,
    tipLocal,
    gripMode: PROP_GRIP_MODE[kind],
    disposables: d,
    tintMat,
    spinParts,
    localOffset,
  };
}

type PropSlotState = {
  anchor: THREE.Group;
  activeKind: CombatPropKind | null;
  activeScale: number;
  scaleVel: number;
  targetScale: number;
  swingPitch: number;
  swingYaw: number;
  curSwingPitch: number;
  curSwingYaw: number;
  wasVisible: boolean;
  prevPos: THREE.Vector3;
  swayPitch: number;
  swayVel: number;
};

/**
 * Scale-safe dual-channel 3D prop controller mounted onto `rig.root` (always uniform meters!).
 * Tracks live hand/head/chest bones in root-local coordinates so cm-scaled GLBs and single-bone
 * arm rigs (Sakura, Jigglypuff) always rotate props 1:1 with the limb.
 */
export class FighterPropController {
  readonly anchor: THREE.Group;
  readonly anchorOffhand: THREE.Group;
  private cacheMain = new Map<CombatPropKind, BuiltProp>();
  private cacheOffhand = new Map<CombatPropKind, BuiltProp>();
  private main: PropSlotState;
  private offhand: PropSlotState;
  private offhandMount: PropMountTarget = 'left';

  private rootWorldMatInv = new THREE.Matrix4();
  private rootWorldQuatInv = new THREE.Quaternion();
  private wpHand = new THREE.Vector3();
  private wpForeArm = new THREE.Vector3();
  private boneWorldQuat = new THREE.Quaternion();
  private localDir = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpFwd = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpVec = new THREE.Vector3();
  private tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private aimQuat = new THREE.Quaternion();
  private gripQuat = new THREE.Quaternion();
  private swingEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private swingQuat = new THREE.Quaternion();
  private elapsedSec = 0;

  constructor(rigRoot: THREE.Object3D) {
    this.anchor = new THREE.Group();
    this.anchor.visible = false;
    rigRoot.add(this.anchor);

    this.anchorOffhand = new THREE.Group();
    this.anchorOffhand.visible = false;
    rigRoot.add(this.anchorOffhand);

    this.main = {
      anchor: this.anchor,
      activeKind: null,
      activeScale: 0,
      scaleVel: 0,
      targetScale: 1,
      swingPitch: 0,
      swingYaw: 0,
      curSwingPitch: 0,
      curSwingYaw: 0,
      wasVisible: false,
      prevPos: new THREE.Vector3(),
      swayPitch: 0,
      swayVel: 0,
    };
    this.offhand = {
      anchor: this.anchorOffhand,
      activeKind: null,
      activeScale: 0,
      scaleVel: 0,
      targetScale: 1,
      swingPitch: 0,
      swingYaw: 0,
      curSwingPitch: 0,
      curSwingYaw: 0,
      wasVisible: false,
      prevPos: new THREE.Vector3(),
      swayPitch: 0,
      swayVel: 0,
    };
  }

  private getOrBuild(
    slot: PropSlotState,
    cache: Map<CombatPropKind, BuiltProp>,
    kind: CombatPropKind,
  ): BuiltProp {
    let built = cache.get(kind);
    if (!built) {
      built = buildPropMesh(kind);
      built.group.visible = false;
      slot.anchor.add(built.group);
      cache.set(kind, built);
    }
    return built;
  }

  private setSlotDesired(
    slot: PropSlotState,
    cache: Map<CombatPropKind, BuiltProp>,
    kind: CombatPropKind | null,
    tintHex: string | undefined,
    scaleMul = 1,
    swingPitch = 0,
    swingYaw = 0,
  ) {
    if (slot.activeKind !== kind) {
      if (slot.activeKind) {
        const prev = cache.get(slot.activeKind);
        if (prev) prev.group.visible = false;
      }
      slot.activeKind = kind;
      if (kind) {
        const next = this.getOrBuild(slot, cache, kind);
        next.group.visible = true;
        slot.activeScale = 0.12;
        slot.scaleVel = 8.5; // crisp anime summon overshoot pop!
        slot.wasVisible = false;
      }
    }
    if (kind && tintHex) {
      const built = cache.get(kind);
      if (built?.tintMat) built.tintMat.color.set(tintHex);
    }
    slot.targetScale = kind ? scaleMul : 0;
    slot.swingPitch = swingPitch;
    slot.swingYaw = swingYaw;
  }

  setDesired(
    kind: CombatPropKind | null,
    tintHex: string | undefined,
    scaleMul = 1,
    swingPitch = 0,
    swingYaw = 0,
  ) {
    this.setSlotDesired(this.main, this.cacheMain, kind, tintHex, scaleMul, swingPitch, swingYaw);
  }

  setOffhandDesired(
    kind: CombatPropKind | null,
    mount: PropMountTarget = 'left',
    tintHex?: string,
    scaleMul = 1,
    swingPitch = 0,
    swingYaw = 0,
  ) {
    this.offhandMount = mount;
    this.setSlotDesired(this.offhand, this.cacheOffhand, kind, tintHex, scaleMul, swingPitch, swingYaw);
  }

  get activeOffhandMount(): PropMountTarget {
    return this.offhandMount;
  }

  private buildTwistStabilizedBasis(yDir: THREE.Vector3, dorsalRef: THREE.Vector3, outQuat: THREE.Quaternion) {
    this.tmpUp.copy(yDir);
    if (this.tmpUp.lengthSq() < 1e-6) this.tmpUp.set(0, 1, 0);
    else this.tmpUp.normalize();
    this.tmpRight.crossVectors(dorsalRef, this.tmpUp);
    if (this.tmpRight.lengthSq() < 1e-4) {
      this.tmpRight.crossVectors(this.tmpVec.set(1, 0, 0), this.tmpUp);
    }
    this.tmpRight.normalize();
    this.tmpFwd.crossVectors(this.tmpUp, this.tmpRight).normalize();
    this.tmpMat4.makeBasis(this.tmpRight, this.tmpUp, this.tmpFwd);
    outQuat.setFromRotationMatrix(this.tmpMat4);
  }

  private updateSlot(
    slot: PropSlotState,
    cache: Map<CombatPropKind, BuiltProp>,
    rigRoot: THREE.Object3D,
    anchorBone: THREE.Object3D | null,
    foreArmBone: THREE.Object3D | null,
    fallbackOffsetY: number,
    dt: number,
    mountMode: PropMountTarget = 'right',
    rigBoundsHeight = 1.55,
    rigModelQuat?: THREE.Quaternion,
  ) {
    if (!slot.activeKind) {
      slot.anchor.visible = false;
      slot.wasVisible = false;
      return;
    }

    const built = cache.get(slot.activeKind);
    const gripMode: PropGripMode = built?.gripMode ?? 'sword';
    const force = (slot.targetScale - slot.activeScale) * 260;
    slot.scaleVel = (slot.scaleVel + force * dt) * Math.exp(-15 * dt);
    slot.activeScale = Math.max(0.01, slot.activeScale + slot.scaleVel * dt);
    slot.anchor.visible = slot.activeScale > 0.05;
    if (!slot.anchor.visible) {
      slot.wasVisible = false;
      return;
    }

    this.rootWorldMatInv.copy(rigRoot.matrixWorld).invert();
    rigRoot.getWorldQuaternion(this.rootWorldQuatInv).invert();

    const modelYaw = rigModelQuat
      ? this.tmpEuler.setFromQuaternion(rigModelQuat, 'YXZ').y
      : 0;
    const isFixedUprightMount = mountMode === 'head' || mountMode === 'back';

    if (anchorBone) {
      anchorBone.getWorldPosition(this.wpHand);
      this.wpHand.applyMatrix4(this.rootWorldMatInv);
      slot.anchor.position.copy(this.wpHand);

      if (isFixedUprightMount) {
        this.localDir.set(0, 1, 0);
      } else if (foreArmBone && foreArmBone !== anchorBone) {
        foreArmBone.getWorldPosition(this.wpForeArm);
        this.wpForeArm.applyMatrix4(this.rootWorldMatInv);
        this.localDir.subVectors(this.wpHand, this.wpForeArm);
        if (this.localDir.lengthSq() < 1e-6) {
          this.localDir.set(0, 0.35, 0.94);
        } else {
          this.localDir.normalize();
        }
      } else {
        // Single-bone arm rigs (Sakura, Jigglypuff): derive live rotation from bone world quaternion!
        anchorBone.getWorldQuaternion(this.boneWorldQuat);
        this.localDir
          .set(0, -0.35, 0.94)
          .applyQuaternion(this.rootWorldQuatInv.clone().multiply(this.boneWorldQuat))
          .normalize();
      }
    } else {
      if (mountMode === 'head') {
        slot.anchor.position.set(0, fallbackOffsetY * 1.48, 0);
        this.localDir.set(0, 1, 0);
      } else if (mountMode === 'back') {
        slot.anchor.position.set(0, fallbackOffsetY * 1.15, -0.28);
        this.localDir.set(0, 1, 0);
      } else {
        slot.anchor.position.set(mountMode === 'left' ? 0.22 : -0.22, fallbackOffsetY, 0.42);
        this.localDir.set(0, 0.35, 0.94);
      }
    }

    // Apply ergonomic grip-mode orientation & position offsets
    if (gripMode === 'head_crown') {
      const crownGap = anchorBone ? Math.max(0.24, rigBoundsHeight - this.wpHand.y - 0.08) : 0.22;
      this.tmpVec.set(0, crownGap, 0);
      if (rigModelQuat) this.tmpVec.applyQuaternion(rigModelQuat);
      slot.anchor.position.add(this.tmpVec);
      if (rigModelQuat) this.aimQuat.copy(rigModelQuat);
      else this.aimQuat.identity();
    } else if (gripMode === 'head_visor') {
      this.tmpVec.set(0, rigBoundsHeight * 0.09, rigBoundsHeight * 0.21);
      if (rigModelQuat) this.tmpVec.applyQuaternion(rigModelQuat);
      slot.anchor.position.add(this.tmpVec);
      if (rigModelQuat) this.aimQuat.copy(rigModelQuat);
      else this.aimQuat.identity();
    } else if (gripMode === 'hover_companion') {
      const hoverBob = Math.sin(this.elapsedSec * 3.4) * 0.06;
      if (built?.localOffset) {
        this.tmpVec.copy(built.localOffset);
        this.tmpVec.y += hoverBob;
        this.tmpVec.applyAxisAngle(this.tmpUp.set(0, 1, 0), modelYaw);
        slot.anchor.position.add(this.tmpVec);
      }
      this.aimQuat.setFromAxisAngle(this.tmpUp.set(0, 1, 0), modelYaw);
    } else if (gripMode === 'back_halo') {
      if (built?.localOffset) {
        this.tmpVec.copy(built.localOffset).applyAxisAngle(this.tmpUp.set(0, 1, 0), modelYaw);
        slot.anchor.position.add(this.tmpVec);
      }
      this.aimQuat.setFromAxisAngle(this.tmpUp.set(0, 1, 0), modelYaw);
    } else if (gripMode === 'scabbard') {
      if (built?.localOffset) {
        this.tmpVec.copy(built.localOffset).applyAxisAngle(this.tmpUp.set(0, 1, 0), modelYaw);
        slot.anchor.position.add(this.tmpVec);
      }
      this.tmpEuler.set(-1.12, modelYaw + 0.14, 0, 'YXZ');
      this.aimQuat.setFromEuler(this.tmpEuler);
    } else if (gripMode === 'hanging_sack') {
      this.tmpVec.set(this.localDir.x * 0.25, -1, this.localDir.z * 0.25).normalize();
      this.buildTwistStabilizedBasis(this.tmpVec, this.tmpFwd.set(0, 0, 1), this.aimQuat);
    } else if (gripMode === 'upright_item') {
      this.tmpVec.set(0, 1, 0).lerp(this.localDir, 0.2).normalize();
      this.buildTwistStabilizedBasis(this.tmpVec, this.tmpFwd.set(0, 0, 1), this.aimQuat);
    } else if (gripMode === 'violin_body') {
      this.buildTwistStabilizedBasis(this.localDir, this.tmpFwd.set(0, 1, 0), this.aimQuat);
      this.gripQuat.setFromEuler(this.tmpEuler.set(-0.92, 0.24, 0, 'YXZ'));
      this.aimQuat.multiply(this.gripQuat);
    } else if (gripMode === 'sword') {
      // Twist-stabilized perpendicular fist grip: blades & staves point naturally up-forward
      // (~70deg from forearm) instead of jutting straight out of the knuckles.
      this.buildTwistStabilizedBasis(this.localDir, this.tmpFwd.set(0, 1, 0), this.aimQuat);
      this.gripQuat.setFromEuler(this.tmpEuler.set(-1.18, 0, 0, 'YXZ'));
      this.aimQuat.multiply(this.gripQuat);
    } else {
      // forearm_gun: aligned cleanly along forearm with upright dorsal reference (never upside-down)
      this.buildTwistStabilizedBasis(this.localDir, this.tmpFwd.set(0, 1, 0), this.aimQuat);
    }

    if (built?.spinParts) {
      for (const sp of built.spinParts) {
        sp.obj.rotation[sp.axis] += sp.speed * dt;
      }
    }

    // Snap swing & sway on first visible frame; smooth wrist-whip thereafter
    if (!slot.wasVisible) {
      slot.curSwingPitch = slot.swingPitch;
      slot.curSwingYaw = slot.swingYaw;
      slot.prevPos.copy(slot.anchor.position);
      slot.swayPitch = 0;
      slot.swayVel = 0;
      slot.wasVisible = true;
    } else {
      const swingAlpha = 1 - Math.exp(-36 * Math.max(0.001, dt));
      slot.curSwingPitch += (slot.swingPitch - slot.curSwingPitch) * swingAlpha;
      slot.curSwingYaw += (slot.swingYaw - slot.curSwingYaw) * swingAlpha;

      if (gripMode === 'hanging_sack' || gripMode === 'hover_companion') {
        const safeDt = Math.max(0.004, Math.min(0.05, dt));
        const velZ = (slot.anchor.position.z - slot.prevPos.z) / safeDt;
        const velX = (slot.anchor.position.x - slot.prevPos.x) / safeDt;
        const targetSway = THREE.MathUtils.clamp(-(velZ + velX * 0.4) * 0.16, -0.28, 0.28);
        const sForce = (targetSway - slot.swayPitch) * 110;
        slot.swayVel = (slot.swayVel + sForce * safeDt) * Math.exp(-10 * safeDt);
        slot.swayPitch = THREE.MathUtils.clamp(slot.swayPitch + slot.swayVel * safeDt, -0.28, 0.28);
      } else {
        slot.swayPitch = 0;
        slot.swayVel = 0;
      }
      slot.prevPos.copy(slot.anchor.position);
    }

    this.swingEuler.set(slot.curSwingPitch + slot.swayPitch, slot.curSwingYaw, 0, 'YXZ');
    this.swingQuat.setFromEuler(this.swingEuler);
    slot.anchor.quaternion.copy(this.aimQuat).multiply(this.swingQuat);
    slot.anchor.scale.setScalar(slot.activeScale);
  }

  update(
    rigRoot: THREE.Object3D,
    anchorBone: THREE.Object3D | null,
    foreArmBone: THREE.Object3D | null,
    fallbackOffsetY: number,
    dt: number,
    mountMode: PropMountTarget = 'right',
    rigBoundsHeight = 1.55,
    rigModelQuat?: THREE.Quaternion,
  ) {
    this.elapsedSec += dt;
    this.updateSlot(
      this.main,
      this.cacheMain,
      rigRoot,
      anchorBone,
      foreArmBone,
      fallbackOffsetY,
      dt,
      mountMode,
      rigBoundsHeight,
      rigModelQuat,
    );
  }

  updateOffhand(
    rigRoot: THREE.Object3D,
    anchorBone: THREE.Object3D | null,
    foreArmBone: THREE.Object3D | null,
    fallbackOffsetY: number,
    dt: number,
    rigBoundsHeight = 1.55,
    rigModelQuat?: THREE.Quaternion,
  ) {
    this.updateSlot(
      this.offhand,
      this.cacheOffhand,
      rigRoot,
      anchorBone,
      foreArmBone,
      fallbackOffsetY,
      dt,
      this.offhandMount,
      rigBoundsHeight,
      rigModelQuat,
    );
  }

  getTipWorldPos(out = new THREE.Vector3()): boolean {
    if (!this.main.activeKind || !this.anchor.visible) return false;
    const built = this.cacheMain.get(this.main.activeKind);
    if (!built) return false;
    this.anchor.updateMatrixWorld(true);
    out.copy(built.tipLocal).applyMatrix4(this.anchor.matrixWorld);
    return true;
  }

  getBaseWorldPos(out = new THREE.Vector3()): boolean {
    if (!this.main.activeKind || !this.anchor.visible) return false;
    const built = this.cacheMain.get(this.main.activeKind);
    if (!built) return false;
    this.anchor.updateMatrixWorld(true);
    out.copy(built.baseLocal).applyMatrix4(this.anchor.matrixWorld);
    return true;
  }

  getOffhandTipWorldPos(out = new THREE.Vector3()): boolean {
    if (!this.offhand.activeKind || !this.anchorOffhand.visible) return false;
    const built = this.cacheOffhand.get(this.offhand.activeKind);
    if (!built) return false;
    this.anchorOffhand.updateMatrixWorld(true);
    out.copy(built.tipLocal).applyMatrix4(this.anchorOffhand.matrixWorld);
    return true;
  }

  dispose() {
    this.anchor.parent?.remove(this.anchor);
    this.anchorOffhand.parent?.remove(this.anchorOffhand);
    for (const [, built] of this.cacheMain) {
      built.disposables.forEach((d) => d.dispose());
    }
    for (const [, built] of this.cacheOffhand) {
      built.disposables.forEach((d) => d.dispose());
    }
    this.cacheMain.clear();
    this.cacheOffhand.clear();
  }
}
