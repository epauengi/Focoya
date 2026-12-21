import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  BODY_TONE_PALETTES,
  OUTFIT_PALETTES,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";

export type CharacterRig = {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyesOpen: THREE.Group;
  eyesHappy: THREE.Group;
  studyBookProp: THREE.Group;
  coffeeProp: THREE.Group;
  auraGroup: THREE.Group;
  auraParticles: THREE.Object3D[];
  tailGroup: THREE.Group | null;
  pedestalGlow: THREE.Mesh;
};

function vinylMat(color: string | number, roughness = 0.48, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

function glossyMat(color: string | number, roughness = 0.14) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
}

function addHeadgear(headGroup: THREE.Group, code: string) {
  if (code === "h0") {
    // Neat dark studio bangs hair
    const hairMat = vinylMat("#263044", 0.56);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.675, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    cap.position.y = 0.045;
    cap.scale.set(1.03, 0.96, 1.0);
    headGroup.add(cap);
    // Side tufts
    const tuftL = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 6, 12), hairMat);
    tuftL.position.set(-0.56, 0.02, 0.15);
    tuftL.rotation.z = 0.2;
    headGroup.add(tuftL);
    const tuftR = tuftL.clone();
    tuftR.position.x = 0.56;
    tuftR.rotation.z = -0.2;
    headGroup.add(tuftR);
    // Cute bangs arc
    for (let i = -2; i <= 2; i++) {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), hairMat);
      bang.position.set(i * 0.17, 0.31 - Math.abs(i) * 0.02, 0.51 - Math.abs(i) * 0.04);
      bang.scale.set(0.95, 1.25, 0.65);
      headGroup.add(bang);
    }
    return;
  }

  if (code === "h1") {
    // Midnight Beanie (Default Focoya look)
    const knitMat = vinylMat("#233457", 0.72);
    const cuffMat = vinylMat("#1b2845", 0.78);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.685, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.54), knitMat);
    dome.position.y = 0.08;
    dome.scale.set(1.02, 0.98, 1.0);
    headGroup.add(dome);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.605, 0.115, 14, 32), cuffMat);
    cuff.rotation.x = Math.PI / 2 - 0.12;
    cuff.position.set(0, 0.18, -0.02);
    headGroup.add(cuff);
    // Tiny stitched tag
    const tag = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.11, 0.04, 2, 0.015), vinylMat("#3b82f6", 0.5));
    tag.position.set(0.32, 0.16, 0.56);
    tag.rotation.y = 0.52;
    headGroup.add(tag);
    // Soft pom on top
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), vinylMat("#3b82f6", 0.7));
    pom.position.set(0, 0.77, -0.08);
    headGroup.add(pom);
    return;
  }

  if (code === "h2") {
    // Hair base + studio over-ear Lofi headphones
    addHeadgear(headGroup, "h0");
    const bandMat = vinylMat("#1f2937", 0.42, 0.2);
    const cupMat = vinylMat("#e2e8f0", 0.35, 0.15);
    const glowMat = new THREE.MeshStandardMaterial({
      color: "#60a5fa",
      emissive: "#2563eb",
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.055, 12, 32, Math.PI), bandMat);
    band.position.y = 0.08;
    headGroup.add(band);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.13, 20), cupMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.7, 0.03, 0.04);
      headGroup.add(cup);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 10, 20), glowMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * 0.765, 0.03, 0.04);
      headGroup.add(ring);
    }
    return;
  }

  if (code === "h3") {
    // Warm artist beret
    const beretMat = vinylMat("#6b4423", 0.76);
    const stemMat = vinylMat("#422813", 0.75);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.57, 0.13, 28), beretMat);
    brim.position.set(0.05, 0.34, -0.02);
    brim.rotation.z = -0.14;
    headGroup.add(brim);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.67, 26, 18), beretMat);
    puff.scale.set(1.06, 0.42, 1.04);
    puff.position.set(0.09, 0.48, -0.03);
    puff.rotation.z = -0.14;
    headGroup.add(puff);
    const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.08, 4, 8), stemMat);
    stem.position.set(0.13, 0.76, -0.04);
    stem.rotation.z = -0.18;
    headGroup.add(stem);
    return;
  }

  if (code === "h4") {
    // Cute cat ears headband
    addHeadgear(headGroup, "h0");
    const earMat = vinylMat("#3f4c66", 0.58);
    const innerMat = vinylMat("#f5a3b8", 0.62);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.04, 10, 28, Math.PI), earMat);
    band.position.y = 0.08;
    headGroup.add(band);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.38, 16), earMat);
      ear.position.set(side * 0.42, 0.66, 0.02);
      ear.rotation.z = -side * 0.32;
      headGroup.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), innerMat);
      inner.position.set(side * 0.42, 0.64, 0.095);
      inner.rotation.z = -side * 0.32;
      headGroup.add(inner);
    }
    return;
  }

  if (code === "h5") {
    // Cozy bear hood with rounded ears
    const furMat = vinylMat("#8b5a3a", 0.8);
    const innerMat = vinylMat("#ebd2b6", 0.72);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.695, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), furMat);
    hood.position.y = 0.06;
    headGroup.add(hood);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), furMat);
      ear.position.set(side * 0.49, 0.56, 0.0);
      headGroup.add(ear);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), innerMat);
      inner.position.set(side * 0.49, 0.55, 0.09);
      headGroup.add(inner);
    }
    return;
  }

  if (code === "h6") {
    // Legendary Astronaut Glass Helmet
    const ringMat = vinylMat("#cbd5e1", 0.3, 0.45);
    const accentMat = vinylMat("#f97316", 0.4, 0.2);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#c7e2ff",
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 30, 24), glassMat);
    dome.position.set(0, 0.04, 0.02);
    headGroup.add(dome);
    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.075, 12, 30), ringMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.set(0, -0.5, 0);
    headGroup.add(neckRing);
    // Tiny antenna
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), ringMat);
    stem.position.set(0.68, 0.54, -0.05);
    stem.rotation.z = -0.35;
    headGroup.add(stem);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), accentMat);
    bulb.position.set(0.75, 0.69, -0.05);
    headGroup.add(bulb);
    return;
  }

  if (code === "h7") {
    // Night Owl Wizard Hat
    const hatMat = vinylMat("#2c225a", 0.62);
    const goldMat = glossyMat("#fbbf24", 0.24);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.07, 32), hatMat);
    brim.position.set(0, 0.35, -0.02);
    brim.rotation.x = -0.08;
    headGroup.add(brim);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 10, 28), goldMat);
    band.rotation.x = Math.PI / 2 - 0.08;
    band.position.set(0, 0.4, -0.02);
    headGroup.add(band);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.53, 0.92, 24), hatMat);
    cone.position.set(-0.04, 0.82, -0.08);
    cone.rotation.z = 0.14;
    cone.rotation.x = -0.14;
    headGroup.add(cone);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), goldMat);
    star.position.set(0, 0.46, 0.52);
    headGroup.add(star);
  }
}

