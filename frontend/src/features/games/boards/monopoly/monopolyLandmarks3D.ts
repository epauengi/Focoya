import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { createDiceFaceTexture } from './monopolyBoardTextures';
import { BOARD_TOP_Y } from './monopolyTypes';

export function createVietnamDiorama(): { group: THREE.Group; update: (elapsed: number) => void } {
  const group = new THREE.Group();
  group.position.y = BOARD_TOP_Y + 0.02;

  // Handcrafted S-shaped Vietnam landmass profile
  const vnShape = new THREE.Shape();
  vnShape.moveTo(-1.1, 3.6);
  vnShape.bezierCurveTo(-0.4, 3.9, 0.4, 3.7, 0.85, 3.15);
  vnShape.bezierCurveTo(1.25, 2.7, 0.75, 2.25, 0.35, 1.9);
  vnShape.bezierCurveTo(-0.1, 1.45, 0.2, 0.9, 0.6, 0.45);
  vnShape.bezierCurveTo(1.15, -0.1, 1.55, -0.65, 1.45, -1.35);
  vnShape.bezierCurveTo(1.38, -2.05, 0.85, -2.45, 0.35, -2.85);
  vnShape.bezierCurveTo(-0.15, -3.25, -0.35, -3.75, -0.8, -3.65);
  vnShape.bezierCurveTo(-1.15, -3.55, -1.25, -3.0, -0.85, -2.55);
  vnShape.bezierCurveTo(-0.35, -2.1, 0.25, -1.85, 0.45, -1.2);
  vnShape.bezierCurveTo(0.6, -0.65, 0.25, -0.15, -0.15, 0.35);
  vnShape.bezierCurveTo(-0.55, 0.85, -0.95, 1.55, -0.65, 2.2);
  vnShape.bezierCurveTo(-0.4, 2.7, -1.35, 2.9, -1.1, 3.6);

  const landGeo = new THREE.ExtrudeGeometry(vnShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 16,
  });
  landGeo.rotateX(-Math.PI / 2);

  const landMat = new THREE.MeshStandardMaterial({
    color: '#2A7B56',
    roughness: 0.64,
    metalness: 0.08,
  });
  const mainland = new THREE.Mesh(landGeo, landMat);
  mainland.position.set(0.15, 0, 0.05);
  mainland.receiveShadow = true;
  mainland.castShadow = true;
  group.add(mainland);

  // Brass coastal rim underneath mainland
  const rimGeo = new THREE.ExtrudeGeometry(vnShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.115,
    bevelSegments: 1,
    curveSegments: 16,
  });
  rimGeo.rotateX(-Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#D49B35',
    roughness: 0.32,
    metalness: 0.68,
  });
  const coastRim = new THREE.Mesh(rimGeo, rimMat);
  coastRim.position.set(0.15, 0.01, 0.05);
  group.add(coastRim);

  // Island archipelagos: Phú Quốc, Hoàng Sa, Trường Sa
  const islandMat = new THREE.MeshStandardMaterial({ color: '#388E65', roughness: 0.68 });
  const addIslet = (x: number, z: number, rx: number, ry: number, rz: number) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), islandMat);
    m.scale.set(rx, ry, rz);
    m.position.set(x, ry * 0.45, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };
  addIslet(-1.45, 2.75, 0.22, 0.11, 0.34); // Phú Quốc
  addIslet(2.55, -1.25, 0.14, 0.08, 0.12); // Hoàng Sa cluster
  addIslet(2.85, -1.05, 0.1, 0.07, 0.1);
  addIslet(2.45, -0.92, 0.08, 0.06, 0.08);
  addIslet(2.75, 1.05, 0.14, 0.08, 0.13); // Trường Sa cluster
  addIslet(3.05, 1.32, 0.09, 0.06, 0.09);
  addIslet(2.45, 1.4, 0.1, 0.06, 0.1);

  const goldMat = new THREE.MeshStandardMaterial({ color: '#E8B948', metalness: 0.72, roughness: 0.26 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#F5EFE0', roughness: 0.66 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#B4382A', roughness: 0.52 });

  // 1) Hồ Hoàn Kiếm, Cầu Thê Húc & Tháp Rùa (Hanoi)
  const hanoiGroup = new THREE.Group();
  hanoiGroup.position.set(-0.08, 0.215, -2.55);

  const lakeMat = new THREE.MeshStandardMaterial({
    color: '#1E9E95',
    roughness: 0.18,
    metalness: 0.25,
    emissive: '#0B4B4E',
    emissiveIntensity: 0.25,
  });
  const lake = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.025, 24), lakeMat);
  lake.scale.set(1.12, 1, 0.92);
  lake.position.y = 0.01;
  lake.receiveShadow = true;
  hanoiGroup.add(lake);

  // Curved crimson Cầu Thê Húc bridge
  const theHucCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.46, 0.025, 0.06),
    new THREE.Vector3(-0.34, 0.095, 0.04),
    new THREE.Vector3(-0.2, 0.025, 0.02),
  ]);
  const theHucMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.45 });
  const theHuc = new THREE.Mesh(new THREE.TubeGeometry(theHucCurve, 12, 0.032, 6, false), theHucMat);
  theHuc.castShadow = true;
  hanoiGroup.add(theHuc);

  // Tháp Rùa pagoda
  const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.31, 0.07, 16), goldMat);
  pBase.position.y = 0.035;
  pBase.castShadow = true;
  hanoiGroup.add(pBase);
  const pBody1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.28), creamMat);
  pBody1.position.y = 0.19;
  pBody1.castShadow = true;
  hanoiGroup.add(pBody1);
  const pRoof1 = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.13, 4), roofMat);
  pRoof1.position.y = 0.36;
  pRoof1.rotation.y = Math.PI / 4;
  pRoof1.castShadow = true;
  hanoiGroup.add(pRoof1);
  const pBody2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), creamMat);
  pBody2.position.y = 0.48;
  hanoiGroup.add(pBody2);
  const pRoof2 = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 4), roofMat);
  pRoof2.position.y = 0.62;
  pRoof2.rotation.y = Math.PI / 4;
  hanoiGroup.add(pRoof2);
  group.add(hanoiGroup);

  // 2) Vịnh Hạ Long karst islets + bobbing traditional wooden junk boat
  const karstMat = new THREE.MeshStandardMaterial({ color: '#2F6F62', roughness: 0.78 });
  const karsts: Array<[number, number, number, number]> = [
    [1.25, -2.55, 0.18, 0.58],
    [1.56, -2.35, 0.14, 0.42],
    [1.38, -2.12, 0.16, 0.48],
    [1.75, -2.62, 0.11, 0.34],
    [1.08, -2.28, 0.12, 0.36],
  ];
  for (const [x, z, r, h] of karsts) {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.48, r, h, 7), karstMat);
    k.position.set(x, h / 2, z);
    k.castShadow = true;
    k.receiveShadow = true;
    group.add(k);
  }

  // Miniature Hạ Long junk boat with crimson sail
  const boat = new THREE.Group();
  boat.position.set(1.92, 0.04, -1.96);
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.06, 0.1),
    new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.7 }),
  );
  hull.castShadow = true;
  boat.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.28, 6), goldMat);
  mast.position.y = 0.15;
  boat.add(mast);
  const sailGeo = new THREE.ConeGeometry(0.11, 0.22, 3);
  sailGeo.scale(1, 1, 0.18);
  const sail = new THREE.Mesh(
    sailGeo,
    new THREE.MeshStandardMaterial({ color: '#C93B3B', roughness: 0.65 }),
  );
  sail.position.set(0.02, 0.18, 0);
  sail.rotation.z = -0.15;
  sail.castShadow = true;
  boat.add(sail);
  group.add(boat);

  // 3) Cầu Rồng Đà Nẵng (Central Vietnam) with subtle glowing bridge lights
  const bridge = new THREE.Group();
  bridge.position.set(1.25, 0.24, -0.3);
  bridge.rotation.y = 0.22;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.22), creamMat);
  deck.castShadow = true;
  bridge.add(deck);
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0.03, 0),
    new THREE.Vector3(-0.22, 0.29, 0),
    new THREE.Vector3(0.0, 0.11, 0),
    new THREE.Vector3(0.22, 0.34, 0),
    new THREE.Vector3(0.45, 0.12, 0),
  ]);
  const dragonSpine = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 24, 0.045, 8, false), goldMat);
  dragonSpine.castShadow = true;
  bridge.add(dragonSpine);
  const pearlMat = new THREE.MeshStandardMaterial({
    color: '#FDE68A',
    emissive: '#F59E0B',
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const dragonPearl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), pearlMat);
  dragonPearl.position.set(0.51, 0.16, 0);
  bridge.add(dragonPearl);
  const lampGeo = new THREE.SphereGeometry(0.018, 8, 8);
  for (const lx of [-0.36, -0.12, 0.12, 0.36]) {
    const l1 = new THREE.Mesh(lampGeo, pearlMat);
    l1.position.set(lx, 0.05, 0.095);
    const l2 = new THREE.Mesh(lampGeo, pearlMat);
    l2.position.set(lx, 0.05, -0.095);
    bridge.add(l1, l2);
  }
  group.add(bridge);

  // 4) Landmark 81 (Ho Chi Minh City)
  const lm81 = new THREE.Group();
  lm81.position.set(0.08, 0.2, 2.55);
  const plaza = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 24), rimMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.015;
  lm81.add(plaza);

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#93C5FD',
    metalness: 0.82,
    roughness: 0.16,
    emissive: '#1D4ED8',
    emissiveIntensity: 0.26,
  });
  const towerOffsets: Array<[number, number, number]> = [
    [0, 0, 1.58],
    [0.12, 0, 1.2],
    [-0.12, 0, 1.06],
    [0, 0.12, 0.94],
    [0, -0.12, 0.86],
    [0.12, 0.12, 0.65],
    [-0.12, -0.12, 0.56],
    [0.12, -0.12, 0.72],
    [-0.12, 0.12, 0.5],
  ];
  for (const [ox, oz, h] of towerOffsets) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, 0.11), glassMat);
    col.position.set(ox, h / 2, oz);
    col.castShadow = true;
    lm81.add(col);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 0.44, 8), goldMat);
  spire.position.set(0, 1.79, 0);
  lm81.add(spire);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: '#FBBF24',
    emissiveIntensity: 1.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), beaconMat);
  beacon.position.set(0, 2.02, 0);
  lm81.add(beacon);
  group.add(lm81);

  return {
    group,
    update(elapsed: number) {
      beaconMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 3.1) * 0.48;
      pearlMat.emissiveIntensity = 0.48 + Math.sin(elapsed * 2.4 + 1) * 0.36;
      boat.position.y = 0.04 + Math.sin(elapsed * 1.9) * 0.022;
      boat.rotation.z = Math.sin(elapsed * 1.45) * 0.05;
      boat.rotation.x = Math.cos(elapsed * 1.15) * 0.03;
    },
  };
}

