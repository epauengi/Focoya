import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import * as THREE from "three";

const here = path.dirname(fileURLToPath(import.meta.url));
const testDirectory = fs.mkdtempSync(path.join(here, ".sa-test-"));
const threeUrl = pathToFileURL(
  path.resolve(here, "../../../../../node_modules/three/build/three.module.js"),
).href;

function rewriteImports(code) {
  return code
    .replace(/from\s+['"]three['"]/g, `from ${JSON.stringify(threeUrl)}`)
    .replace(/from\s+['"]@tanstack\/react-query['"]/g, `from ${JSON.stringify(pathToFileURL(path.join(testDirectory, "rqStub.mjs")).href)}`)
    .replace(/from\s+['"]\.\.\/\.\.\/\.\.\/\.\.\/auth\/session['"]/g, `from ${JSON.stringify(pathToFileURL(path.join(testDirectory, "sessionStub.mjs")).href)}`)
    .replace(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g, (_, rel) => {
      if (rel.endsWith(".mjs") || rel.endsWith(".js")) return `from '${rel}'`;
      return `from '${rel}.mjs'`;
    });
}

function compileFile(srcPath, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const raw = fs.readFileSync(srcPath, "utf8");
  const transpiled = ts.transpileModule(raw, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
  }).outputText;
  fs.writeFileSync(destPath, rewriteImports(transpiled));
  return destPath;
}

fs.writeFileSync(path.join(testDirectory, "rqStub.mjs"), "export function queryOptions(opt) { return opt; }\n");
fs.writeFileSync(path.join(testDirectory, "sessionStub.mjs"), "export async function apiRequest() { throw new Error('offline'); }\n");

compileFile(path.resolve(here, "../../../character/characterModel.ts"), path.join(testDirectory, "characterModel.mjs"));
compileFile(path.join(here, "soloArenaTypes.ts"), path.join(testDirectory, "soloArenaTypes.mjs"));
compileFile(path.join(here, "soloArenaProps.ts"), path.join(testDirectory, "soloArenaProps.mjs"));
compileFile(path.join(here, "soloArenaShaders.ts"), path.join(testDirectory, "soloArenaShaders.mjs"));
compileFile(path.join(here, "soloArenaAutoRig.ts"), path.join(testDirectory, "soloArenaAutoRig.mjs"));

const fightersDir = path.join(here, "fighters");
for (const entry of fs.readdirSync(fightersDir)) {
  if (!entry.endsWith(".ts")) continue;
  compileFile(path.join(fightersDir, entry), path.join(testDirectory, "fighters", entry.replace(/\.ts$/, ".mjs")));
}
compileFile(path.join(here, "soloArenaMovesets.ts"), path.join(testDirectory, "soloArenaMovesets.mjs"));
compileFile(path.join(here, "soloArenaVfx.ts"), path.join(testDirectory, "soloArenaVfx.mjs"));
compileFile(path.join(here, "soloArenaAnimator.ts"), path.join(testDirectory, "soloArenaAnimator.mjs"));

const charModel = await import(pathToFileURL(path.join(testDirectory, "characterModel.mjs")));
const soloTypes = await import(pathToFileURL(path.join(testDirectory, "soloArenaTypes.mjs")));
const soloProps = await import(pathToFileURL(path.join(testDirectory, "soloArenaProps.mjs")));
const soloShaders = await import(pathToFileURL(path.join(testDirectory, "soloArenaShaders.mjs")));
const soloAutoRig = await import(pathToFileURL(path.join(testDirectory, "soloArenaAutoRig.mjs")));
const soloMovesets = await import(pathToFileURL(path.join(testDirectory, "soloArenaMovesets.mjs")));
const soloVfx = await import(pathToFileURL(path.join(testDirectory, "soloArenaVfx.mjs")));
const soloAnim = await import(pathToFileURL(path.join(testDirectory, "soloArenaAnimator.mjs")));

after(() => fs.rmSync(testDirectory, { recursive: true, force: true }));

function createSyntheticHumanoidRig(targetHeight = 1.7, modelScale = 0.015) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(modelScale);
  root.add(model);

  const mkBone = (name, parent, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    b.rotation.set(rx, ry, rz);
    parent.add(b);
    return b;
  };

  const hips = mkBone("Hips", model, 0, 50, 0);
  const spine = mkBone("Spine", hips, 0, 10, 0);
  const chest = mkBone("Spine2", spine, 0, 12, 0);
  const head = mkBone("Head", chest, 0, 14, 0);
  mkBone("LEar1_5", head, 4, 8, 0);
  mkBone("REar1_8", head, -4, 8, 0);
  const lShoulder = mkBone("LeftShoulder", chest, 6, 10, 0);
  const lArm = mkBone("LeftArm", lShoulder, 8, 0, 0);
  const lForeArm = mkBone("LeftForeArm", lArm, 16, 0, 0);
  mkBone("LeftHand", lForeArm, 14, 0, 0);
  const rShoulder = mkBone("RightShoulder", chest, -6, 10, 0);
  const rArm = mkBone("RightArm", rShoulder, -8, 0, 0);
  const rForeArm = mkBone("RightForeArm", rArm, -16, 0, 0);
  mkBone("RightHand", rForeArm, -14, 0, 0);
  const lThigh = mkBone("LeftUpLeg", hips, 8, -4, 0);
  const lShin = mkBone("LeftLeg", lThigh, 0, -24, 0);
  mkBone("LeftFoot", lShin, 0, -22, 0);
  const rThigh = mkBone("RightUpLeg", hips, -8, -4, 0);
  const rShin = mkBone("RightLeg", rThigh, 0, -24, 0);
  mkBone("RightFoot", rShin, 0, -22, 0);
  const tail1 = mkBone("Tail1", hips, 0, 2, -6);
  const tail2 = mkBone("Tail2", tail1, 0, 2, -6);
  mkBone("Tail3", tail2, 0, 2, -6);

  return {
    root,
    model,
    mixer: null,
    clips: new Map(),
    activeAction: null,
    boundsHeight: targetHeight,
    baseModelY: 0,
    baseModelYaw: 0,
    hasDedicatedRunClip: false,
    bones: { hips, spine, chest, head, lArm, lForeArm, rArm, rForeArm, lThigh, lShin, rThigh, rShin, tail1 },
  };
}

function makeFighter(overrides = {}) {
  return {
    fighterCode: "skin_student",
    locked: true,
    x: -2,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 1000,
    maxHp: 1000,
    energy: 100,
    maxEnergy: 300,
    action: "IDLE",
    actionSkillSlot: null,
    actionTicks: 0,
    comboStep: 0,
    comboCount: 0,
    stunTicks: 0,
    invulnTicks: 0,
    blocking: false,
    charging: false,
    cd1Ms: 0,
    cd2Ms: 0,
    dashCdMs: 0,
    ...overrides,
  };
}

describe("Solo Arena fixed preset roster parity", () => {
  it("maps 1:1 with all 24 PRESET_CHARACTER_LIST fixed characters", () => {
    const presetCodes = charModel.PRESET_CHARACTER_LIST.map((c) => c.code).sort();
    const fighterCodes = soloTypes.STATIC_SOLO_FIGHTERS.map((f) => f.code).sort();
    assert.equal(presetCodes.length, 24);
    assert.deepEqual(fighterCodes, presetCodes);
  });

  it("has 24 individual fighter files with dedicated run, idle, crouch, dash, jump, combos, skills, ult, victory", () => {
    const presetCodes = charModel.PRESET_CHARACTER_LIST.map((c) => c.code).sort();
    const movesetCodes = Object.keys(soloMovesets.CHARACTER_MOVESETS).sort();
    assert.deepEqual(movesetCodes, presetCodes);
    for (const code of movesetCodes) {
      const ms = soloMovesets.CHARACTER_MOVESETS[code];
      for (const fn of ["idle", "run", "crouch", "dash", "jump", "combo1", "combo2", "combo3", "skill1", "skill2", "ultimate", "victory"]) {
        assert.equal(typeof ms[fn], "function", `${code} missing ${fn}()`);
      }
      assert.ok(ms.sourceRef.length > 3);
      assert.ok(ms.styleSummary.length > 3);
    }
  });

  it("matches backend FighterCatalog.java stats and skills 1:1", () => {
    const javaPath = path.resolve(
      here,
      "../../../../../../backend/study-room-backend/src/main/java/com/lofi/studyroombackend/game/games/arena/FighterCatalog.java",
    );
    const javaSrc = fs.readFileSync(javaPath, "utf8");
    const fighterRe = /fighter\("([^"]+)",\s*"[^"]+",\s*"[^"]+",\s*FighterArchetype\.[A-Z]+,\s*"[^"]+",\s*ElementVfx\.[A-Z_]+,\s*"[^"]+",\s*"[^"]+",\s*(\d+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\s\S]*?\))\)(?=\s*(?:,|\);))/g;

    const byCode = new Map();
    for (const m of javaSrc.matchAll(fighterRe)) {
      const [, code, maxHp, attackScale, moveSpeed, jumpForce, skillsBlock] = m;
      const skills = [];
      for (const sm of skillsBlock.matchAll(/(melee|dash|proj|multi|aoe|heal|ult)\(([^)]+)\)/g)) {
        const kind = sm[1];
        const parts = [...sm[2].matchAll(/"([^"]*)"|(-?\d+(?:\.\d+)?)|SkillDelivery\.[A-Z_]+/g)].map((p) => p[1] ?? p[2] ?? p[0]);
        if (kind === "melee") {
          skills.push({ id: parts[0], description: parts[2], damage: Number(parts[3]), cooldownMs: 0, energyGain: Number(parts[11]), healAmount: 0 });
        } else if (kind === "dash" || kind === "proj" || kind === "multi" || kind === "aoe") {
          skills.push({ id: parts[0], description: parts[2], damage: Number(parts[3]), cooldownMs: Number(parts[12]), energyGain: Number(parts[13]), healAmount: 0 });
        } else if (kind === "heal") {
          skills.push({ id: parts[0], description: parts[2], damage: Number(parts[3]), cooldownMs: Number(parts[12]), energyGain: Number(parts[13]), healAmount: Number(parts[14]) });
        } else if (kind === "ult") {
          skills.push({ id: parts[0], description: parts[2], damage: Number(parts[4]), cooldownMs: 0, energyGain: 0, healAmount: 0 });
        }
      }
      byCode.set(code, {
        maxHp: Number(maxHp),
        attackScale: Number(attackScale),
        moveSpeed: Number(moveSpeed),
        jumpForce: Number(jumpForce),
        skills,
      });
    }

    assert.equal(byCode.size, 24, "should parse all 24 fighters from FighterCatalog.java");
    for (const spec of soloTypes.STATIC_SOLO_FIGHTERS) {
      const j = byCode.get(spec.code);
      assert.ok(j, `missing ${spec.code} in FighterCatalog.java`);
      assert.equal(spec.maxHp, j.maxHp, `${spec.code} maxHp`);
      assert.equal(spec.attackScale, j.attackScale, `${spec.code} attackScale`);
      assert.equal(spec.moveSpeed, j.moveSpeed, `${spec.code} moveSpeed`);
      assert.equal(spec.jumpForce, j.jumpForce, `${spec.code} jumpForce`);
      const tsSkills = [spec.normalCombo, spec.skill1, spec.skill2, spec.ultimate];
      assert.equal(j.skills.length, 4, `${spec.code} skill count`);
      for (let i = 0; i < 4; i++) {
        assert.equal(tsSkills[i].id, j.skills[i].id, `${spec.code} skill[${i}].id`);
        assert.equal(tsSkills[i].description, j.skills[i].description, `${spec.code} skill[${i}].description`);
        assert.equal(tsSkills[i].damage, j.skills[i].damage, `${spec.code} skill[${i}].damage`);
        assert.equal(tsSkills[i].cooldownMs, j.skills[i].cooldownMs, `${spec.code} skill[${i}].cooldownMs`);
        assert.equal(tsSkills[i].energyGain, j.skills[i].energyGain, `${spec.code} skill[${i}].energyGain`);
        assert.equal(tsSkills[i].healAmount, j.skills[i].healAmount, `${spec.code} skill[${i}].healAmount`);
      }
    }
  });
});