function addAccessory(
  root: THREE.Group,
  bodyGroup: THREE.Group,
  headGroup: THREE.Group,
  leftArm: THREE.Group,
  rightArm: THREE.Group,
  code: string,
) {
  if (code === "a1") {
    // Round scholar glasses
    const frameMat = glossyMat("#eab308", 0.22);
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 10, 24), frameMat);
      ring.position.set(side * 0.225, -0.04, 0.59);
      headGroup.add(ring);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.024), frameMat);
    bridge.position.set(0, -0.03, 0.59);
    headGroup.add(bridge);
  } else if (code === "a2") {
    // Cozy knit scarf
    const scarfMat = vinylMat("#1d4ed8", 0.72);
    const trimMat = vinylMat("#93c5fd", 0.72);
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.1, 12, 28), scarfMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, 0.44, 0.02);
    bodyGroup.add(wrap);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.42, 0.06, 2, 0.02), scarfMat);
    tail.position.set(0.22, 0.2, 0.36);
    tail.rotation.z = -0.18;
    bodyGroup.add(tail);
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.06, 0.065, 1, 0.01), trimMat);
    stripe.position.set(0.24, 0.05, 0.365);
    stripe.rotation.z = -0.18;
    bodyGroup.add(stripe);
  } else if (code === "a3") {
    // Mini travel backpack
    const packMat = vinylMat("#d97706", 0.65);
    const flapMat = vinylMat("#b45309", 0.68);
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.6, 0.26, 4, 0.08), packMat);
    pack.position.set(0, 0.08, -0.4);
    bodyGroup.add(pack);
    const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.26, 0.1, 3, 0.04), flapMat);
    pocket.position.set(0, -0.04, -0.52);
    bodyGroup.add(pocket);
  } else if (code === "a4") {
    // Warm latte cup held near left hand
    const cupMat = vinylMat("#f8fafc", 0.32);
    const sleeveMat = vinylMat("#92400e", 0.72);
    const lidMat = vinylMat("#334155", 0.45);
    const cup = new THREE.Group();
    cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.08, 0.24, 16), cupMat));
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.088, 0.1, 16), sleeveMat);
    cup.add(sleeve);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 16), lidMat);
    lid.position.y = 0.13;
    cup.add(lid);
    cup.position.set(-0.08, -0.34, 0.18);
    leftArm.add(cup);
  } else if (code === "a5") {
    // Small crystalline star wings
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: "#e0f2fe",
      emissive: "#60a5fa",
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    for (const side of [-1, 1]) {
      const upper = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.28, 0.06, 3, 0.05), wingMat);
      upper.position.set(side * 0.56, 0.26, -0.34);
      upper.rotation.z = side * 0.38;
      upper.rotation.y = -side * 0.25;
      bodyGroup.add(upper);
      const lower = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.18, 0.05, 3, 0.04), wingMat);
      lower.position.set(side * 0.46, 0.02, -0.35);
      lower.rotation.z = side * 0.18;
      lower.rotation.y = -side * 0.25;
      bodyGroup.add(lower);
    }
  } else if (code === "a6") {
    // Classic leather study book tucked under right hand
    const coverMat = vinylMat("#1e40af", 0.58);
    const pageMat = vinylMat("#f8fafc", 0.72);
    const book = new THREE.Group();
    book.add(new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.34, 0.075, 2, 0.02), coverMat));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.31, 0.055), pageMat);
    pages.position.x = 0.015;
    book.add(pages);
    book.position.set(0.11, -0.34, 0.14);
    book.rotation.set(0.35, -0.3, 0.15);
    rightArm.add(book);
  }
  void root;
}