export function createHouseMesh(accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.04, 0.25),
    new THREE.MeshStandardMaterial({ color: '#D6CBB8', roughness: 0.8 }),
  );
  plinth.position.y = 0.02;
  g.add(plinth);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.19, 0.22),
    new THREE.MeshStandardMaterial({ color: '#FAF3E6', roughness: 0.68 }),
  );
  wall.position.y = 0.135;
  wall.castShadow = true;
  g.add(wall);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.195, 0.14, 4),
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.42, metalness: 0.08 }),
  );
  roof.position.y = 0.295;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.232),
    new THREE.MeshStandardMaterial({ color: '#FDE68A', emissive: '#F59E0B', emissiveIntensity: 0.5 }),
  );
  win.position.y = 0.135;
  g.add(win);
  return g;
}

export function createHotelMesh(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.06, 0.36),
    new THREE.MeshStandardMaterial({ color: '#D49B35', roughness: 0.32, metalness: 0.65 }),
  );
  base.position.y = 0.03;
  base.castShadow = true;
  g.add(base);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.3),
    new THREE.MeshStandardMaterial({ color: '#FFF7E8', roughness: 0.42, metalness: 0.1 }),
  );
  body.position.y = 0.31;
  body.castShadow = true;
  g.add(body);

  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(0.47, 0.1, 0.35),
    new THREE.MeshStandardMaterial({ color: '#D49B35', roughness: 0.26, metalness: 0.72 }),
  );
  crown.position.y = 0.58;
  crown.castShadow = true;
  g.add(crown);

  const peak = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.2, 4),
    new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.42 }),
  );
  peak.position.y = 0.73;
  peak.rotation.y = Math.PI / 4;
  peak.castShadow = true;
  g.add(peak);

  const windowMat = new THREE.MeshStandardMaterial({ color: '#FEF08A', emissive: '#F59E0B', emissiveIntensity: 0.62 });
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.315), windowMat);
      w.position.set(col * 0.12, 0.22 + row * 0.19, 0);
      g.add(w);
    }
  }
  return g;
}