describe("Solo Arena keyframe engine, GLSL shaders, sculpted props & 24-fighter stress test", () => {
  it("interpolates curved spherical limb arcs via sampleKeyframeTrack", () => {
    const mid = soloMovesets.slerpVec3([1, 0, 0], [0, 1, 0], 0.5);
    assert.ok(Math.abs(mid.length() - 1) < 1e-4, "slerpVec3 must stay normalized");
    assert.ok(Math.abs(mid.x - Math.SQRT1_2) < 1e-3 && Math.abs(mid.y - Math.SQRT1_2) < 1e-3);

    const pose = {
      bodyOffsetY: 0,
      bodyOffsetZ: 0,
      bodyPitch: 0,
      bodyRoll: 0,
      bodyYaw: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      blendRate: 14,
      rotDeltas: {},
      aimDirs: {},
      kirbyWandAngle: 0,
      kirbyWandTilt: 0,
      kirbyStarScale: 1,
      strikeSlot: null,
      trailActive: false,
      trailWidth: 0.28,
      propKind: null,
      propHand: "right",
      propScale: 1,
      propSwingPitch: 0,
      propSwingYaw: 0,
      allowNativeRunClip: false,
    };
    const track = [
      { t: 0, bodyPitch: 0, aim: { rArm: [1, 0, 0] } },
      { t: 0.5, ease: "easeOutQuint", bodyPitch: Math.PI, aim: { rArm: [0, 1, 0] } },
      { t: 1.0, ease: "easeInOutCubic", bodyPitch: Math.PI * 2, aim: { rArm: [0, 0, 1] } },
    ];
    soloMovesets.sampleKeyframeTrack(track, 0.5, pose);
    assert.ok(Math.abs(pose.bodyPitch - Math.PI) < 1e-3);
    assert.ok(pose.aimDirs.rArm.y > 0.99);
    soloMovesets.sampleKeyframeTrack(track, 1.0, pose);
    assert.ok(Math.abs(pose.bodyPitch - Math.PI * 2) < 1e-3, "must preserve multi-turn spin without wrap glitch");
  });

  it("constructs all 4 custom GLSL ShaderMaterials cleanly", () => {
    const slash = soloShaders.createEnergySlashShader("#60a5fa", "#ffffff");
    const shield = soloShaders.createFresnelShieldShader("#38bdf8");
    const core = soloShaders.createEnergyCoreShader("#facc15", "#ffffff");
    const rune = soloShaders.createGroundRuneShader("#a855f7", "#ffffff", 0);
    for (const mat of [slash, shield, core, rune]) {
      assert.ok(mat instanceof THREE.ShaderMaterial);
      assert.ok(mat.vertexShader.length > 20);
      assert.ok(mat.fragmentShader.length > 20);
      mat.dispose();
    }
  });

  it("builds, updates, and disposes all 38 sculpted 3D combat props cleanly (main + offhand)", () => {
    const root = new THREE.Group();
    const hand = new THREE.Bone();
    hand.position.set(0.3, 1.0, 0.2);
    const foreArm = new THREE.Bone();
    foreArm.position.set(0.15, 0.9, 0.1);
    const head = new THREE.Bone();
    head.position.set(0, 1.5, 0);
    root.add(hand, foreArm, head);
    root.updateMatrixWorld(true);

    const ctrl = new soloProps.FighterPropController(root);
    assert.equal(soloProps.ALL_COMBAT_PROP_KINDS.length, 38);
    for (const kind of soloProps.ALL_COMBAT_PROP_KINDS) {
      ctrl.setDesired(kind, "#38bdf8", 1.1, 0.4, 0.2);
      ctrl.update(root, hand, foreArm, 1.0, 0.016);
      ctrl.setOffhandDesired(kind, kind === "take_copter" ? "head" : kind === "pomodoro_halo" || kind === "rc_drone" ? "back" : "left", "#facc15", 1.0, 0.2, 0.1);
      ctrl.updateOffhand(root, kind === "take_copter" ? head : hand, foreArm, 1.0, 0.016);
      const tip = new THREE.Vector3();
      const offTip = new THREE.Vector3();
      assert.equal(ctrl.getTipWorldPos(tip), true, `tip missing for ${kind}`);
      assert.equal(ctrl.getOffhandTipWorldPos(offTip), true, `offhand tip missing for ${kind}`);
      assert.ok(Number.isFinite(tip.x) && Number.isFinite(tip.y) && Number.isFinite(tip.z));
      assert.ok(Number.isFinite(offTip.x) && Number.isFinite(offTip.y) && Number.isFinite(offTip.z));
    }
    // Verify single-bone arm rotation tracking (Sakura/Jigglypuff regression check)
    ctrl.setDesired("katana", "#60a5fa", 1.0, 0, 0);
    hand.quaternion.set(0, 0, 0, 1);
    root.updateMatrixWorld(true);
    ctrl.update(root, hand, hand, 1.0, 0.016);
    const tipA = new THREE.Vector3();
    ctrl.getTipWorldPos(tipA);
    hand.quaternion.setFromEuler(new THREE.Euler(1.1, 0.2, 0));
    root.updateMatrixWorld(true);
    ctrl.update(root, hand, hand, 1.0, 0.016);
    const tipB = new THREE.Vector3();
    ctrl.getTipWorldPos(tipB);
    assert.ok(tipA.distanceTo(tipB) > 0.2, "prop must rotate with single-bone arm quaternion");
    ctrl.dispose();
  });

  it("auto-rigs static unrigged Snorlax and Kirby meshes into SkinnedMesh skeletons without mutating original geometry", () => {
    // Synthetic Snorlax static mesh
    const snorlaxGeom = new THREE.BoxGeometry(1.2, 1.5, 0.8, 4, 4, 4);
    const snorlaxMat = new THREE.MeshStandardMaterial({ color: "#115e59" });
    const snorlaxMesh = new THREE.Mesh(snorlaxGeom, snorlaxMat);
    snorlaxMesh.name = "Object_2";
    const sModel = new THREE.Group();
    sModel.add(snorlaxMesh);
    const sSkels = [];
    const sOwned = [];
    const sRes = soloAutoRig.autoRigStaticFighter(sModel, "skin_snorlax", sSkels, sOwned);
    assert.equal(sRes.rigged, true);
    assert.equal(sSkels.length, 1);
    assert.equal(sOwned.length, 1);
    assert.equal(snorlaxGeom.getAttribute("skinIndex"), undefined, "original cached geometry must not be mutated");
    let foundSkinned = null;
    sModel.traverse((o) => {
      if (o.isSkinnedMesh) foundSkinned = o;
    });
    assert.ok(foundSkinned, "Snorlax should become a SkinnedMesh");
    assert.equal(foundSkinned.skeleton.bones.length, 18);
    const wAttr = foundSkinned.geometry.getAttribute("skinWeight");
    for (let i = 0; i < wAttr.count; i++) {
      const sum = wAttr.getX(i) + wAttr.getY(i) + wAttr.getZ(i) + wAttr.getW(i);
      assert.ok(Math.abs(sum - 1) < 1e-3, `weight sum ${sum} must be normalized`);
    }

    // Synthetic Kirby static submeshes + rigid Star Rod
    const kModel = new THREE.Group();
    const kBody = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), new THREE.MeshStandardMaterial({ name: "body" }));
    kBody.name = "Object_10";
    const kFeet = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.4, 2, 2, 2), new THREE.MeshStandardMaterial({ name: "foot" }));
    kFeet.name = "Object_6";
    kFeet.position.y = -0.45;
    const kEyes = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshStandardMaterial({ name: "eyes" }));
    kEyes.name = "Object_5";
    const kMouth = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshStandardMaterial({ name: "mouth" }));
    kMouth.name = "Object_9";
    const kStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshStandardMaterial({ name: "star" }));
    kStar.name = "Star";
    kModel.add(kBody, kFeet, kEyes, kMouth, kStar);
    const kSkels = [];
    const kOwned = [];
    const kRes = soloAutoRig.autoRigStaticFighter(kModel, "skin_kirby", kSkels, kOwned);
    assert.equal(kRes.rigged, true);
    assert.ok(kRes.kirbyEyes, "Kirby eyes submesh should be tracked");
    assert.ok(kRes.kirbyMouth, "Kirby mouth submesh should be tracked");
    assert.equal(kStar.isSkinnedMesh, undefined, "Kirby Star Rod must stay rigid");
  });

  it("injects virtual hand/foot sockets for Sakura and Chiikawa and assigns authentic VFX signatures", () => {
    // Sakura single-bone arm rig
    const sRoot = new THREE.Group();
    const sModel = new THREE.Group();
    sRoot.add(sModel);
    const body = new THREE.Bone(); body.name = "Body"; body.position.set(0, 0.9, 0); sModel.add(body);
    const arm1 = new THREE.Bone(); arm1.name = "Arm1"; arm1.position.set(0.3, 0.25, 0); body.add(arm1);
    const armM1 = new THREE.Bone(); armM1.name = "Arm-1"; armM1.position.set(-0.3, 0.25, 0); body.add(armM1);
    const thigh1 = new THREE.Bone(); thigh1.name = "Thigh1"; thigh1.position.set(0.15, -0.35, 0); body.add(thigh1);
    const shin1 = new THREE.Bone(); shin1.name = "Shin1"; shin1.position.set(0, -0.3, 0); thigh1.add(shin1);
    const sRig = { root: sRoot, model: sModel, mixer: null, clips: new Map(), activeAction: null, boundsHeight: 1.6, baseModelY: 0, baseModelYaw: 0, hasDedicatedRunClip: false, ownedGeometries: [], disposeSkeletons: [] };
    const sAnim = new soloAnim.SoloArenaFighterAnimator(sRig, "skin_sakura");
    assert.ok(sAnim.bones.has("lHand"), "Sakura should receive virtual lHand socket");
    assert.ok(sAnim.bones.has("rHand"), "Sakura should receive virtual rHand socket");
    sAnim.dispose();

    // Authentic signature VFX verification
    const expectedVfx = {
      skin_astronaut: "solar_plasma",
      skin_astro: "solar_plasma",
      skin_barista: "espresso_steam",
      skin_snorlax: "seismic_earth",
      skin_sakura: "azure_blossom",
      skin_cat: "moon_blade",
      skin_student: "focus_ink",
      skin_dekisugi: "focus_ink",
      skin_librarian: "study_pages",
      skin_doraemon: "tech_air",
      skin_suneo: "tech_air",
    };
    for (const [code, sig] of Object.entries(expectedVfx)) {
      if (!soloMovesets.CHARACTER_MOVESETS[code]) continue;
      assert.equal(soloMovesets.CHARACTER_MOVESETS[code].vfxSignature, sig, `${code} vfxSignature mismatch`);
    }
  });

  it("runs all 24 fighters across all combat states (including backstep, aerial attack, victory) with zero NaNs", () => {
    const states = [
      { action: "IDLE" },
      { action: "IDLE", vx: 0.24 }, // forward run
      { action: "IDLE", vx: -0.22, facing: 1 }, // backstep retreat
      { action: "IDLE", blocking: true },
      { action: "DASH" },
      { action: "IDLE", y: 0.8, vy: 0.2 }, // jump
      { action: "ATTACK", comboStep: 1, actionTicks: 6, y: 0.8, vy: 0.05 }, // aerial attack
      { action: "ATTACK", comboStep: 1, actionTicks: 6 },
      { action: "ATTACK", comboStep: 2, actionTicks: 6 },
      { action: "ATTACK", comboStep: 3, actionTicks: 8 },
      { action: "SKILL_1", actionSkillSlot: "SKILL_1", actionTicks: 10 },
      { action: "SKILL_2", actionSkillSlot: "SKILL_2", actionTicks: 10 },
      { action: "ULTIMATE", actionSkillSlot: "ULTIMATE", actionTicks: 18 },
      { action: "STUN", stunTicks: 5 },
      { action: "KO", hp: 0 },
    ];

    for (const spec of soloTypes.STATIC_SOLO_FIGHTERS) {
      const rig = createSyntheticHumanoidRig(1.6, 0.015);
      rig.ownedGeometries = [];
      rig.disposeSkeletons = [];
      const anim = new soloAnim.SoloArenaFighterAnimator(rig, spec.code);
      for (let i = 0; i < states.length; i++) {
        for (let t = 0; t <= 240; t += 40) {
          anim.update({
            fighter: makeFighter({ fighterCode: spec.code, ...states[i] }),
            spec,
            dt: 0.04,
            nowMs: 100 + i * 300 + t,
            elapsedSec: (100 + i * 300 + t) * 0.001,
            isWinner: i === 0 && t > 120,
            isLoser: false,
            isIntro: false,
            reducedMotion: false,
            hitstopFrozen: false,
          });
          assert.ok(Number.isFinite(rig.model.position.y), `${spec.code} NaN pos.y`);
          assert.ok(Number.isFinite(rig.model.rotation.x), `${spec.code} NaN rot.x`);
          assert.ok(Number.isFinite(rig.root.scale.y), `${spec.code} NaN scale.y`);
          assert.equal(rig.model.scale.x, 0.015, `${spec.code} must preserve normalized model.scale`);
        }
      }
      anim.dispose();
    }
  });

  it("gives distinct run locomotion silhouettes to iconic fighters", () => {
    const sampleRun = (code) => {
      const rig = createSyntheticHumanoidRig(1.6, 0.015);
      const anim = new soloAnim.SoloArenaFighterAnimator(rig, code);
      const spec = soloTypes.getFighterSpec(code);
      for (let t = 0; t <= 220; t += 16) {
        anim.update({
          fighter: makeFighter({ fighterCode: code, action: "IDLE", vx: 0.25 }),
          spec,
          dt: 0.016,
          nowMs: 100 + t,
          elapsedSec: 0.25 + t * 0.001,
          isWinner: false,
          isLoser: false,
          isIntro: false,
          reducedMotion: false,
          hitstopFrozen: false,
        });
      }
      const res = {
        pitch: rig.model.rotation.x,
        y: rig.model.position.y,
        prop: anim.activePropKind,
        rArmQ: rig.bones.rArm.quaternion.clone(),
      };
      anim.dispose();
      return res;
    };

    const pikachu = sampleRun("skin_pikachu");
    const mario = sampleRun("skin_mario");
    const gengar = sampleRun("skin_gengar");
    const sakura = sampleRun("skin_sakura");
    const psyduck = sampleRun("skin_psyduck");

    assert.ok(pikachu.pitch > 0.55, "Pikachu should gallop low on all fours");
    assert.ok(gengar.y > 0.08, "Gengar should hover-glide while running");
    assert.equal(sakura.prop, "katana", "Sakura should sprint carrying her katana");
    assert.ok(mario.rArmQ.angleTo(psyduck.rArmQ) > 0.25, "Mario airplane-run should differ from Psyduck waddle");
  });

  it("constructs stylized cel-rim material enhancement and all 4 new VFX GLSL shaders cleanly", () => {
    const slash = soloShaders.createCrescentSlashShader("#38bdf8", "#ffffff");
    const aura = soloShaders.createKiAuraShader("#facc15", "#ffffff");
    const crack = soloShaders.createGroundCrackShader("#f97316", "#fef08a");
    const beam = soloShaders.createSwirlBeamShader("#a855f7", "#ffffff");
    for (const mat of [slash, aura, crack, beam]) {
      assert.ok(mat instanceof THREE.ShaderMaterial);
      assert.ok(mat.vertexShader.length > 20);
      assert.ok(mat.fragmentShader.length > 20);
      mat.dispose();
    }

    const std = new THREE.MeshStandardMaterial({ color: "#60a5fa", roughness: 0.2, metalness: 0.1 });
    const uniforms = soloShaders.enhanceFighterMaterial(std, "#38bdf8");
    assert.ok(std.roughness >= 0.62, "enhanceFighterMaterial should soften plastic specular glare");
    assert.ok(uniforms.uRimStrength.value > 0);
    assert.equal(typeof std.customProgramCacheKey, "function");
    assert.equal(std.customProgramCacheKey(), "focoya-cel-rim-v2");
    std.dispose();

    // Regression check: strip redundant full-albedo emissiveMap (Chiikawa Usagi overexposure fix)
    const tex = new THREE.Texture();
    const usagiMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: "#ffffff",
      emissiveIntensity: 1,
      roughness: 0.4,
    });
    soloShaders.enhanceFighterMaterial(usagiMat, "#fde047");
    assert.equal(usagiMat.emissiveMap, null);
    assert.equal(usagiMat.emissive.getHex(), 0x000000);
    assert.equal(usagiMat.emissiveIntensity, 0);
    assert.ok(usagiMat.roughness >= 0.78);
    usagiMat.dispose();
    tex.dispose();
  });

  it("keeps pole-vector computeAimBoneLocalQuat finite even on 180-degree opposite vectors", () => {
    const rig = createSyntheticHumanoidRig(1.7, 0.015);
    const bones = soloAnim.discoverCombatBones(rig.model);
    const rArm = bones.get("rArm");
    assert.ok(rArm, "synthetic rig should have rArm");

    const opposite = rArm.restDirChar.clone().negate();
    const { targetLocal, totalCharDelta } = soloAnim.computeAimBoneLocalQuat(
      rArm,
      opposite,
      new THREE.Quaternion(),
      1,
    );
    for (const c of [targetLocal.x, targetLocal.y, targetLocal.z, targetLocal.w]) {
      assert.ok(Number.isFinite(c), "targetLocal quaternion must be finite");
    }
    for (const c of [totalCharDelta.x, totalCharDelta.y, totalCharDelta.z, totalCharDelta.w]) {
      assert.ok(Number.isFinite(c), "totalCharDelta quaternion must be finite");
    }
  });

  it("discovers secondary spring bones, emits one-shot slash cues, dual trail anchors, and multi-tier hit reacts", () => {
    const rig = createSyntheticHumanoidRig(1.65, 0.015);
    const head = rig.bones.head;
    const jaw = new THREE.Bone();
    jaw.name = "Face_Jaw";
    head.add(jaw);
    const hair = new THREE.Bone();
    hair.name = "Hair1";
    head.add(hair);
    const skirt = new THREE.Bone();
    skirt.name = "Skirt";
    rig.bones.hips.add(skirt);

    const anim = new soloAnim.SoloArenaFighterAnimator(rig, "skin_student");
    assert.ok(anim.secondaryBones.length >= 3, "should detect jaw, hair, skirt, and tail tips");

    const spec = soloTypes.getFighterSpec("skin_student");
    let sawSlash = false;
    let sawDual = false;
    const tip = new THREE.Vector3();
    const base = new THREE.Vector3();

    for (let t = 0; t <= 320; t += 40) {
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_student", action: "ATTACK", comboStep: 1, actionTicks: 7 }),
        spec,
        dt: 0.04,
        nowMs: 500 + t,
        elapsedSec: (500 + t) * 0.001,
        isWinner: false,
        isLoser: false,
        isIntro: false,
        reducedMotion: false,
        hitstopFrozen: false,
      });
      if (anim.consumeSlashCue()) sawSlash = true;
      const dual = anim.getDualTrailWorldPos(tip, base);
      if (dual.active && dual.hasBase) sawDual = true;
    }
    assert.equal(sawSlash, true, "attack combo should emit a one-shot slash cue");
    assert.equal(sawDual, true, "hand combo should provide paired tip+base dual trail anchors");

    // Multi-tier hit react should produce finite poses for all tiers
    for (const tier of ["light", "heavy", "launch", "crit"]) {
      anim.triggerHitReact(tier);
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_student", action: "STUN", stunTicks: 6, y: tier === "launch" ? 0.5 : 0 }),
        spec,
        dt: 0.032,
        nowMs: 900,
        elapsedSec: 0.9,
        isWinner: false,
        isLoser: false,
        isIntro: false,
        reducedMotion: false,
        hitstopFrozen: false,
      });
      assert.ok(Number.isFinite(rig.model.rotation.x), `hit react ${tier} must be finite`);
    }
    anim.dispose();
  });

  it("builds cinematic arena post-process shader and drives facial micro-expression bones cleanly", () => {
    const post = soloShaders.createArenaPostShader();
    assert.ok(post.uniforms.uVignette);
    assert.ok(post.uniforms.uChromatic);
    assert.ok(post.uniforms.uFlash);
    assert.ok(post.fragmentShader.includes("uChromatic"));

    const rig = createSyntheticHumanoidRig(1.65, 0.015);
    const eyeL = new THREE.Bone();
    eyeL.name = "Face_EyeL";
    const eyeR = new THREE.Bone();
    eyeR.name = "Face_EyeR";
    const brow = new THREE.Bone();
    brow.name = "BrowCenterL";
    rig.bones.head.add(eyeL, eyeR, brow);

    const anim = new soloAnim.SoloArenaFighterAnimator(rig, "skin_student");
    assert.equal(anim.facialBones.length, 3);
    const spec = soloTypes.getFighterSpec("skin_student");

    for (const action of ["IDLE", "ATTACK", "STUN"]) {
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_student", action }),
        spec,
        dt: 0.04,
        nowMs: 1200,
        elapsedSec: action === "IDLE" ? 3.5 : 1.2, // triggers blink in IDLE
        isWinner: false,
        isLoser: false,
        isIntro: false,
        reducedMotion: false,
        hitstopFrozen: false,
      });
      assert.ok(Number.isFinite(eyeL.scale.y));
      assert.ok(Number.isFinite(brow.quaternion.x));
    }
    assert.ok(eyeL.scale.y < 1.0, "eye bone should squash during blink/wince/fierce pose");
    anim.dispose();
  });

  it("stands Pikachu upright by canceling GLTF_created_0 +90X bind tilt on Pikachu_46", () => {
    const root = new THREE.Group();
    const model = new THREE.Group();
    model.scale.setScalar(0.015);
    root.add(model);

    const mkBone = (name, parent, x = 0, y = 0, z = 0) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(x, y, z);
      parent.add(b);
      return b;
    };

    const gltfRoot = new THREE.Group();
    gltfRoot.name = "GLTF_created_0";
    gltfRoot.rotation.x = Math.PI / 2;
    model.add(gltfRoot);

    const rootJoint = mkBone("GLTF_created_0_rootJoint", gltfRoot);
    const pikachu46 = mkBone("Pikachu_46", rootJoint);
    const origin = mkBone("Origin_34", pikachu46);
    const waist = mkBone("Waist_33", origin, 0, 0.116, 0.003);
    const spine1 = mkBone("Spine1_19", waist, 0, 0.066, 0.002);
    const spine2 = mkBone("Spine2_18", spine1, 0, 0.042, 0.003);
    const head = mkBone("Head_9", spine2, 0, 0.059, 0.02);
    const lEar = mkBone("LEar1_5", head, 0.055, 0.117, -0.037);
    const hips = mkBone("Hips_32", waist);
    const lThigh = mkBone("LThigh_23", hips, 0.064, -0.006, -0.02);
    const lLeg = mkBone("LLeg_22", lThigh, 0.01, -0.04, 0.04);
    const lFoot = mkBone("LFoot_21", lLeg, -0.008, -0.054, -0.035);
    const tail1 = mkBone("Tail1_30", hips, 0, -0.013, -0.09);

    const rig = {
      root,
      model,
      mixer: null,
      clips: new Map(),
      activeAction: null,
      boundsHeight: 1.28,
      baseModelY: 0,
      baseModelYaw: 0,
      hasDedicatedRunClip: false,
      bones: { hips, spine: spine1, chest: spine2, head, lThigh, lShin: lLeg, lFoot, tail1 },
    };

    const anim = new soloAnim.SoloArenaFighterAnimator(rig, "skin_pikachu");

    assert.ok(Math.abs(pikachu46.quaternion.x - -Math.SQRT1_2) < 1e-5);
    assert.ok(Math.abs(pikachu46.quaternion.y) < 1e-5);
    assert.ok(Math.abs(pikachu46.quaternion.z) < 1e-5);
    assert.ok(Math.abs(pikachu46.quaternion.w - Math.SQRT1_2) < 1e-5);

    rig.root.updateMatrixWorld(true);
    const headPos = new THREE.Vector3();
    const earPos = new THREE.Vector3();
    const footPos = new THREE.Vector3();
    head.getWorldPosition(headPos);
    lEar.getWorldPosition(earPos);
    lFoot.getWorldPosition(footPos);

    assert.ok(headPos.y > footPos.y, `Head_9 (${headPos.y}) must be above LFoot_21 (${footPos.y})`);
    assert.ok(earPos.y > headPos.y, `LEar1_5 (${earPos.y}) must be above Head_9 (${headPos.y})`);

    const spec = soloTypes.getFighterSpec("skin_pikachu");
    const states = [
      { action: "IDLE" },
      { action: "IDLE", vx: 0.25 },
      { action: "ATTACK", comboStep: 1, actionTicks: 6 },
    ];
    for (let i = 0; i < states.length; i++) {
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_pikachu", ...states[i] }),
        spec,
        dt: 0.04,
        nowMs: 200 + i * 200,
        elapsedSec: (200 + i * 200) * 0.001,
        isWinner: false,
        isLoser: false,
        isIntro: false,
        reducedMotion: false,
        hitstopFrozen: false,
      });
      assert.ok(Number.isFinite(rig.model.position.y));
      assert.ok(Number.isFinite(rig.model.rotation.x));
      assert.ok(Number.isFinite(rig.root.scale.y));
      assert.equal(rig.model.scale.x, 0.015);
    }

    anim.dispose();
  });

  it("prevents mid-animation T-pose collapse via per-channel bracketing on sparse keyframes", () => {
    const sparseTrack = [
      { t: 0.0, bodyOffsetZ: 0 },
      { t: 0.14, ease: "easeInBack", bodyOffsetZ: -0.06, aim: { lArm: [0.58, -0.12, -0.8] } },
      { t: 0.32, ease: "easeOutQuint", bodyOffsetZ: 0.3, aim: { lArm: [-0.06, 0.1, 0.99] } },
      { t: 0.6, ease: "easeOutQuad", bodyOffsetZ: 0.15 },
      { t: 1.0, ease: "easeInOutCubic", bodyOffsetZ: 0 },
    ];
    for (const p of [0.05, 0.25, 0.5, 0.75, 0.95]) {
      const pose = {
        bodyOffsetY: 0, bodyOffsetZ: 0, bodyPitch: 0, bodyRoll: 0, bodyYaw: 0,
        scaleX: 1, scaleY: 1, scaleZ: 1, blendRate: 14, rotDeltas: {}, aimDirs: {},
        kirbyWandAngle: 0, kirbyWandTilt: 0, kirbyStarScale: 1, strikeSlot: null,
        trailActive: false, trailWidth: 0.28, propKind: null, propHand: "right",
        propScale: 1, propSwingPitch: 0, propSwingYaw: 0, allowNativeRunClip: false,
      };
      soloMovesets.sampleKeyframeTrack(sparseTrack, p, pose);
      assert.ok(pose.aimDirs.lArm, `lArm must stay populated at p=${p}`);
      assert.ok(Math.abs(pose.aimDirs.lArm.length() - 1) < 1e-3, `lArm must stay normalized at p=${p}`);
      assert.ok(pose.aimDirs.rArm && pose.aimDirs.lThigh && pose.aimDirs.rThigh, `stance limbs must stay populated at p=${p}`);
    }
  });

  it("keeps Kirby Star Rod scale bounded by restScale and hides conflicting baked hand attachments", () => {
    // 1. Kirby Star restScale regression test (0.1854 must never blow up to 1.0..2.45)
    const kRoot = new THREE.Group();
    const kModel = new THREE.Group();
    kRoot.add(kModel);
    const kBody = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 6), new THREE.MeshStandardMaterial({ name: "body" }));
    kBody.name = "Object_10";
    const kWand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45), new THREE.MeshStandardMaterial({ name: "foot" }));
    kWand.name = "柱体";
    kWand.position.set(-0.55, 0.57, 0.03);
    kWand.scale.setScalar(0.7019);
    const kStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshStandardMaterial({ name: "star" }));
    kStar.name = "Star";
    kStar.position.set(-0.58, 0.81, 0.02);
    kStar.scale.setScalar(0.1854);
    kModel.add(kBody, kWand, kStar);

    const kRig = {
      root: kRoot, model: kModel, mixer: null, clips: new Map(), activeAction: null,
      boundsHeight: 1.22, baseModelY: 0, baseModelYaw: 0, hasDedicatedRunClip: false,
      ownedGeometries: [], disposeSkeletons: [],
    };
    const kAnim = new soloAnim.SoloArenaFighterAnimator(kRig, "skin_kirby");
    const kSpec = soloTypes.getFighterSpec("skin_kirby");
    for (const st of [
      { action: "IDLE" },
      { action: "ATTACK", comboStep: 3, actionTicks: 8 },
      { action: "SKILL_1", actionSkillSlot: "SKILL_1", actionTicks: 10 },
      { action: "ULTIMATE", actionSkillSlot: "ULTIMATE", actionTicks: 18 },
    ]) {
      for (let dt = 0; dt <= 400; dt += 40) {
        kAnim.update({
          fighter: makeFighter({ fighterCode: "skin_kirby", ...st }),
          spec: kSpec, dt: 0.04, nowMs: 200 + dt, elapsedSec: 0.2 + dt * 0.001,
          isWinner: false, isLoser: false, isIntro: false, reducedMotion: false, hitstopFrozen: false,
        });
        assert.ok(kStar.scale.x >= 0 && kStar.scale.x <= 0.26, `Kirby Star scale exploded to ${kStar.scale.x}`);
      }
    }
    kAnim.dispose();

    // 2. Baked hand attachment hiding regression test (must hide attach-lefthand/righthand, keep hands/back)
    const aRig = createSyntheticHumanoidRig(1.7, 1.0);
    const lHandProp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    lHandProp.name = "attach-lefthand-mesh";
    const rHandProp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    rHandProp.name = "attach-righthand-mesh";
    const gloves = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    gloves.name = "attach-hands-mesh";
    const oxygenPack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial());
    oxygenPack.name = "attach-back-mesh";
    aRig.model.add(lHandProp, rHandProp, gloves, oxygenPack);

    const aAnim = new soloAnim.SoloArenaFighterAnimator(aRig, "skin_astro");
    assert.equal(lHandProp.visible, false, "attach-lefthand-mesh must be hidden in Solo Arena");
    assert.equal(rHandProp.visible, false, "attach-righthand-mesh must be hidden in Solo Arena");
    assert.equal(gloves.visible, true, "attach-hands-mesh gloves must remain visible");
    assert.equal(oxygenPack.visible, true, "attach-back-mesh oxygen pack must remain visible");
    aAnim.dispose();
  });

  it("smoothly cross-blends IDLE<->RUN, engages clavicles, and handles intro, 3-phase stun/KO, and 3-hit air combos", () => {
    // 1. IDLE <-> RUN smooth ramp continuity + clavicle engagement
    const rig = createSyntheticHumanoidRig(1.65, 0.015);
    const lShoulder = rig.model.getObjectByName("LeftShoulder");
    const rShoulder = rig.model.getObjectByName("RightShoulder");
    const lShoulderRest = lShoulder.quaternion.clone();
    const rShoulderRest = rShoulder.quaternion.clone();
    const anim = new soloAnim.SoloArenaFighterAnimator(rig, "skin_student");
    const spec = soloTypes.getFighterSpec("skin_student");

    const vxRamp = [0, 0.03, 0.09, 0.18, 0.25];
    let prevArmQ = null;
    for (let i = 0; i < vxRamp.length; i++) {
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_student", action: "IDLE", vx: vxRamp[i] }),
        spec, dt: 0.016, nowMs: 100 + i * 16, elapsedSec: 0.1 + i * 0.016,
        isWinner: false, isLoser: false, isIntro: false, reducedMotion: false, hitstopFrozen: false,
      });
      const curArmQ = rig.bones.rArm.quaternion.clone();
      if (prevArmQ) {
        assert.ok(curArmQ.angleTo(prevArmQ) < 0.45, `discontinuous jump at vx=${vxRamp[i]}: ${curArmQ.angleTo(prevArmQ)}`);
      }
      prevArmQ = curArmQ;
    }

    // Punch frame should automatically engage clavicles away from restLocalQuat
    for (let t = 0; t <= 220; t += 20) {
      anim.update({
        fighter: makeFighter({ fighterCode: "skin_student", action: "ATTACK", comboStep: 2, actionTicks: 7, actionTotalTicks: 7, actionSeq: 2 }),
        spec, dt: 0.02, nowMs: 500 + t, elapsedSec: 0.5 + t * 0.001,
        isWinner: false, isLoser: false, isIntro: false, reducedMotion: false, hitstopFrozen: false,
      });
    }
    assert.ok(
      lShoulder.quaternion.angleTo(lShoulderRest) > 0.01 || rShoulder.quaternion.angleTo(rShoulderRest) > 0.01,
      "clavicle bones should engage automatically during combat strikes",
    );
    anim.dispose();

    // 2. All 24 fighters: ROUND_INTRO, 3-phase STUN, 3-stage KO, and 3-hit airborne combos
    for (const fSpec of soloTypes.STATIC_SOLO_FIGHTERS) {
      const fRig = createSyntheticHumanoidRig(1.6, 0.015);
      fRig.ownedGeometries = [];
      fRig.disposeSkeletons = [];
      const fAnim = new soloAnim.SoloArenaFighterAnimator(fRig, fSpec.code);
      const scenarios = [
        { label: "intro", fighter: { action: "IDLE" }, isIntro: true, steps: [0, 300, 600] },
        { label: "stun", fighter: { action: "STUN", stunTicks: 6, actionTotalTicks: 8, actionSeq: 3 }, isIntro: false, steps: [0, 120, 320] },
        { label: "ko", fighter: { action: "KO", hp: 0, actionSeq: 4 }, isIntro: false, steps: [0, 220, 380, 640] },
        { label: "air1", fighter: { action: "ATTACK", comboStep: 1, y: 0.85, vy: 0.1, actionTotalTicks: 7, actionSeq: 5 }, isIntro: false, steps: [80, 160] },
        { label: "air2", fighter: { action: "ATTACK", comboStep: 2, y: 0.85, vy: 0.0, actionTotalTicks: 7, actionSeq: 6 }, isIntro: false, steps: [80, 160] },
        { label: "air3", fighter: { action: "ATTACK", comboStep: 3, y: 0.85, vy: -0.15, actionTotalTicks: 8, actionSeq: 7 }, isIntro: false, steps: [80, 180] },
      ];
      let airPitch2 = 0;
      let airPitch3 = 0;
      for (const sc of scenarios) {
        for (const dtMs of sc.steps) {
          fAnim.update({
            fighter: makeFighter({ fighterCode: fSpec.code, ...sc.fighter }),
            spec: fSpec, dt: 0.032, nowMs: 1000 + dtMs, elapsedSec: 1 + dtMs * 0.001,
            isWinner: false, isLoser: sc.label === "ko", isIntro: sc.isIntro,
            reducedMotion: false, hitstopFrozen: false,
          });
          assert.ok(Number.isFinite(fRig.model.position.y), `${fSpec.code} ${sc.label} NaN pos.y`);
          assert.ok(Number.isFinite(fRig.model.rotation.x), `${fSpec.code} ${sc.label} NaN rot.x`);
          assert.ok(Number.isFinite(fRig.root.scale.y), `${fSpec.code} ${sc.label} NaN scale.y`);
        }
        if (sc.label === "air2") airPitch2 = fRig.model.rotation.x;
        if (sc.label === "air3") airPitch3 = fRig.model.rotation.x;
      }
      assert.ok(Math.abs(airPitch3 - airPitch2) > 0.05, `${fSpec.code} air combo steps 2 and 3 should be distinct`);
      fAnim.dispose();
    }
  });

  it("updates 28-segment Catmull-Rom CombatRibbonTrail cleanly and parses projectile vy / moveDir / canCancel", () => {
    const scene = new THREE.Scene();
    const trail = new soloVfx.CombatRibbonTrail(scene);
    assert.equal(trail.mesh.geometry.getAttribute("position").count, 56, "28 segments * 2 vertices = 56");

    for (let i = 0; i < 12; i++) {
      trail.update(new THREE.Vector3(Math.cos(i * 0.3), Math.sin(i * 0.3) + 1, 0), true, "#38bdf8", 0.35, i * 0.016);
    }
    assert.equal(trail.mesh.visible, true);
    const posArr = trail.mesh.geometry.getAttribute("position").array;
    for (let i = 0; i < posArr.length; i++) {
      assert.ok(Number.isFinite(posArr[i]), "ribbon vertex must be finite");
    }

    for (let i = 0; i < 12; i++) {
      trail.updateDual(
        new THREE.Vector3(Math.cos(i * 0.35) * 1.4, Math.sin(i * 0.35) * 1.4 + 1, 0),
        new THREE.Vector3(Math.cos(i * 0.35) * 0.7, Math.sin(i * 0.35) * 0.7 + 1, 0),
        true, "#facc15", "#ffffff", i * 0.016,
      );
    }
    assert.equal(trail.mesh.visible, true);
    trail.dispose();

    const parsed = soloTypes.parseSoloArenaState({
      phase: "FIGHTING",
      round: 1,
      maxRounds: 3,
      roundsToWin: 2,
      roundsP1: 0,
      roundsP2: 0,
      stage: "autumn",
      roundSeconds: 60,
      roundRemainingMs: 55000,
      fighters: {
        P1: { fighterCode: "skin_pikachu", maxHp: 900, hp: 900, moveDir: 1, canCancel: true },
        P2: { fighterCode: "skin_doraemon", maxHp: 1000, hp: 1000, moveDir: -1, canCancel: false },
      },
      projectiles: [
        { id: 1, owner: "P1", vfx: "LIGHTNING", x: 0, y: 1.0, vx: 0.45, vy: 0.04, radius: 0.35, empowered: false },
      ],
      events: [],
    });
    assert.ok(parsed);
    assert.equal(parsed.fighters.P1.moveDir, 1);
    assert.equal(parsed.fighters.P1.canCancel, true);
    assert.equal(parsed.fighters.P2.moveDir, -1);
    assert.equal(parsed.projectiles[0].vy, 0.04);
  });
});