function addAura(auraGroup: THREE.Group, auraParticles: THREE.Object3D[], code: string) {
  if (code === "u1") {
    // Blue focus orbit ring
    const mat = new THREE.MeshBasicMaterial({ color: "#6ee7b7", transparent: true, opacity: 0.7 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.028, 10, 48), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.04;
    auraGroup.add(ring);
    auraParticles.push(ring);
  } else if (code === "u2") {
    // Sakura floating petals
    const mat = new THREE.MeshStandardMaterial({
      color: "#f9a8d4",
      emissive: "#ec4899",
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    for (let i = 0; i < 6; i++) {
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mat);
      petal.scale.set(1.2, 0.35, 0.8);
      const angle = (i / 6) * Math.PI * 2;
      petal.position.set(Math.cos(angle) * 0.96, -0.35 + (i % 3) * 0.48, Math.sin(angle) * 0.96);
      petal.userData = { angle, baseY: petal.position.y, radius: 0.96, phase: i * 1.1 };
      auraGroup.add(petal);
      auraParticles.push(petal);
    }
  } else if (code === "u3") {
    // Night fireflies
    const mat = new THREE.MeshBasicMaterial({ color: "#fde68a" });
    for (let i = 0; i < 7; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), mat);
      const angle = (i / 7) * Math.PI * 2;
      const radius = 0.88 + (i % 2) * 0.18;
      dot.position.set(Math.cos(angle) * radius, -0.45 + (i % 4) * 0.38, Math.sin(angle) * radius);
      dot.userData = { angle, baseY: dot.position.y, radius, phase: i * 0.95 };
      auraGroup.add(dot);
      auraParticles.push(dot);
    }
  } else if (code === "u4") {
    // Legendary golden halo & base ring
    const goldMat = glossyMat("#fbbf24", 0.18);
    goldMat.emissive = new THREE.Color("#f59e0b");
    goldMat.emissiveIntensity = 0.55;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 10, 36), goldMat);
    halo.rotation.x = Math.PI / 2 - 0.1;
    halo.position.y = 1.48;
    auraGroup.add(halo);
    auraParticles.push(halo);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.032, 10, 48), goldMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = -1.04;
    auraGroup.add(baseRing);
    auraParticles.push(baseRing);
  }
}

