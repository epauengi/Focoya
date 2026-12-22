import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import fs from "node:fs";
import { URL } from "node:url";
import ts from "typescript";

const modelSource = fs.readFileSync(new URL("./characterModel.ts", import.meta.url), "utf8");
const modelCode = ts.transpileModule(modelSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext },
}).outputText;
const model = await import(`data:text/javascript;base64,${Buffer.from(modelCode).toString("base64")}`);

describe("character assets", () => {
  it("attaches held items to the animated right hand on every custom base", async () => {
    const { createServer } = await import("vite");
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true } });
    try {
      const builder = await server.ssrLoadModule("/src/features/character/characterBuilder3D.ts");
      const { MeshoptDecoder } = await import("three/addons/libs/meshopt_decoder.module.js");
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const load = (file) => loader.parseAsync(Uint8Array.from(fs.readFileSync(new URL(`../../../public/characters/${file}.glb`, import.meta.url))).buffer, "");
      const accessory = await load("accessories/magic_wand");
      for (const baseStyle of ["POLYFORK", "QUATERNIUS"]) {
        for (const baseGender of ["FEMALE", "MALE"]) {
          const sceneGltf = await load(`custom/${baseStyle}_${baseGender}`.toLowerCase());
          const hand = baseStyle === "POLYFORK" ? "RightHand" : "MiddleHandR";
          const appearance = { ...model.DEFAULT_CHARACTER_APPEARANCE, baseStyle, baseGender, accessoryCode: "a9" };
          const template = { targetHeight: 1.7, hideMeshes: [], baseSkinHex: "#d9ae8c", yawOffset: 0, poseClips: model.PRESET_CHARACTER_LIST[0].poseClips };
          const rig = builder.buildCharacterRig(appearance, { mode: "CUSTOM", sceneGltf, template, accessory, hatConfig: { hairColor: "#000000" } });
          assert.equal(rig.root.getObjectByName(hand).children.length, sceneGltf.scene.getObjectByName(hand).children.length + 1);
          builder.disposeCharacterRig(rig);
        }
      }
    } finally {
      await server.close();
    }
  });

  it("ships valid GLB files for all 24 preset characters", () => {
    assert.equal(model.PRESET_CHARACTER_LIST.length, 24);
    for (const spec of model.PRESET_CHARACTER_LIST) {
      const filePath = new URL(`../../../public${spec.modelUrl}`, import.meta.url);
      assert.ok(fs.existsSync(filePath), `Missing preset model: ${spec.modelUrl}`);
      const data = fs.readFileSync(filePath);
      assert.equal(data.toString("ascii", 0, 4), "glTF", `Not a valid GLB: ${spec.modelUrl}`);
      assert.equal(data.readUInt32LE(8), data.length, `Truncated GLB: ${spec.modelUrl}`);
    }
  });

  it("ships local Draco decoder assets for compressed Pokemon GLBs", () => {
    for (const file of ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]) {
      assert.ok(
        fs.existsSync(new URL(`../../../public/draco/${file}`, import.meta.url)),
        `Missing Draco decoder file: ${file}`,
      );
    }
  });

  it("ships valid GLB files for all 4 custom avatar bases (2 Polyfork + 2 Quaternius) and accessories", () => {
    const required = [
      "/characters/custom/polyfork_female.glb",
      "/characters/custom/polyfork_male.glb",
      "/characters/custom/quaternius_female.glb",
      "/characters/custom/quaternius_male.glb",
      "/characters/accessories/hat_beanie.glb",
      "/characters/accessories/hat_cap.glb",
      "/characters/accessories/hat_straw.glb",
      "/characters/accessories/headphones.glb",
      "/characters/accessories/backpack.glb",
      "/characters/accessories/coffee_cup.glb",
      "/characters/accessories/book.glb",
      "/characters/accessories/guitar.glb",
      "/characters/accessories/magic_wand.glb",
      "/characters/accessories/crown.glb",
      "/characters/accessories/wizard_hat.glb",
    ];
    for (const rel of required) {
      const data = fs.readFileSync(new URL(`../../../public${rel}`, import.meta.url));
      assert.equal(data.toString("ascii", 0, 4), "glTF", `Not a valid GLB: ${rel}`);
      assert.equal(data.readUInt32LE(8), data.length, `Truncated GLB: ${rel}`);
    }
  });
});

