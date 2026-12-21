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
  it("ships valid GLB files for all 12 preset characters", () => {
    assert.equal(model.PRESET_CHARACTER_LIST.length, 12);
    for (const spec of model.PRESET_CHARACTER_LIST) {
      const filePath = new URL(`../../../public${spec.modelUrl}`, import.meta.url);
      assert.ok(fs.existsSync(filePath), `Missing preset model: ${spec.modelUrl}`);
      const data = fs.readFileSync(filePath);
      assert.equal(data.toString("ascii", 0, 4), "glTF", `Not a valid GLB: ${spec.modelUrl}`);
      assert.equal(data.readUInt32LE(8), data.length, `Truncated GLB: ${spec.modelUrl}`);
    }
  });

  it("ships valid GLB files for custom Male/Female base armature and modular parts", () => {
    const required = [
      "/characters/custom/Armature.glb",
      "/characters/custom/Poses.glb",
      "/characters/custom/NakedFullBody.glb",
      "/characters/custom/Head_Male.glb",
      "/characters/custom/Head_Female.glb",
      "/characters/custom/Eyes_Male.glb",
      "/characters/custom/Eyes_Female.glb",
      "/characters/custom/Eyebrow_Male.glb",
      "/characters/custom/Eyebrow_Female.glb",
      "/characters/custom/Nose_Male.glb",
      "/characters/custom/Nose_Female.glb",
      "/characters/custom/Top_01.glb",
      "/characters/custom/Bottom_01.glb",
      "/characters/custom/Shoes_02.glb",
      "/characters/accessories/headphones.glb",
      "/characters/accessories/backpack.glb",
      "/characters/accessories/coffee_cup.glb",
      "/characters/accessories/book.glb",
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

  it("encodes and decodes v2 Custom Avatar keys for Male and Female", () => {
    const male = {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "MALE",
      bodyToneCode: "p2",
      headgearCode: "h10",
      outfitCode: "o7",
      accessoryCode: "a8",
      auraCode: "u4",
    };
    const maleKey = model.encodeCharacterAvatarKey(male);
    assert.equal(maleKey, "char:v2:c:m:p2:h10:o7:a8:u4");
    assert.ok(maleKey.length <= 50);
    assert.deepEqual(model.decodeCharacterAvatarKey(maleKey), male);

    const female = { ...male, baseGender: "FEMALE" };
    const femaleKey = model.encodeCharacterAvatarKey(female);
    assert.equal(femaleKey, "char:v2:c:f:p2:h10:o7:a8:u4");
    assert.deepEqual(model.decodeCharacterAvatarKey(femaleKey), female);
  });

  it("decodes legacy char:v1 keys as Custom Avatar for backward compatibility", () => {
    const decoded = model.decodeCharacterAvatarKey("char:v1:p1:h4:o2:a1:u3");
    assert.deepEqual(decoded, {
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: "FEMALE",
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

  it("parses a valid CharacterHub response with mode and baseGender", () => {
    const hub = model.parseCharacterHub({
      focusCoins: 450,
      mysteryBoxPrice: 400,
      maxPresets: 5,
      loadout: {
        mode: "PRESET",
        activePresetCode: "skin_doraemon",
        baseGender: "MALE",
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
  });
});