export function buildCharacterRig(appearance: CharacterAppearance): CharacterRig {
  const tone = BODY_TONE_PALETTES[appearance.bodyToneCode] ?? BODY_TONE_PALETTES.p0;
  const outfit = OUTFIT_PALETTES[appearance.outfitCode] ?? OUTFIT_PALETTES.o0;

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = vinylMat(tone.skin, 0.44);
  const outfitMat = vinylMat(outfit.main, 0.56);
  const accentMat = vinylMat(outfit.secondary, 0.52);
  const pantsMat = vinylMat(outfit.pants, 0.65);
  const shoeMat = vinylMat(outfit.shoe, 0.48);

  // Torso (chunky rounded chibi sweater)
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.86, 0.56, 5, 0.18), outfitMat);
  torso.position.y = 0.02;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Collar / front accent detail
  if (appearance.outfitCode === "o2" || appearance.outfitCode === "o3") {
    const innerShirt = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.62, 0.06, 2, 0.02), accentMat);
    innerShirt.position.set(0, 0.06, 0.275);
    bodyGroup.add(innerShirt);
    if (appearance.outfitCode === "o3") {
      // Barista apron bib
      const bib = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.52, 0.06, 2, 0.02), accentMat);
      bib.position.set(0, -0.1, 0.28);
      bodyGroup.add(bib);
    }
  } else if (appearance.outfitCode === "o7") {
    // Astro chest panel
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.26, 0.09, 2, 0.03), accentMat);
    pack.position.set(0, 0.14, 0.28);
    bodyGroup.add(pack);
    const oxy = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.56, 0.24, 3, 0.06), accentMat);
    oxy.position.set(0, 0.08, -0.36);
    bodyGroup.add(oxy);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 22), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.42, 0);
    bodyGroup.add(collar);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.5, 0.26, 0);
  const armGeom = new THREE.CapsuleGeometry(0.14, 0.34, 8, 14);
  const leftSleeve = new THREE.Mesh(armGeom, outfitMat);
  leftSleeve.position.y = -0.16;
  leftArm.add(leftSleeve);
  const handGeom = new THREE.SphereGeometry(0.125, 14, 12);
  const leftHand = new THREE.Mesh(handGeom, skinMat);
  leftHand.position.y = -0.4;
  leftArm.add(leftHand);
  leftArm.rotation.z = 0.22;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.5, 0.26, 0);
  const rightSleeve = new THREE.Mesh(armGeom, outfitMat);
  rightSleeve.position.y = -0.16;
  rightArm.add(rightSleeve);
  const rightHand = new THREE.Mesh(handGeom, skinMat);
  rightHand.position.y = -0.4;
  rightArm.add(rightHand);
  rightArm.rotation.z = -0.22;
  bodyGroup.add(rightArm);

  // Legs + rounded shoes
  const legGeom = new THREE.CapsuleGeometry(0.145, 0.24, 8, 14);
  const shoeGeom = new RoundedBoxGeometry(0.29, 0.16, 0.42, 3, 0.07);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, -0.46, 0);
  const lLegMesh = new THREE.Mesh(legGeom, pantsMat);
  lLegMesh.position.y = -0.18;
  leftLeg.add(lLegMesh);
  const lShoe = new THREE.Mesh(shoeGeom, shoeMat);
  lShoe.position.set(0, -0.44, 0.07);
  leftLeg.add(lShoe);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, -0.46, 0);
  const rLegMesh = new THREE.Mesh(legGeom, pantsMat);
  rLegMesh.position.y = -0.18;
  rightLeg.add(rLegMesh);
  const rShoe = new THREE.Mesh(shoeGeom, shoeMat);
  rShoe.position.set(0, -0.44, 0.07);
  rightLeg.add(rShoe);
  bodyGroup.add(rightLeg);

  // Optional cute tail for Cat Onesie (o5)
  let tailGroup: THREE.Group | null = null;
  if (appearance.outfitCode === "o5") {
    tailGroup = new THREE.Group();
    tailGroup.position.set(0, -0.28, -0.28);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 12), outfitMat);
    tail.position.set(0.14, 0.16, -0.14);
    tail.rotation.x = -0.65;
    tail.rotation.z = -0.4;
    tailGroup.add(tail);
    bodyGroup.add(tailGroup);
  }

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0.02);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.65, 32, 26), skinMat);
  headMesh.scale.set(1.03, 0.94, 0.97);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Open glossy eyes (Qbit-style expressive ovals)
  const eyesOpen = new THREE.Group();
  const eyeMat = glossyMat("#141926", 0.08);
  const sparkleMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), eyeMat);
    eye.scale.set(0.92, 1.38, 0.55);
    eye.position.set(side * 0.22, -0.04, 0.585);
    eyesOpen.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), sparkleMat);
    glint.position.set(side * 0.2 + 0.025, 0.015, 0.635);
    eyesOpen.add(glint);
  }
  headGroup.add(eyesOpen);

  // Happy curved eyes (for BREAK pose)
  const eyesHappy = new THREE.Group();
  eyesHappy.visible = false;
  for (const side of [-1, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 18, Math.PI), eyeMat);
    arc.position.set(side * 0.22, -0.055, 0.6);
    eyesHappy.add(arc);
  }
  headGroup.add(eyesHappy);

  // Soft cheek blush
  const cheekMat = new THREE.MeshBasicMaterial({
    color: tone.cheek,
    transparent: true,
    opacity: 0.6,
  });
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), cheekMat);
    blush.scale.set(1.2, 0.55, 0.35);
    blush.position.set(side * 0.37, -0.17, 0.51);
    headGroup.add(blush);
  }

  // Headgear & Accessories
  addHeadgear(headGroup, appearance.headgearCode);
  addAccessory(root, bodyGroup, headGroup, leftArm, rightArm, appearance.accessoryCode);

  // Pose Props (hidden unless active pose)
  const studyBookProp = new THREE.Group();
  studyBookProp.visible = false;
  const openCover = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.34, 0.05, 2, 0.015), vinylMat("#1e3a8a", 0.55));
  const openPages = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.3, 0.055, 2, 0.015), vinylMat("#f8fafc", 0.72));
  openPages.position.z = 0.015;
  studyBookProp.add(openCover, openPages);
  studyBookProp.position.set(0, 0.02, 0.56);
  studyBookProp.rotation.x = -0.65;
  bodyGroup.add(studyBookProp);

  const coffeeProp = new THREE.Group();
  coffeeProp.visible = false;
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.22, 16), vinylMat("#fef3c7", 0.35));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 16), vinylMat("#78350f", 0.5));
  rim.position.y = 0.095;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 16), vinylMat("#fef3c7", 0.35));
  handle.position.set(0.11, 0, 0);
  coffeeProp.add(mug, rim, handle);
  coffeeProp.position.set(0.06, -0.36, 0.2);
  rightArm.add(coffeeProp);

  // Aura & subtle studio pedestal glow
  const auraGroup = new THREE.Group();
  const auraParticles: THREE.Object3D[] = [];
  addAura(auraGroup, auraParticles, appearance.auraCode);
  root.add(auraGroup);

  const pedestalGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 36),
    new THREE.MeshBasicMaterial({
      color: "#60a5fa",
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  );
  pedestalGlow.rotation.x = -Math.PI / 2;
  pedestalGlow.position.y = -1.045;
  root.add(pedestalGlow);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyesOpen,
    eyesHappy,
    studyBookProp,
    coffeeProp,
    auraGroup,
    auraParticles,
    tailGroup,
    pedestalGlow,
  };
}