describe("characterModel v2 encoding & separation", () => {
  it("encodes and decodes v2 Preset character keys under 50 chars", () => {
    const doraemon = model.makePresetAppearance("skin_doraemon");
    const key = model.encodeCharacterAvatarKey(doraemon);
    assert.equal(key, "char:v2:p:s8");
    assert.ok(key.length <= 50);
    assert.equal(model.isCharacterAvatarKey(key), true);
    const decoded = model.decodeCharacterAvatarKey(key);
    assert.equal(decoded.mode, "PRESET");
    assert.equal(decoded.activePresetCode, "skin_doraemon");
  });

  it("encodes and decodes v2 Custom Avatar keys for all 4 Male/Female + Polyfork/Quaternius combos", () => {
    const polyMale = {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "MALE",
      baseStyle: "POLYFORK",
      bodyToneCode: "p2",
      headgearCode: "h10",
      outfitCode: "o7",
      accessoryCode: "a8",
      auraCode: "u4",
    };
    const polyMaleKey = model.encodeCharacterAvatarKey(polyMale);
    assert.equal(polyMaleKey, "char:v2:c:m:p2:h10:o7:a8:u4");
    assert.ok(polyMaleKey.length <= 50);
    assert.deepEqual(model.decodeCharacterAvatarKey(polyMaleKey), polyMale);

    const polyFemale = { ...polyMale, baseGender: "FEMALE" };
    const polyFemaleKey = model.encodeCharacterAvatarKey(polyFemale);
    assert.equal(polyFemaleKey, "char:v2:c:f:p2:h10:o7:a8:u4");
    assert.deepEqual(model.decodeCharacterAvatarKey(polyFemaleKey), polyFemale);

    const qMale = { ...polyMale, baseStyle: "QUATERNIUS" };
    const qMaleKey = model.encodeCharacterAvatarKey(qMale);
    assert.equal(qMaleKey, "char:v2:c:mq:p2:h10:o7:a8:u4");
    assert.ok(qMaleKey.length <= 50);
    assert.deepEqual(model.decodeCharacterAvatarKey(qMaleKey), qMale);

    const qFemale = { ...polyFemale, baseStyle: "QUATERNIUS" };
    const qFemaleKey = model.encodeCharacterAvatarKey(qFemale);
    assert.equal(qFemaleKey, "char:v2:c:fq:p2:h10:o7:a8:u4");
    assert.ok(qFemaleKey.length <= 50);
    assert.deepEqual(model.decodeCharacterAvatarKey(qFemaleKey), qFemale);
  });

  it("decodes legacy char:v1 keys as Custom Avatar with POLYFORK default", () => {
    const decoded = model.decodeCharacterAvatarKey("char:v1:p1:h4:o2:a1:u3");
    assert.deepEqual(decoded, {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "FEMALE",
      baseStyle: "POLYFORK",
      bodyToneCode: "p1",
      headgearCode: "h4",
      outfitCode: "o2",
      accessoryCode: "a1",
      auraCode: "u3",
    });
  });

  it("ignores legacy avatar-1..8 and invalid keys", () => {
    for (const invalid of [null, undefined, "", "avatar-1", "avatar-8", "char:v2:bad", "char:v1:bad"]) {
      assert.equal(model.isCharacterAvatarKey(invalid), false);
      assert.equal(model.decodeCharacterAvatarKey(invalid), null);
    }
  });

  it("keeps Preset characters and Custom items strictly separated", () => {
    const custom = {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "MALE",
      baseStyle: "POLYFORK",
      bodyToneCode: "p0",
      headgearCode: "h0",
      outfitCode: "o0",
      accessoryCode: "a0",
      auraCode: "u0",
    };
    const presetItem = {
      code: "skin_santa",
      shortCode: "s7",
      name: "Ông Già Noel",
      description: null,
      category: "SKIN",
      rarity: "LEGENDARY",
      priceCoins: 2000,
      isDefault: false,
      isFeatured: true,
      owned: true,
      bundleConfig: null,
      sortOrder: 4,
    };
    const equippedPreset = model.applyItemToAppearance(custom, presetItem);
    assert.equal(equippedPreset.mode, "PRESET");
    assert.equal(equippedPreset.activePresetCode, "skin_santa");
    assert.equal(model.isItemActiveInAppearance(equippedPreset, presetItem), true);

    const hatItem = {
      code: "hat_hair",
      shortCode: "h0",
      name: "Tóc tự nhiên",
      description: null,
      category: "HEADGEAR",
      rarity: "COMMON",
      priceCoins: 0,
      isDefault: true,
      isFeatured: false,
      owned: true,
      bundleConfig: null,
      sortOrder: 20,
    };
    // Custom item MUST NOT appear active while a Preset character is equipped
    assert.equal(model.isItemActiveInAppearance(equippedPreset, hatItem), false);
    assert.equal(model.isItemActiveInAppearance(custom, hatItem), true);
  });

  it("parses a valid CharacterHub response with mode, baseGender, and baseStyle", () => {
    const hub = model.parseCharacterHub({
      focusCoins: 450,
      mysteryBoxPrice: 400,
      maxPresets: 5,
      loadout: {
        mode: "PRESET",
        activePresetCode: "skin_doraemon",
        baseGender: "MALE",
        baseStyle: "QUATERNIUS",
        bodyToneCode: "p0",
        headgearCode: "h0",
        outfitCode: "o0",
        accessoryCode: "a0",
        auraCode: "u0",
        stageSceneKey: "/room-assets/midnight.png",
        avatarKey: "char:v2:p:s8",
      },
      catalog: [],
      presets: [],
      quests: [],
    });
    assert.equal(hub.loadout.mode, "PRESET");
    assert.equal(hub.loadout.activePresetCode, "skin_doraemon");
    assert.equal(hub.loadout.baseGender, "MALE");
    assert.equal(hub.loadout.baseStyle, "QUATERNIUS");
  });

  it("parses quest categories with MILESTONE fallback", () => {
    const base = {
      code: "Q1",
      title: "Quest",
      description: "Desc",
      periodKey: "ONCE",
      current: 1,
      target: 1,
      rewardCoins: 100,
      completed: true,
      claimed: false,
    };
    assert.equal(model.parseCharacterQuest({ ...base, category: "DAILY" }).category, "DAILY");
    assert.equal(model.parseCharacterQuest({ ...base, category: "WEEKLY" }).category, "WEEKLY");
    assert.equal(model.parseCharacterQuest({ ...base, category: "MILESTONE" }).category, "MILESTONE");
    assert.equal(model.parseCharacterQuest(base).category, "MILESTONE");
  });

  it("encodes, decodes, and applies AVATAR_FRAME items cleanly", () => {
    const frameItem = {
      code: "frame_sakura",
      shortCode: "f3",
      name: "Cánh hoa anh đào",
      description: "Viền hồng phấn",
      category: "AVATAR_FRAME",
      rarity: "RARE",
      priceCoins: 550,
      isDefault: false,
      isFeatured: false,
      owned: true,
      bundleConfig: null,
      sortOrder: 40,
    };
    const framed = model.applyItemToAppearance(model.DEFAULT_CHARACTER_APPEARANCE, frameItem);
    assert.equal(framed.frameCode, "f3");
    assert.equal(model.isItemActiveInAppearance(framed, frameItem), true);

    const key = model.encodeCharacterAvatarKey(framed);
    assert.equal(key, "char:v2:c:f:p0:h0:o0:a0:u0:f3");
    assert.ok(key.length <= 50);
    assert.equal(model.isCharacterAvatarKey(key), true);
    assert.equal(model.decodeCharacterAvatarKey(key)?.frameCode, "f3");
  });
});
