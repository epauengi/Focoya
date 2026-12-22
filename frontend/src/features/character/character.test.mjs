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

it("ships self-contained KayKit rigs with wardrobe anchors and all three poses", () => {
  for (const name of ["Knight", "Rogue", "Rogue_Hooded", "Mage", "Barbarian"]) {
    const data = fs.readFileSync(new URL(`../../../public/characters/${name}.glb`, import.meta.url));
    assert.equal(data.toString("ascii", 0, 4), "glTF");
    assert.equal(data.readUInt32LE(8), data.length);
    const gltf = JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)));
    assert.deepEqual(gltf.animations.map((clip) => clip.name).sort(), ["Cheer", "Idle", "Sit_Floor_Idle"]);
    for (const joint of ["head", "chest", "hand.l", "hand.r"]) {
      assert.ok(gltf.nodes.some((node) => node.name === joint), `${name}: ${joint}`);
    }
    assert.ok(gltf.images.every((image) => gltf.bufferViews[image.bufferView]));
  }
});

describe("characterModel", () => {
  it("preserves Santa's hat, coat and beard in avatar keys and SVG fallback", () => {
    const santa = model.parseBundleConfig("p1:h8:o9:a7:u3");
    assert.deepEqual(model.decodeCharacterAvatarKey(model.encodeCharacterAvatarKey(santa)), santa);
    const svg = model.renderCharacterSvgFallback(santa, "full");
    assert.ok(svg.includes(model.OUTFIT_PALETTES.o9.main));
    assert.notEqual(svg, model.renderCharacterSvgFallback({ ...santa, accessoryCode: "a0" }, "full"));
  });

  it("encodes and decodes compact avatarKey strictly under 50 chars", () => {
    const appearance = {
      bodyToneCode: "p4",
      headgearCode: "h6",
      outfitCode: "o7",
      accessoryCode: "a5",
      auraCode: "u4",
    };
    const key = model.encodeCharacterAvatarKey(appearance);
    assert.equal(key, "char:v1:p4:h6:o7:a5:u4");
    assert.ok(key.length <= 50);
    assert.equal(model.isCharacterAvatarKey(key), true);
    assert.deepEqual(model.decodeCharacterAvatarKey(key), appearance);
  });

  it("ignores legacy avatar-1..8 and invalid keys", () => {
    for (const invalid of [null, undefined, "", "avatar-1", "avatar-8", "char:v2:p0:h1:o0:a0:u0", "char:v1:bad"]) {
      assert.equal(model.isCharacterAvatarKey(invalid), false);
      assert.equal(model.decodeCharacterAvatarKey(invalid), null);
    }
  });

  it("parses bundleConfig and applies skin bundles cleanly", () => {
    const parsed = model.parseBundleConfig("p1:h0:o2:a1:u0");
    assert.deepEqual(parsed, {
      bodyToneCode: "p1",
      headgearCode: "h0",
      outfitCode: "o2",
      accessoryCode: "a1",
      auraCode: "u0",
    });
    assert.equal(model.parseBundleConfig("invalid"), null);

    const skinItem = {
      code: "skin_librarian",
      shortCode: "s1",
      name: "Thủ thư nửa đêm",
      description: null,
      category: "SKIN",
      rarity: "COMMON",
      priceCoins: 1200,
      isDefault: false,
      isFeatured: true,
      owned: false,
      bundleConfig: "p1:h0:o2:a1:u0",
      sortOrder: 1,
    };
    const next = model.applyItemToAppearance(model.DEFAULT_CHARACTER_APPEARANCE, skinItem);
    assert.deepEqual(next, parsed);
    assert.equal(model.isItemActiveInAppearance(next, skinItem), true);
    assert.equal(model.isItemActiveInAppearance(model.DEFAULT_CHARACTER_APPEARANCE, skinItem), false);
  });

  it("parses a valid CharacterHub response and rejects malformed payloads", () => {
    const hub = model.parseCharacterHub({
      focusCoins: 450,
      mysteryBoxPrice: 400,
      maxPresets: 5,
      loadout: {
        bodyToneCode: "p0",
        headgearCode: "h1",
        outfitCode: "o0",
        accessoryCode: "a0",
        auraCode: "u0",
        stageSceneKey: "/room-assets/midnight.png",
        avatarKey: "char:v1:p0:h1:o0:a0:u0",
      },
      catalog: [
        {
          code: "tone_porcelain",
          shortCode: "p0",
          name: "Sứ trắng",
          description: "Default",
          category: "BODY_TONE",
          rarity: "COMMON",
          priceCoins: 0,
          isDefault: true,
          isFeatured: false,
          owned: true,
          bundleConfig: null,
          sortOrder: 1,
        },
      ],
      presets: [],
      quests: [
        {
          code: "WELCOME_WARDROBE",
          title: "Welcome",
          description: "Desc",
          periodKey: "ONCE",
          current: 1,
          target: 1,
          rewardCoins: 300,
          completed: true,
          claimed: false,
        },
      ],
    });
    assert.equal(hub.focusCoins, 450);
    assert.equal(hub.catalog.length, 1);
    assert.equal(hub.quests[0].code, "WELCOME_WARDROBE");

    assert.throws(() => model.parseCharacterHub(null));
    assert.throws(() => model.parseCharacterHub({ focusCoins: "bad" }));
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
    assert.equal(key, "char:v1:p0:h1:o0:a0:u0:f3");
    assert.ok(key.length <= 50);
    assert.equal(model.isCharacterAvatarKey(key), true);
    assert.equal(model.decodeCharacterAvatarKey(key)?.frameCode, "f3");
  });
});
