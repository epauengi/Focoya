import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BookmarkPlus,
  Check,
  Coins,
  Gift,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { getSession, getSessionGeneration, subscribeSession } from "@/auth/session";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useRoomPreferences } from "../rooms/RoomsLayout";
import { CharacterAvatarImage } from "./CharacterAvatarImage";
import { CharacterStage3D } from "./CharacterStage3D";
import {
  applyItemToAppearance,
  BASE_STYLE_LABELS,
  CATEGORY_LABELS,
  DEFAULT_PRESET_CODE,
  encodeCharacterAvatarKey,
  getPresetSpec,
  isItemActiveInAppearance,
  makePresetAppearance,
  normalizeFrameCode,
  presetToAppearance,
  RARITY_LABELS,
  sameAppearance,
  STAGE_SCENES,
  type CharacterAppearance,
  type CharacterBaseStyle,
  type CharacterGender,
  type CharacterHubData,
  type CharacterItem,
  type CharacterItemCategory,
  type CharacterMode,
  type CharacterPose,
  type CharacterQuestCategory,
  type MysteryBoxResult,
} from "./characterModel";
import {
  applyPresetMutation,
  characterHubQuery,
  claimQuestMutation,
  createPresetMutation,
  deletePresetMutation,
  openMysteryBoxMutation,
  unlockItemMutation,
  updateLoadoutMutation,
} from "./characterQueries";
import "./character.css";

type CustomTab = Exclude<CharacterItemCategory, "SKIN">;
type DialogType = "quests" | "box" | "presets" | null;

const CUSTOM_TAB_ORDER: CustomTab[] = [
  "HEADGEAR",
  "OUTFIT",
  "ACCESSORY",
  "BODY_TONE",
  "AURA",
  "AVATAR_FRAME",
];

function resolveInitialCustomTab(rawTab: string | null): CustomTab | null {
  if (rawTab && (CUSTOM_TAB_ORDER as string[]).includes(rawTab)) {
    return rawTab as CustomTab;
  }
  return null;
}

const QUEST_TABS: Array<{ id: CharacterQuestCategory; label: string }> = [
  { id: "DAILY", label: "Hằng ngày" },
  { id: "WEEKLY", label: "Hằng tuần" },
  { id: "MILESTONE", label: "Cột mốc" },
];

const formatCoins = new Intl.NumberFormat("vi-VN").format;

export function CharacterWardrobePage() {
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const { notify } = useRoomPreferences();
  const userId = user?.id;
  const generation = getSessionGeneration();

  const hubQuery = useQuery(characterHubQuery(userId));
  const hub = hubQuery.data;

  if (!userId || hubQuery.isPending) {
    return (
      <div className="char-shell" style={{ backgroundImage: "url('/room-assets/midnight.png')" }}>
        <div className="char-shell__scrim" aria-hidden="true" />
        <main id="room-main" className="char-container char-loading" role="status">
          <p>Đang chuẩn bị tủ đồ nhân vật…</p>
        </main>
      </div>
    );
  }

  if (hubQuery.isError || !hub) {
    return (
      <div className="char-shell" style={{ backgroundImage: "url('/room-assets/midnight.png')" }}>
        <div className="char-shell__scrim" aria-hidden="true" />
        <main id="room-main" className="char-container char-loading" role="alert">
          <h1>Không thể tải tủ đồ nhân vật</h1>
          <p>{hubQuery.error instanceof Error ? hubQuery.error.message : "Vui lòng thử lại sau."}</p>
          <button
            type="button"
            className="char-primary-btn"
            onClick={() => { void hubQuery.refetch(); }}
          >
            Thử lại
          </button>
        </main>
      </div>
    );
  }

  return (
    <CharacterWardrobeStudio
      key={`${userId}:${generation}`}
      hub={hub}
      userId={userId}
      generation={generation}
      notify={notify}
    />
  );
}