export function applyCharacterPose(
  rig: CharacterRig,
  pose: CharacterPose,
  elapsedSec: number,
  reducedMotion = false,
) {
  const t = reducedMotion ? 0 : elapsedSec;

  // Periodic natural blink in IDLE/STUDYING
  const blinkCycle = t % 3.8;
  const isBlinking = !reducedMotion && blinkCycle > 3.64 && blinkCycle < 3.78;

  if (pose === "STUDYING") {
    rig.bodyGroup.position.y = Math.sin(t * 1.4) * 0.02;
    rig.bodyGroup.rotation.x = 0.08;
    rig.headGroup.rotation.x = 0.14 + Math.sin(t * 1.2) * 0.025;
    rig.headGroup.rotation.y = Math.sin(t * 0.7) * 0.06;
    rig.leftArm.rotation.set(-0.75, 0, -0.35);
    rig.rightArm.rotation.set(-0.75, 0, 0.35);
    rig.eyesOpen.visible = true;
    rig.eyesOpen.scale.y = isBlinking ? 0.12 : 1;
    rig.eyesHappy.visible = false;
    rig.studyBookProp.visible = true;
    rig.coffeeProp.visible = false;
    (rig.pedestalGlow.material as THREE.MeshBasicMaterial).color.set("#6ee7b7");
  } else if (pose === "BREAK") {
    rig.bodyGroup.position.y = Math.abs(Math.sin(t * 2.2)) * 0.04;
    rig.bodyGroup.rotation.x = -0.02;
    rig.headGroup.rotation.x = -0.04 + Math.sin(t * 1.8) * 0.03;
    rig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.08;
    rig.leftArm.rotation.set(-0.1, 0, 0.32 + Math.sin(t * 2.0) * 0.06);
    rig.rightArm.rotation.set(-0.92, 0, -0.18 + Math.sin(t * 1.8) * 0.05);
    rig.eyesOpen.visible = false;
    rig.eyesHappy.visible = true;
    rig.studyBookProp.visible = false;
    rig.coffeeProp.visible = true;
    (rig.pedestalGlow.material as THREE.MeshBasicMaterial).color.set("#fcd34d");
  } else {
    rig.bodyGroup.position.y = Math.sin(t * 1.7) * 0.028;
    rig.bodyGroup.rotation.x = 0;
    rig.headGroup.rotation.x = Math.sin(t * 1.0) * 0.025;
    rig.headGroup.rotation.y = Math.sin(t * 0.65) * 0.08;
    rig.leftArm.rotation.set(Math.sin(t * 1.1) * 0.04, 0, 0.22 + Math.sin(t * 1.4) * 0.025);
    rig.rightArm.rotation.set(-Math.sin(t * 1.1) * 0.04, 0, -0.22 - Math.sin(t * 1.4) * 0.025);
    rig.eyesOpen.visible = true;
    rig.eyesOpen.scale.y = isBlinking ? 0.12 : 1;
    rig.eyesHappy.visible = false;
    rig.studyBookProp.visible = false;
    rig.coffeeProp.visible = false;
    (rig.pedestalGlow.material as THREE.MeshBasicMaterial).color.set("#60a5fa");
  }

  if (rig.tailGroup) {
    rig.tailGroup.rotation.y = Math.sin(t * 2.4) * 0.25;
  }

  for (const obj of rig.auraParticles) {
    const data = obj.userData as { angle?: number; baseY?: number; radius?: number; phase?: number };
    if (typeof data.angle === "number" && typeof data.radius === "number" && typeof data.baseY === "number") {
      const a = data.angle + t * 0.55;
      obj.position.x = Math.cos(a) * data.radius;
      obj.position.z = Math.sin(a) * data.radius;
      obj.position.y = data.baseY + Math.sin(t * 1.6 + (data.phase ?? 0)) * 0.1;
    } else {
      obj.rotation.z = t * 0.4;
    }
  }
}

export function disposeCharacterRig(root: THREE.Object3D) {
  const seenGeoms = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (node.geometry && !seenGeoms.has(node.geometry)) {
        seenGeoms.add(node.geometry);
        node.geometry.dispose();
      }
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        if (mat && !seenMats.has(mat)) {
          seenMats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}