// BoxGeometry / RoundedBoxGeometry face slots: +X(0), -X(1), +Y(2), -Y(3), +Z(4), -Z(5)
const FACE_PIPS = [3, 4, 1, 6, 2, 5];

function getTargetRotationForPip(pip: number): { x: number; y: number; z: number } {
  switch (pip) {
    case 1: return { x: 0, y: 0, z: 0 };
    case 6: return { x: Math.PI, y: 0, z: 0 };
    case 2: return { x: -Math.PI / 2, y: 0, z: 0 };
    case 5: return { x: Math.PI / 2, y: 0, z: 0 };
    case 3: return { x: 0, y: 0, z: Math.PI / 2 };
    case 4: return { x: 0, y: 0, z: -Math.PI / 2 };
    default: return { x: 0, y: 0, z: 0 };
  }
}

export function createDiceRig(maxAnisotropy: number) {
  const group = new THREE.Group();
  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  // 3D Lacquer & Crimson-Velvet Dice Tray resting on the East Sea corner
  const trayX = -1.85;
  const trayZ = 1.62;
  const trayW = 2.48;
  const trayD = 1.68;
  const trayBaseY = BOARD_TOP_Y + 0.025;

  const velvetGeo = new THREE.BoxGeometry(trayW - 0.16, 0.05, trayD - 0.16);
  const velvetMat = new THREE.MeshStandardMaterial({ color: '#5F1622', roughness: 0.92, metalness: 0.02 });
  const velvet = new THREE.Mesh(velvetGeo, velvetMat);
  velvet.position.set(trayX, trayBaseY, trayZ);
  velvet.receiveShadow = true;
  group.add(velvet);
  extraGeos.push(velvetGeo);
  extraMats.push(velvetMat);

  const brassMat = new THREE.MeshStandardMaterial({ color: '#C9952E', roughness: 0.3, metalness: 0.72 });
  const wallH = 0.14;
  const wallT = 0.09;
  const wallFrontGeo = new THREE.BoxGeometry(trayW, wallH, wallT);
  const wallSideGeo = new THREE.BoxGeometry(wallT, wallH, trayD - wallT * 2);
  const wFront = new THREE.Mesh(wallFrontGeo, brassMat);
  wFront.position.set(trayX, trayBaseY + 0.05, trayZ + trayD / 2 - wallT / 2);
  wFront.castShadow = true;
  const wBack = new THREE.Mesh(wallFrontGeo, brassMat);
  wBack.position.set(trayX, trayBaseY + 0.05, trayZ - trayD / 2 + wallT / 2);
  wBack.castShadow = true;
  const wLeft = new THREE.Mesh(wallSideGeo, brassMat);
  wLeft.position.set(trayX - trayW / 2 + wallT / 2, trayBaseY + 0.05, trayZ);
  wLeft.castShadow = true;
  const wRight = new THREE.Mesh(wallSideGeo, brassMat);
  wRight.position.set(trayX + trayW / 2 - wallT / 2, trayBaseY + 0.05, trayZ);
  wRight.castShadow = true;
  group.add(wFront, wBack, wLeft, wRight);
  extraGeos.push(wallFrontGeo, wallSideGeo);
  extraMats.push(brassMat);

  // Rounded beveled ivory dice
  const textures: THREE.CanvasTexture[] = [];
  const materials = FACE_PIPS.map((pip) => {
    const tex = createDiceFaceTexture(pip, maxAnisotropy);
    textures.push(tex);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, metalness: 0.06 });
  });

  const dieSize = 0.7;
  const geo = new RoundedBoxGeometry(dieSize, dieSize, dieSize, 4, 0.11);
  const restY = trayBaseY + 0.025 + dieSize / 2;

  const die1 = new THREE.Mesh(geo, materials);
  const die2 = new THREE.Mesh(geo, materials);
  die1.castShadow = true;
  die2.castShadow = true;
  die1.receiveShadow = true;
  die2.receiveShadow = true;
  die1.position.set(-2.34, restY, 1.5);
  die2.position.set(-1.36, restY, 1.74);
  group.add(die1, die2);

  function setImmediate(d1: number, d2: number) {
    const r1 = getTargetRotationForPip(d1);
    const r2 = getTargetRotationForPip(d2);
    die1.rotation.set(r1.x, r1.y + 0.14, r1.z);
    die2.rotation.set(r2.x, r2.y - 0.18, r2.z);
    die1.position.set(-2.34, restY, 1.5);
    die2.position.set(-1.36, restY, 1.74);
  }

  function rollTo(d1: number, d2: number, reducedMotion: boolean) {
    if (reducedMotion) {
      setImmediate(d1, d2);
      return;
    }
    gsap.killTweensOf(die1.position);
    gsap.killTweensOf(die1.rotation);
    gsap.killTweensOf(die2.position);
    gsap.killTweensOf(die2.rotation);

    const r1 = getTargetRotationForPip(d1);
    const r2 = getTargetRotationForPip(d2);

    const spins = Math.PI * 4;
    const tl = gsap.timeline();
    tl.to(die1.position, { y: restY + 2.05, duration: 0.24, ease: 'power2.out' }, 0)
      .to(die1.position, { y: restY, duration: 0.36, ease: 'bounce.out' }, 0.24)
      .fromTo(
        die1.position,
        { x: -2.85, z: 2.22 },
        { x: -2.34, z: 1.5, duration: 0.56, ease: 'power2.out' },
        0,
      )
      .to(
        die1.rotation,
        { x: r1.x + spins, y: r1.y + 0.16 + Math.PI * 2, z: r1.z + Math.PI * 2, duration: 0.58, ease: 'power3.out' },
        0,
      )
      .to(die2.position, { y: restY + 2.25, duration: 0.26, ease: 'power2.out' }, 0.04)
      .to(die2.position, { y: restY, duration: 0.36, ease: 'bounce.out' }, 0.3)
      .fromTo(
        die2.position,
        { x: -1.8, z: 2.4 },
        { x: -1.36, z: 1.74, duration: 0.6, ease: 'power2.out' },
        0.04,
      )
      .to(
        die2.rotation,
        { x: r2.x + Math.PI * 6, y: r2.y - 0.18 + Math.PI * 2, z: r2.z + Math.PI * 2, duration: 0.6, ease: 'power3.out' },
        0.04,
      );
  }

  function dispose() {
    gsap.killTweensOf(die1.position);
    gsap.killTweensOf(die1.rotation);
    gsap.killTweensOf(die2.position);
    gsap.killTweensOf(die2.rotation);
    geo.dispose();
    extraGeos.forEach((g) => g.dispose());
    extraMats.forEach((m) => m.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }

  return { group, setImmediate, rollTo, dispose };
}