function CharacterWardrobeStudio({
  hub,
  userId,
  generation,
  notify,
}: {
  hub: CharacterHubData;
  userId: string;
  generation: number;
  notify: (msg: string) => void;
}) {
  const [searchParams] = useSearchParams();
  const initialRequestedTab = resolveInitialCustomTab(searchParams.get("tab"));
  const initialMode: CharacterMode = initialRequestedTab ? "CUSTOM" : hub.loadout.mode;
  const [studioMode, setStudioMode] = useState<CharacterMode>(initialMode);
  const [customTab, setCustomTab] = useState<CustomTab>(initialRequestedTab ?? "HEADGEAR");
  const [pose, setPose] = useState<CharacterPose>("IDLE");
  const [sceneKey, setSceneKey] = useState<string>(hub.loadout.stageSceneKey);

  // Separate draft states so editing Custom Avatar never touches Preset selection and vice versa.
  const [selectedPresetCode, setSelectedPresetCode] = useState<string>(
    hub.loadout.activePresetCode || DEFAULT_PRESET_CODE,
  );
  const [customDraft, setCustomDraft] = useState<CharacterAppearance>({
    mode: "CUSTOM",
    activePresetCode: null,
    baseGender: hub.loadout.baseGender,
    baseStyle: hub.loadout.baseStyle,
    bodyToneCode: hub.loadout.bodyToneCode,
    headgearCode: hub.loadout.headgearCode,
    outfitCode: hub.loadout.outfitCode,
    accessoryCode: hub.loadout.accessoryCode,
    auraCode: hub.loadout.auraCode,
    frameCode: normalizeFrameCode(hub.loadout.frameCode),
  });

  const [openDialog, setOpenDialog] = useState<DialogType>(null);
  const [questTab, setQuestTab] = useState<CharacterQuestCategory>("DAILY");
  const [presetName, setPresetName] = useState("");
  const [boxResult, setBoxResult] = useState<MysteryBoxResult | null>(null);
  const [actionError, setActionError] = useState("");

  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (openDialog && !el.open) {
      el.showModal();
    } else if (!openDialog && el.open) {
      el.close();
    }
  }, [openDialog]);

  const loadoutMutation = useMutation(updateLoadoutMutation(userId, generation));
  const unlockMut = useMutation(unlockItemMutation(userId, generation));
  const boxMut = useMutation(openMysteryBoxMutation(userId, generation));
  const createPresetMut = useMutation(createPresetMutation(userId, generation));
  const applyPresetMut = useMutation(applyPresetMutation(userId, generation));
  const deletePresetMut = useMutation(deletePresetMutation(userId, generation));
  const claimQuestMut = useMutation(claimQuestMutation(userId, generation));

  useEffect(() => {
    const requested = resolveInitialCustomTab(searchParams.get("tab"));
    if (requested) {
      setStudioMode("CUSTOM");
      setCustomTab(requested);
    }
  }, [searchParams]);

  const presetItems = useMemo(
    () => hub.catalog.filter((item) => item.category === "SKIN"),
    [hub.catalog],
  );
  const ownedPresetCount = useMemo(
    () => presetItems.filter((item) => item.owned).length,
    [presetItems],
  );

  const customCatalogItems = useMemo(
    () => hub.catalog.filter((item) => item.category === customTab),
    [hub.catalog, customTab],
  );

  const unownedCustomPoolCount = useMemo(
    () => hub.catalog.filter((item) => item.category !== "SKIN" && !item.isDefault && !item.owned).length,
    [hub.catalog],
  );

  const savedCustomAppearance: CharacterAppearance = useMemo(
    () => ({
      mode: "CUSTOM",
      activePresetCode: null,
      baseGender: hub.loadout.baseGender,
      baseStyle: hub.loadout.baseStyle,
      bodyToneCode: hub.loadout.bodyToneCode,
      headgearCode: hub.loadout.headgearCode,
      outfitCode: hub.loadout.outfitCode,
      accessoryCode: hub.loadout.accessoryCode,
      auraCode: hub.loadout.auraCode,
      frameCode: normalizeFrameCode(hub.loadout.frameCode),
    }),
    [hub.loadout],
  );

  const stageAppearance: CharacterAppearance = useMemo(
    () =>
      studioMode === "PRESET"
        ? { ...makePresetAppearance(selectedPresetCode), frameCode: normalizeFrameCode(customDraft.frameCode) }
        : customDraft,
    [studioMode, selectedPresetCode, customDraft],
  );

  const activePresetItem = useMemo(
    () => presetItems.find((i) => i.code === selectedPresetCode) ?? presetItems[0] ?? null,
    [presetItems, selectedPresetCode],
  );

  const lockedCustomItems = useMemo(() => {
    const slotChecks: Array<[CustomTab, string]> = [
      ["BODY_TONE", customDraft.bodyToneCode],
      ["HEADGEAR", customDraft.headgearCode],
      ["OUTFIT", customDraft.outfitCode],
      ["ACCESSORY", customDraft.accessoryCode],
      ["AURA", customDraft.auraCode],
      ["AVATAR_FRAME", normalizeFrameCode(customDraft.frameCode)],
    ];
    const missing: CharacterItem[] = [];
    for (const [category, shortCode] of slotChecks) {
      const match = hub.catalog.find(
        (item) => item.category === category && item.shortCode === shortCode && !item.owned,
      );
      if (match) missing.push(match);
    }
    return missing;
  }, [hub.catalog, customDraft]);

  const activePresetSpec = getPresetSpec(selectedPresetCode);
  const activeScene = STAGE_SCENES.find((s) => s.key === sceneKey) ?? STAGE_SCENES[0];
  const stageAccent = studioMode === "PRESET" ? activePresetSpec.accentColor : activeScene.accent;
  const claimableCount = hub.quests.filter((q) => q.completed && !q.claimed).length;

  const isPresetEquipped =
    hub.loadout.mode === "PRESET" && hub.loadout.activePresetCode === selectedPresetCode;
  const isCustomEquipped =
    hub.loadout.mode === "CUSTOM" &&
    sameAppearance(customDraft, savedCustomAppearance) &&
    sceneKey === hub.loadout.stageSceneKey;

  const primaryLockedItem = studioMode === "PRESET"
    ? (activePresetItem && !activePresetItem.owned ? activePresetItem : null)
    : (lockedCustomItems[0] ?? null);

  function scrollStageIfNeeded() {
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().bottom < window.innerHeight / 2) {
      stage.scrollIntoView({ block: "center" });
    }
  }

  function handleSelectMode(nextMode: CharacterMode) {
    setActionError("");
    setStudioMode(nextMode);
  }

  function handleSelectPresetCard(item: CharacterItem) {
    setActionError("");
    setSelectedPresetCode(item.code);
    scrollStageIfNeeded();
  }

  function handleSelectCustomGender(gender: CharacterGender) {
    setActionError("");
    setCustomDraft((prev) => ({ ...prev, baseGender: gender }));
  }

  function handleSelectCustomStyle(style: CharacterBaseStyle) {
    setActionError("");
    setCustomDraft((prev) => ({ ...prev, baseStyle: style }));
  }

  function handleSelectCustomItem(item: CharacterItem) {
    setActionError("");
    setCustomDraft((prev) => applyItemToAppearance(prev, item));
    scrollStageIfNeeded();
  }

  function handleResetDraft() {
    setActionError("");
    if (studioMode === "PRESET") {
      setSelectedPresetCode(hub.loadout.activePresetCode || DEFAULT_PRESET_CODE);
    } else {
      setCustomDraft(savedCustomAppearance);
    }
    setSceneKey(hub.loadout.stageSceneKey);
  }

  async function handleEquipPreset() {
    if (!activePresetItem) return;
    setActionError("");
    try {
      await loadoutMutation.mutateAsync({
        mode: "PRESET",
        activePresetCode: activePresetItem.code,
        stageSceneKey: sceneKey,
      });
      notify(`Đã sử dụng nhân vật "${activePresetItem.name}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa thể chọn nhân vật này.");
    }
  }

  async function handleUnlockAndEquipPreset() {
    if (!activePresetItem) return;
    setActionError("");
    try {
      const result = await unlockMut.mutateAsync(activePresetItem.code);
      await loadoutMutation.mutateAsync({
        mode: "PRESET",
        activePresetCode: activePresetItem.code,
        stageSceneKey: sceneKey,
      });
      notify(`Đã mở khóa và sử dụng "${result.item.name}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể mở khóa nhân vật.");
    }
  }

  async function handleSaveCustomLoadout() {
    setActionError("");
    try {
      await loadoutMutation.mutateAsync({
        mode: "CUSTOM",
        baseGender: customDraft.baseGender,
        baseStyle: customDraft.baseStyle,
        bodyToneCode: customDraft.bodyToneCode,
        headgearCode: customDraft.headgearCode,
        outfitCode: customDraft.outfitCode,
        accessoryCode: customDraft.accessoryCode,
        auraCode: customDraft.auraCode,
        stageSceneKey: sceneKey,
      });
      notify("Đã lưu Avatar tùy chỉnh. Phòng học và hồ sơ đã được đồng bộ.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa lưu được Avatar tùy chỉnh.");
    }
  }

  async function handleUnlockCustomItem() {
    if (!primaryLockedItem) return;
    setActionError("");
    try {
      const result = await unlockMut.mutateAsync(primaryLockedItem.code);
      notify(`Đã mở khóa "${result.item.name}".`);
      const stillLocked = lockedCustomItems.some((item) => item.code !== primaryLockedItem.code);
      if (!stillLocked) {
        await loadoutMutation.mutateAsync({
          mode: "CUSTOM",
          baseGender: customDraft.baseGender,
          baseStyle: customDraft.baseStyle,
          bodyToneCode: customDraft.bodyToneCode,
          headgearCode: customDraft.headgearCode,
          outfitCode: customDraft.outfitCode,
          accessoryCode: customDraft.accessoryCode,
          auraCode: customDraft.auraCode,
          stageSceneKey: sceneKey,
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không thể mở khóa vật phẩm.");
    }
  }

  async function handleOpenBox() {
    setActionError("");
    try {
      const result = await boxMut.mutateAsync();
      setBoxResult(result);
      notify(`Bạn nhận được "${result.item.name}"!`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa thể mở Hộp bí ẩn.");
    }
  }

  async function handleEquipBoxResult() {
    if (!boxResult) return;
    const next = applyItemToAppearance(customDraft, boxResult.item);
    setStudioMode("CUSTOM");
    setCustomDraft(next);
    setOpenDialog(null);
    try {
      await loadoutMutation.mutateAsync({
        mode: "CUSTOM",
        baseGender: next.baseGender,
        baseStyle: next.baseStyle,
        bodyToneCode: next.bodyToneCode,
        headgearCode: next.headgearCode,
        outfitCode: next.outfitCode,
        accessoryCode: next.accessoryCode,
        auraCode: next.auraCode,
        stageSceneKey: sceneKey,
      });
      notify(`Đã trang bị "${boxResult.item.name}" cho Avatar tùy chỉnh.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa thể mặc vật phẩm.");
    }
  }

  async function handleCreatePreset(event: FormEvent) {
    event.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) {
      setActionError("Hãy nhập tên cho bộ ngoại hình.");
      return;
    }
    setActionError("");
    try {
      await createPresetMut.mutateAsync({
        name: trimmed,
        baseGender: customDraft.baseGender,
        baseStyle: customDraft.baseStyle,
        bodyToneCode: customDraft.bodyToneCode,
        headgearCode: customDraft.headgearCode,
        outfitCode: customDraft.outfitCode,
        accessoryCode: customDraft.accessoryCode,
        auraCode: customDraft.auraCode,
      });
      setPresetName("");
      notify(`Đã lưu bộ tùy chỉnh "${trimmed}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không lưu được bộ ngoại hình.");
    }
  }

  async function handleApplySavedCustomPreset(presetId: string, name: string) {
    setActionError("");
    try {
      const loadout = await applyPresetMut.mutateAsync(presetId);
      setStudioMode("CUSTOM");
      setCustomDraft({
        mode: "CUSTOM",
        activePresetCode: null,
        baseGender: loadout.baseGender,
        baseStyle: loadout.baseStyle,
        bodyToneCode: loadout.bodyToneCode,
        headgearCode: loadout.headgearCode,
        outfitCode: loadout.outfitCode,
        accessoryCode: loadout.accessoryCode,
        auraCode: loadout.auraCode,
        frameCode: normalizeFrameCode(loadout.frameCode),
      });
      setOpenDialog(null);
      notify(`Đã áp dụng "${name}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không áp dụng được bộ ngoại hình.");
    }
  }

  async function handleDeleteSavedCustomPreset(presetId: string, name: string) {
    setActionError("");
    try {
      await deletePresetMut.mutateAsync(presetId);
      notify(`Đã xóa bộ "${name}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không xóa được bộ ngoại hình.");
    }
  }

  async function handleClaimQuest(questCode: string, title: string) {
    setActionError("");
    try {
      const res = await claimQuestMut.mutateAsync(questCode);
      notify(`Nhận +${res.coinsAwarded} Xu từ "${title}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa thể nhận thưởng nhiệm vụ.");
    }
  }

  const busy =
    loadoutMutation.isPending ||
    unlockMut.isPending ||
    boxMut.isPending ||
    applyPresetMut.isPending;

  return (
    <div
      className="char-shell"
      style={{ "--character-scene": `url('${activeScene.key}')` } as CSSProperties}
    >
      <div className="char-shell__scrim" aria-hidden="true" />
      <main id="room-main" className="char-container" tabIndex={-1}>
        <header className="char-topbar">
          <div className="char-topbar__left">
            <h1>Tủ đồ nhân vật</h1>
            <p>Chọn một nhân vật 3D có sẵn hoặc tự thiết kế Avatar Nam / Nữ của riêng bạn.</p>
          </div>
          <div className="char-topbar__right">
            <label className="char-scene-strip">
              Bối cảnh
              <select value={sceneKey} onChange={(event) => setSceneKey(event.target.value)}>
                {STAGE_SCENES.map((scene) => (
                  <option key={scene.key} value={scene.key}>{scene.name}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="char-quest-pill"
              onClick={() => { setActionError(""); setOpenDialog("quests"); }}
            >
              <span>Nhiệm vụ</span>
              {claimableCount > 0 && <strong className="char-quest-pill__count">+{claimableCount}</strong>}
            </button>
            <div className="char-coin-pill" aria-label={`Bạn đang có ${formatCoins(hub.focusCoins)} Xu Tập Trung`}>
              <Coins size={16} aria-hidden="true" />
              <span>{formatCoins(hub.focusCoins)} xu</span>
            </div>
          </div>
        </header>

        <div className="char-split">
          {/* LEFT WORKSPACE */}
          <section className="char-left" aria-label="Chọn nhân vật hoặc tùy chỉnh Avatar">
            {/* Primary 2-mode studio switcher */}
            <nav className="char-mode-switcher" aria-label="Chế độ nhân vật">
              <button
                type="button"
                className="char-mode-btn"
                aria-pressed={studioMode === "PRESET"}
                onClick={() => handleSelectMode("PRESET")}
              >
                <UserRound size={18} aria-hidden="true" />
                <span className="char-mode-btn__text">
                  <strong>Nhân vật có sẵn</strong>
                  <span>{ownedPresetCount}/{presetItems.length} đã sở hữu · Thiết kế cố định</span>
                </span>
              </button>
              <button
                type="button"
                className="char-mode-btn"
                aria-pressed={studioMode === "CUSTOM"}
                onClick={() => handleSelectMode("CUSTOM")}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span className="char-mode-btn__text">
                  <strong>Tùy chỉnh Avatar</strong>
                  <span>2 mẫu Nam · 2 mẫu Nữ · Phối đồ riêng</span>
                </span>
              </button>
            </nav>

            {studioMode === "PRESET" ? (
              <div className="char-panel-section" aria-label="Bộ sưu tập nhân vật có sẵn">
                <div className="char-section-head">
                  <div>
                    <h2>Bộ sưu tập nhân vật</h2>
                    <p>Mỗi nhân vật là một thiết kế 3D hoàn chỉnh cố định. Không thể thay đổi tóc, trang phục hay phụ kiện.</p>
                  </div>
                </div>

                <div className="char-preset-grid" role="group" aria-label="Danh sách nhân vật có sẵn">
                  {presetItems.map((item) => {
                    const isSelected = selectedPresetCode === item.code;
                    const isEquipped =
                      hub.loadout.mode === "PRESET" && hub.loadout.activePresetCode === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        aria-pressed={isSelected}
                        className="char-item-card char-item-card--preset"
                        data-selected={isSelected}
                        onClick={() => handleSelectPresetCard(item)}
                      >
                        {item.rarity !== "COMMON" && (
                          <span className={`char-rarity char-rarity--${item.rarity}`}>
                            {RARITY_LABELS[item.rarity]}
                          </span>
                        )}
                        <span className="char-item-card__preview">
                          <CharacterAvatarImage
                            appearance={makePresetAppearance(item.code)}
                            variant="full"
                            pose="IDLE"
                            size={300}
                            alt=""
                          />
                        </span>
                        <span className="char-item-card__name">{item.name}</span>
                        {isEquipped ? (
                          <span className="char-item-card__status char-item-card__status--equipped">
                            <Check size={13} aria-hidden="true" />
                            Đang dùng
                          </span>
                        ) : item.owned ? (
                          <span className="char-item-card__status char-item-card__status--owned">
                            {item.priceCoins === 0 ? "Miễn phí" : "Đã sở hữu"}
                          </span>
                        ) : (
                          <span className="char-item-card__status char-item-card__status--locked">
                            <Lock size={12} aria-hidden="true" />
                            {formatCoins(item.priceCoins)} xu
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="char-panel-section" aria-label="Xưởng tùy chỉnh Avatar">
                {/* Base Gender Template Switcher + Custom Tools */}
                <div className="char-custom-toolbar">
                  <div className="char-base-controls">
                    <div className="char-gender-toggle" role="group" aria-label="Chọn giới tính mẫu">
                      <button
                        type="button"
                        className="char-gender-btn"
                        aria-pressed={customDraft.baseGender === "FEMALE"}
                        onClick={() => handleSelectCustomGender("FEMALE")}
                      >
                        Mẫu Nữ
                      </button>
                      <button
                        type="button"
                        className="char-gender-btn"
                        aria-pressed={customDraft.baseGender === "MALE"}
                        onClick={() => handleSelectCustomGender("MALE")}
                      >
                        Mẫu Nam
                      </button>
                    </div>
                    <div className="char-style-toggle" role="group" aria-label="Chọn phong cách mẫu">
                      <button
                        type="button"
                        className="char-style-btn"
                        aria-pressed={customDraft.baseStyle === "POLYFORK"}
                        onClick={() => handleSelectCustomStyle("POLYFORK")}
                      >
                        {BASE_STYLE_LABELS.POLYFORK}
                      </button>
                      <button
                        type="button"
                        className="char-style-btn"
                        aria-pressed={customDraft.baseStyle === "QUATERNIUS"}
                        onClick={() => handleSelectCustomStyle("QUATERNIUS")}
                      >
                        {BASE_STYLE_LABELS.QUATERNIUS}
                      </button>
                    </div>
                  </div>

                  <div className="char-custom-utilities">
                    <button
                      type="button"
                      className="char-util-btn"
                      onClick={() => { setActionError(""); setBoxResult(null); setOpenDialog("box"); }}
                    >
                      <Gift size={15} aria-hidden="true" />
                      Hộp bí ẩn · {formatCoins(hub.mysteryBoxPrice)} xu
                    </button>
                    <button
                      type="button"
                      className="char-util-btn"
                      onClick={() => { setActionError(""); setOpenDialog("presets"); }}
                    >
                      <BookmarkPlus size={15} aria-hidden="true" />
                      Đã lưu ({hub.presets.length}/{hub.maxPresets})
                    </button>
                  </div>
                </div>

                {/* Custom Category Tabs (NO SKIN tab here!) */}
                <div className="char-catalog-head">
                  <h2>{CATEGORY_LABELS[customTab]}</h2>
                  <div className="char-tabs" role="group" aria-label="Danh mục tùy chỉnh">
                    {CUSTOM_TAB_ORDER.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className="char-tab"
                        aria-pressed={customTab === tab}
                        onClick={() => setCustomTab(tab)}
                      >
                        {CATEGORY_LABELS[tab]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="char-grid" role="group" aria-label="Vật phẩm tùy chỉnh">
                  {customCatalogItems.length === 0 && (
                    <p className="char-status-note">Chưa có vật phẩm trong mục này.</p>
                  )}
                  {customCatalogItems.map((item) => {
                    const isActive = isItemActiveInAppearance(customDraft, item);
                    const isEquipped =
                      hub.loadout.mode === "CUSTOM" && isItemActiveInAppearance(savedCustomAppearance, item);
                    const previewItem = applyItemToAppearance(customDraft, item);
                    const variant =
                      item.category === "HEADGEAR" || item.category === "BODY_TONE"
                        ? "head"
                        : item.category === "AURA"
                          ? "full"
                          : "bust";
                    return (
                      <button
                        key={item.code}
                        type="button"
                        aria-pressed={isActive}
                        className="char-item-card"
                        data-selected={isActive}
                        onClick={() => handleSelectCustomItem(item)}
                      >
                        {item.rarity !== "COMMON" && (
                          <span className={`char-rarity char-rarity--${item.rarity}`}>
                            {RARITY_LABELS[item.rarity]}
                          </span>
                        )}
                        <span className="char-item-card__preview">
                          {item.category === "AVATAR_FRAME" ? (
                            <ProfileAvatar
                              avatarKey={encodeCharacterAvatarKey(previewItem)}
                              className="char-frame-card-preview"
                            />
                          ) : (
                            <CharacterAvatarImage
                              appearance={previewItem}
                              variant={variant}
                              pose="IDLE"
                              size={240}
                              alt=""
                            />
                          )}
                        </span>
                        <span className="char-item-card__name">{item.name}</span>
                        {isEquipped ? (
                          <span className="char-item-card__status char-item-card__status--equipped">
                            <Check size={13} aria-hidden="true" />
                            Đang mặc
                          </span>
                        ) : item.owned ? (
                          <span className="char-item-card__status char-item-card__status--owned">
                            Đã sở hữu
                          </span>
                        ) : (
                          <span className="char-item-card__status char-item-card__status--locked">
                            <Lock size={12} aria-hidden="true" />
                            {formatCoins(item.priceCoins)} xu
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT STICKY 3D STAGE */}
          <aside ref={stageRef} className="char-stage-panel" aria-label="Sân khấu xem trước 3D">
            <div className="char-stage-panel__head">
              <div>
                <h2>
                  {studioMode === "PRESET"
                    ? activePresetItem?.name ?? activePresetSpec.name
                    : `Avatar ${customDraft.baseGender === "MALE" ? "Nam" : "Nữ"}`}
                </h2>
                <span>
                  {studioMode === "PRESET"
                    ? "Nhân vật có sẵn, thiết kế cố định"
                    : `${BASE_STYLE_LABELS[customDraft.baseStyle]}, kéo để xoay`}
                </span>
              </div>
            </div>

            <CharacterStage3D
              appearance={stageAppearance}
              pose={pose}
              accentColor={stageAccent}
              className="char-stage-canvas"
            />

            <div className="char-stage-avatar-strip">
              <ProfileAvatar
                avatarKey={encodeCharacterAvatarKey(stageAppearance)}
                className="char-stage-avatar-preview"
              />
              <div className="char-stage-avatar-meta">
                <strong>
                  {hub.catalog.find(
                    (i) => i.category === "AVATAR_FRAME" && i.shortCode === normalizeFrameCode(stageAppearance.frameCode),
                  )?.name ?? "Không khung"}
                </strong>
                <span>Xem trước avatar & khung hiển thị toàn hệ thống</span>
              </div>
            </div>

            <div className="char-pose-bar" role="group" aria-label="Xem thử tư thế trong phòng học">
              {(
                [
                  ["IDLE", "Sẵn sàng"],
                  ["STUDYING", "Đang học"],
                  ["BREAK", "Đang nghỉ"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  data-pose={value}
                  className="char-pose-btn"
                  aria-pressed={pose === value}
                  onClick={() => setPose(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="char-stage-actions">
              {studioMode === "PRESET" ? (
                <>
                  {activePresetItem?.description && (
                    <p className="char-status-note">{activePresetItem.description}</p>
                  )}
                  {primaryLockedItem ? (
                    <>
                      <button
                        type="button"
                        className="char-primary-btn char-primary-btn--unlock"
                        disabled={busy || hub.focusCoins < primaryLockedItem.priceCoins}
                        onClick={() => { void handleUnlockAndEquipPreset(); }}
                      >
                        <Lock size={16} aria-hidden="true" />
                        {unlockMut.isPending
                          ? "Đang mở khóa…"
                          : `Mở khóa & Sử dụng · ${formatCoins(primaryLockedItem.priceCoins)} xu`}
                      </button>
                      {hub.focusCoins < primaryLockedItem.priceCoins && (
                        <p className="char-status-note char-status-note--warn">
                          Cần thêm {formatCoins(primaryLockedItem.priceCoins - hub.focusCoins)} xu.{" "}
                          <button
                            type="button"
                            className="char-link-inline"
                            onClick={() => setOpenDialog("quests")}
                          >
                            Làm nhiệm vụ
                          </button>
                        </p>
                      )}
                    </>
                  ) : isPresetEquipped ? (
                    <button type="button" className="char-primary-btn" disabled>
                      <Check size={16} aria-hidden="true" />
                      Đang sử dụng nhân vật này
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="char-primary-btn"
                      disabled={busy}
                      onClick={() => { void handleEquipPreset(); }}
                    >
                      <Check size={16} aria-hidden="true" />
                      {loadoutMutation.isPending ? "Đang lưu…" : "Sử dụng nhân vật này"}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {primaryLockedItem ? (
                    <>
                      <button
                        type="button"
                        className="char-primary-btn char-primary-btn--unlock"
                        disabled={busy || hub.focusCoins < primaryLockedItem.priceCoins}
                        onClick={() => { void handleUnlockCustomItem(); }}
                      >
                        <Lock size={16} aria-hidden="true" />
                        {unlockMut.isPending
                          ? "Đang mở khóa…"
                          : `Mở khóa ${primaryLockedItem.name} · ${formatCoins(primaryLockedItem.priceCoins)} xu`}
                      </button>
                      {lockedCustomItems.length > 1 && (
                        <p className="char-status-note">
                          Còn {lockedCustomItems.length - 1} vật phẩm chưa sở hữu đang mặc thử.
                        </p>
                      )}
                      {hub.focusCoins < primaryLockedItem.priceCoins && (
                        <p className="char-status-note char-status-note--warn">
                          Cần thêm {formatCoins(primaryLockedItem.priceCoins - hub.focusCoins)} xu.{" "}
                          <button
                            type="button"
                            className="char-link-inline"
                            onClick={() => setOpenDialog("quests")}
                          >
                            Làm nhiệm vụ
                          </button>
                        </p>
                      )}
                      <button type="button" className="char-secondary-btn" onClick={handleResetDraft}>
                        <RotateCcw size={14} aria-hidden="true" />
                        Hoàn tác xem thử
                      </button>
                    </>
                  ) : !isCustomEquipped ? (
                    <>
                      <button
                        type="button"
                        className="char-primary-btn"
                        disabled={busy}
                        onClick={() => { void handleSaveCustomLoadout(); }}
                      >
                        <Check size={16} aria-hidden="true" />
                        {loadoutMutation.isPending ? "Đang lưu…" : "Lưu & Sử dụng Avatar"}
                      </button>
                      <div className="char-secondary-row">
                        <button type="button" className="char-secondary-btn" onClick={handleResetDraft}>
                          <RotateCcw size={14} aria-hidden="true" />
                          Hoàn tác
                        </button>
                        <button
                          type="button"
                          className="char-secondary-btn"
                          onClick={() => { setActionError(""); setOpenDialog("presets"); }}
                        >
                          <BookmarkPlus size={14} aria-hidden="true" />
                          Lưu bộ mới
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="char-status-note char-status-note--ok">
                        Avatar tùy chỉnh đang hiển thị trong phòng học và hồ sơ.
                      </p>
                      <button
                        type="button"
                        className="char-secondary-btn"
                        onClick={() => { setActionError(""); setOpenDialog("presets"); }}
                      >
                        <BookmarkPlus size={14} aria-hidden="true" />
                        Lưu thành bộ tùy chỉnh
                      </button>
                    </>
                  )}
                </>
              )}

              {actionError && (
                <p className="char-status-note char-status-note--warn" role="alert">
                  {actionError}
                </p>
              )}
            </div>
          </aside>
        </div>

        {/* Shared native <dialog> modal */}
        <dialog
          ref={dialogRef}
          className="char-dialog"
          aria-labelledby="char-dialog-title"
          onClose={() => setOpenDialog(null)}
          onClick={(e) => {
            if (e.target === dialogRef.current) setOpenDialog(null);
          }}
        >
          <div className="char-dialog__head">
            <h3 id="char-dialog-title">
              {openDialog === "quests"
                ? "Nhiệm vụ học tập"
                : openDialog === "box"
                  ? "Hộp bí ẩn (Avatar tùy chỉnh)"
                  : "Bộ tùy chỉnh đã lưu"}
            </h3>
            <button
              type="button"
              className="char-dialog__close"
              aria-label="Đóng hộp thoại"
              onClick={() => setOpenDialog(null)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="char-dialog__body">
            {openDialog === "quests" && (() => {
              const filteredQuests = hub.quests
                .filter((quest) => quest.category === questTab)
                .sort((a, b) => {
                  const rank = (q: typeof a) => (q.completed && !q.claimed ? 0 : !q.claimed ? 1 : 2);
                  return rank(a) - rank(b);
                });

              return (
                <>
                  <p className="char-quest-banner">
                    Học tập trong phòng nhận <strong>10 xu/phút</strong> · +50 xu phiên ≥25p · +150 xu phiên ≥50p · +20%/40% thưởng chuỗi · +200 xu mục tiêu ngày.
                  </p>
                  <div className="char-quest-tabs" role="tablist" aria-label="Nhóm nhiệm vụ">
                    {QUEST_TABS.map((tab) => {
                      const claimableCount = hub.quests.filter(
                        (q) => q.category === tab.id && q.completed && !q.claimed,
                      ).length;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={questTab === tab.id}
                          className="char-quest-tab"
                          onClick={() => setQuestTab(tab.id)}
                        >
                          <span>{tab.label}</span>
                          {claimableCount > 0 && (
                            <span className="char-quest-tab__badge">{claimableCount}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {filteredQuests.length === 0 ? (
                    <p className="char-status-note">Chưa có nhiệm vụ trong nhóm này.</p>
                  ) : (
                    filteredQuests.map((quest) => {
                      const pct = Math.min(100, Math.round((quest.current / Math.max(quest.target, 1)) * 100));
                      return (
                        <article key={quest.code} className="char-quest-card">
                          <div className="char-quest-card__top">
                            <div>
                              <strong>{quest.title}</strong>
                              <p>{quest.description}</p>
                            </div>
                            <span className="char-quest-reward">+{formatCoins(quest.rewardCoins)} xu</span>
                          </div>
                          <div className="char-quest-bar" aria-hidden="true">
                            <div
                              className={`char-quest-bar__fill${quest.completed ? " char-quest-bar__fill--done" : ""}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="char-quest-card__foot">
                            <span>
                              Tiến độ: {quest.current}/{quest.target}
                            </span>
                            {quest.claimed ? (
                              <span>Đã nhận</span>
                            ) : quest.completed ? (
                              <button
                                type="button"
                                className="char-quest-claim"
                                disabled={claimQuestMut.isPending}
                                onClick={() => { void handleClaimQuest(quest.code, quest.title); }}
                              >
                                Nhận thưởng
                              </button>
                            ) : (
                              <span>Chưa hoàn thành</span>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </>
              );
            })()}

            {openDialog === "box" && (
              <div className="char-box-stage">
                {boxResult ? (
                  <>
                    <div className="char-box-preview">
                      <CharacterAvatarImage
                        appearance={applyItemToAppearance(customDraft, boxResult.item)}
                        variant="bust"
                        pose="BREAK"
                        size={220}
                        alt={boxResult.item.name}
                      />
                    </div>
                    <span className={`char-rarity char-rarity--${boxResult.item.rarity}`} style={{ position: "static" }}>
                      {RARITY_LABELS[boxResult.item.rarity]}
                    </span>
                    <strong>{boxResult.item.name}</strong>
                    <p className="char-status-note">{boxResult.item.description}</p>
                    <button
                      type="button"
                      className="char-primary-btn"
                      style={{ width: "100%" }}
                      onClick={() => { void handleEquipBoxResult(); }}
                    >
                      Trang bị cho Avatar
                    </button>
                  </>
                ) : (
                  <>
                    <Sparkles size={38} color="#a5b4fc" aria-hidden="true" />
                    <strong>Còn {unownedCustomPoolCount} vật phẩm tùy chỉnh chưa sở hữu</strong>
                    <p className="char-status-note">
                      Chỉ áp dụng cho Avatar tùy chỉnh. Tỷ lệ: Chung 60%, Hiếm 30%, Huyền thoại 10%.
                    </p>
                    <button
                      type="button"
                      className="char-primary-btn"
                      style={{ width: "100%" }}
                      disabled={
                        boxMut.isPending ||
                        unownedCustomPoolCount === 0 ||
                        hub.focusCoins < hub.mysteryBoxPrice
                      }
                      onClick={() => { void handleOpenBox(); }}
                    >
                      <Gift size={16} aria-hidden="true" />
                      {boxMut.isPending
                        ? "Đang mở…"
                        : unownedCustomPoolCount === 0
                          ? "Đã sưu tập đủ"
                          : `Mở hộp · ${formatCoins(hub.mysteryBoxPrice)} xu`}
                    </button>
                    {hub.focusCoins < hub.mysteryBoxPrice && unownedCustomPoolCount > 0 && (
                      <p className="char-status-note char-status-note--warn">
                        Cần thêm {formatCoins(hub.mysteryBoxPrice - hub.focusCoins)} xu để mở hộp.
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {openDialog === "presets" && (
              <>
                <form className="char-preset-form" onSubmit={(e) => { void handleCreatePreset(e); }}>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Tên bộ (vd: Học đêm mùa mưa)"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    disabled={createPresetMut.isPending || hub.presets.length >= hub.maxPresets}
                  />
                  <button
                    type="submit"
                    className="char-primary-btn"
                    disabled={
                      createPresetMut.isPending ||
                      hub.presets.length >= hub.maxPresets ||
                      lockedCustomItems.length > 0
                    }
                  >
                    Lưu bộ
                  </button>
                </form>
                {lockedCustomItems.length > 0 && (
                  <p className="char-status-note char-status-note--warn">
                    Hãy mở khóa hết vật phẩm đang thử trước khi lưu thành bộ mới.
                  </p>
                )}
                {hub.presets.length === 0 ? (
                  <p className="char-status-note">Bạn chưa lưu bộ Avatar tùy chỉnh nào.</p>
                ) : (
                  <ul className="char-preset-list">
                    {hub.presets.map((preset) => (
                      <li key={preset.id} className="char-preset-row">
                        <div className="char-preset-row__thumb">
                          <CharacterAvatarImage
                            appearance={presetToAppearance(preset)}
                            variant="head"
                            pose="IDLE"
                            size={96}
                          />
                        </div>
                        <div className="char-preset-row__info">
                          <strong>{preset.name}</strong>
                          <span className="char-status-note">
                            Mẫu {preset.baseGender === "MALE" ? "Nam" : "Nữ"} ({BASE_STYLE_LABELS[preset.baseStyle]})
                          </span>
                        </div>
                        <div className="char-preset-row__actions">
                          <button
                            type="button"
                            className="char-secondary-btn"
                            disabled={applyPresetMut.isPending}
                            onClick={() => { void handleApplySavedCustomPreset(preset.id, preset.name); }}
                          >
                            Dùng
                          </button>
                          <button
                            type="button"
                            className="char-secondary-btn"
                            aria-label={`Xóa ${preset.name}`}
                            disabled={deletePresetMut.isPending}
                            onClick={() => { void handleDeleteSavedCustomPreset(preset.id, preset.name); }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </dialog>
      </main>
    </div>
  );
}
