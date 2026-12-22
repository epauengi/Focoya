import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BookmarkPlus,
  Check,
  Coins,
  Gift,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getSession, getSessionGeneration, subscribeSession } from "@/auth/session";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useRoomPreferences } from "../rooms/RoomsLayout";
import { CharacterAvatarImage } from "./CharacterAvatarImage";
import { CharacterStage3D } from "./CharacterStage3D";
import {
  applyItemToAppearance,
  CATEGORY_LABELS,
  DEFAULT_CHARACTER_APPEARANCE,
  encodeCharacterAvatarKey,
  isItemActiveInAppearance,
  normalizeFrameCode,
  parseBundleConfig,
  RARITY_LABELS,
  sameAppearance,
  STAGE_SCENES,
  type CharacterAppearance,
  type CharacterHubData,
  type CharacterItem,
  type CharacterItemCategory,
  type CharacterPose,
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

type CatalogTab = "FEATURED" | Exclude<CharacterItemCategory, "SKIN">;
type DialogType = "quests" | "box" | "presets" | null;

const TAB_ORDER: CatalogTab[] = [
  "FEATURED",
  "HEADGEAR",
  "OUTFIT",
  "ACCESSORY",
  "BODY_TONE",
  "AURA",
  "AVATAR_FRAME",
];

function resolveInitialTab(rawTab: string | null): CatalogTab {
  if (rawTab && (TAB_ORDER as string[]).includes(rawTab)) {
    return rawTab as CatalogTab;
  }
  return "FEATURED";
}

const formatCoins = new Intl.NumberFormat("vi-VN").format;

function resolvePreviewForItem(
  base: CharacterAppearance,
  item: CharacterItem,
): CharacterAppearance {
  return applyItemToAppearance(base, item);
}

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<CatalogTab>(() => resolveInitialTab(searchParams.get("tab")));
  const [pose, setPose] = useState<CharacterPose>("IDLE");
  const [preview, setPreview] = useState<CharacterAppearance>({
    bodyToneCode: hub.loadout.bodyToneCode,
    headgearCode: hub.loadout.headgearCode,
    outfitCode: hub.loadout.outfitCode,
    accessoryCode: hub.loadout.accessoryCode,
    auraCode: hub.loadout.auraCode,
    frameCode: normalizeFrameCode(hub.loadout.frameCode),
  });
  const [sceneKey, setSceneKey] = useState<string>(hub.loadout.stageSceneKey);
  const [selectedItemCode, setSelectedItemCode] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState<DialogType>(null);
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
    const requested = searchParams.get("tab");
    if (requested && (TAB_ORDER as string[]).includes(requested) && requested !== activeTab) {
      setActiveTab(requested as CatalogTab);
    }
  }, [searchParams, activeTab]);

  const savedAppearance: CharacterAppearance = useMemo(
    () => ({
      bodyToneCode: hub.loadout.bodyToneCode,
      headgearCode: hub.loadout.headgearCode,
      outfitCode: hub.loadout.outfitCode,
      accessoryCode: hub.loadout.accessoryCode,
      auraCode: hub.loadout.auraCode,
      frameCode: normalizeFrameCode(hub.loadout.frameCode),
    }),
    [hub.loadout],
  );

  const visibleItems = useMemo(() => {
    if (activeTab === "FEATURED") {
      return hub.catalog.filter((item) => item.isFeatured || item.category === "SKIN");
    }
    return hub.catalog.filter((item) => item.category === activeTab);
  }, [hub.catalog, activeTab]);

  const featuredBannerItem = useMemo(
    () =>
      hub.catalog.find((i) => i.code === "skin_santa") ??
      hub.catalog.find((i) => i.code === "skin_astro") ??
      hub.catalog.find((i) => i.category === "SKIN") ??
      null,
    [hub.catalog],
  );
  const featuredBannerAppearance = useMemo(
    () => parseBundleConfig(featuredBannerItem?.bundleConfig) ?? DEFAULT_CHARACTER_APPEARANCE,
    [featuredBannerItem],
  );

  const lockedPreviewItem = useMemo(() => {
    if (selectedItemCode) {
      const explicit = hub.catalog.find((i) => i.code === selectedItemCode);
      if (explicit && !explicit.owned && isItemActiveInAppearance(preview, explicit)) {
        return explicit;
      }
    }
    const slotChecks: Array<[CharacterItemCategory, string]> = [
      ["BODY_TONE", preview.bodyToneCode],
      ["HEADGEAR", preview.headgearCode],
      ["OUTFIT", preview.outfitCode],
      ["ACCESSORY", preview.accessoryCode],
      ["AURA", preview.auraCode],
      ["AVATAR_FRAME", normalizeFrameCode(preview.frameCode)],
    ];
    for (const [category, shortCode] of slotChecks) {
      const match = hub.catalog.find(
        (item) => item.category === category && item.shortCode === shortCode && !item.owned,
      );
      if (match) return match;
    }
    return null;
  }, [hub.catalog, preview, selectedItemCode]);

  const isDirty = !sameAppearance(preview, savedAppearance) || sceneKey !== hub.loadout.stageSceneKey;
  const claimableCount = hub.quests.filter((q) => q.completed && !q.claimed).length;
  const activeScene = STAGE_SCENES.find((s) => s.key === sceneKey) ?? STAGE_SCENES[0];
  const unownedPoolCount = hub.catalog.filter((item) => !item.isDefault && !item.owned).length;

  function handleSelectItem(item: CharacterItem) {
    setActionError("");
    setSelectedItemCode(item.code);
    setPreview((prev) => applyItemToAppearance(prev, item));
    const stage = stageRef.current;
    if (stage && stage.getBoundingClientRect().bottom < window.innerHeight / 2) {
      stage.scrollIntoView({ block: "center" });
    }
  }

  function handleResetPreview() {
    setActionError("");
    setSelectedItemCode(null);
    setPreview(savedAppearance);
    setSceneKey(hub.loadout.stageSceneKey);
  }

  async function handleSaveLoadout() {
    setActionError("");
    try {
      await loadoutMutation.mutateAsync({ ...preview, stageSceneKey: sceneKey });
      notify("Đã lưu ngoại hình nhân vật. Phòng học đã được đồng bộ.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Chưa lưu được ngoại hình.");
    }
  }

  async function handleUnlockSelected() {
    if (!lockedPreviewItem) return;
    setActionError("");
    try {
      const result = await unlockMut.mutateAsync(lockedPreviewItem.code);
      notify(`Đã mở khóa "${result.item.name}".`);
      const nextAppearance = applyItemToAppearance(preview, result.item);
      setPreview(nextAppearance);
      // Auto-equip only if every slot in the preview is now owned
      const stillLocked = hub.catalog.some(
        (item) =>
          !result.unlockedCodes.includes(item.code) &&
          !item.owned &&
          item.category !== "SKIN" &&
          isItemActiveInAppearance(nextAppearance, item),
      );
      if (!stillLocked) {
        await loadoutMutation.mutateAsync({ ...nextAppearance, stageSceneKey: sceneKey });
      }
      setSelectedItemCode(null);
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
    const next = applyItemToAppearance(preview, boxResult.item);
    setPreview(next);
    setOpenDialog(null);
    try {
      await loadoutMutation.mutateAsync({ ...next, stageSceneKey: sceneKey });
      notify(`Đã mặc "${boxResult.item.name}".`);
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
      await createPresetMut.mutateAsync({ name: trimmed, ...preview });
      setPresetName("");
      notify(`Đã lưu bộ "${trimmed}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không lưu được bộ ngoại hình.");
    }
  }

  async function handleApplyPreset(presetId: string, name: string) {
    setActionError("");
    try {
      const loadout = await applyPresetMut.mutateAsync(presetId);
      setPreview({
        bodyToneCode: loadout.bodyToneCode,
        headgearCode: loadout.headgearCode,
        outfitCode: loadout.outfitCode,
        accessoryCode: loadout.accessoryCode,
        auraCode: loadout.auraCode,
        frameCode: normalizeFrameCode(loadout.frameCode),
      });
      setSelectedItemCode(null);
      notify(`Đã đổi sang "${name}".`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không áp dụng được bộ ngoại hình.");
    }
  }

  async function handleDeletePreset(presetId: string, name: string) {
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
      style={{ "--character-scene": `url('${activeScene.key}')` } as React.CSSProperties}
    >
      <div className="char-shell__scrim" aria-hidden="true" />
      <main id="room-main" className="char-container" tabIndex={-1}>
        <header className="char-topbar">
          <div className="char-topbar__left">
            <h1>Tủ đồ nhân vật</h1>
            <p>Phối trang phục 3D cho phiên học và đồng bộ ngay trong phòng.</p>
          </div>
          <div className="char-topbar__right">
            <label className="char-scene-strip">
              Nền
              <select value={sceneKey} onChange={(event) => setSceneKey(event.target.value)}>
                {STAGE_SCENES.map((scene) => (
                  <option key={scene.key} value={scene.key}>{scene.name}</option>
                ))}
              </select>
            </label>
            <div className="char-coin-pill" aria-label={`Bạn đang có ${formatCoins(hub.focusCoins)} Xu Tập Trung`}>
              <Coins size={16} aria-hidden="true" />
              <span>{formatCoins(hub.focusCoins)} xu</span>
            </div>
          </div>
        </header>

        <div className="char-split">
          {/* LEFT STAGE */}
          <section className="char-left" aria-label="Bộ sưu tập và hoạt động">
            <div className="char-hero-row">
              <article className="char-banner">
                <div className="char-banner__silhouette" aria-hidden="true">
                  <span className="char-banner__glow" />
                  <CharacterAvatarImage
                    appearance={featuredBannerAppearance}
                    variant="full"
                    pose="IDLE"
                    size={220}
                    className="char-banner__img"
                  />
                </div>
                <div className="char-banner__copy">
                  <h2>{featuredBannerItem?.name ?? "Đêm Tập Trung"}</h2>
                  <p>
                    {featuredBannerItem
                      ? featuredBannerItem.description ?? "Trang phục huyền thoại dành cho những phiên học sâu."
                      : "Khám phá bộ trang phục mới nhất của Focoya."}
                  </p>
                  {featuredBannerItem && (
                    <button
                      type="button"
                      className="char-banner__btn"
                      onClick={() => handleSelectItem(featuredBannerItem)}
                    >
                      Mặc thử ngay
                    </button>
                  )}
                </div>
              </article>

              <div className="char-quick-stack">
                <button
                  type="button"
                  className="char-quick-card char-quick-card--quest"
                  onClick={() => { setActionError(""); setOpenDialog("quests"); }}
                >
                  <span className="char-quick-card__text">
                    <strong>Nhiệm vụ học tập</strong>
                    <span>Hoàn thành phiên học để nhận Xu Tập Trung.</span>
                  </span>
                  <span className={`char-quick-card__badge${claimableCount > 0 ? " char-quick-card__badge--hot" : ""}`}>
                    {claimableCount > 0 ? `+${claimableCount}` : hub.quests.length}
                  </span>
                </button>

                <button
                  type="button"
                  className="char-quick-card char-quick-card--box"
                  onClick={() => { setActionError(""); setBoxResult(null); setOpenDialog("box"); }}
                >
                  <span className="char-quick-card__text">
                    <strong>Hộp bí ẩn</strong>
                    <span>Mở vật phẩm chưa sở hữu · {formatCoins(hub.mysteryBoxPrice)} xu</span>
                  </span>
                  <span className="char-quick-card__badge" aria-hidden="true">
                    <Gift size={14} />
                  </span>
                </button>

                <button
                  type="button"
                  className="char-quick-card"
                  onClick={() => { setActionError(""); setOpenDialog("presets"); }}
                >
                  <span className="char-quick-card__text">
                    <strong>Ngoại hình của tôi</strong>
                    <span>Lưu tới {hub.maxPresets} bộ đồ, đổi trong một chạm.</span>
                  </span>
                  <span className="char-quick-card__badge">
                    {hub.presets.length}/{hub.maxPresets}
                  </span>
                </button>
              </div>
            </div>

            <div className="char-catalog-head">
              <h2>{CATEGORY_LABELS[activeTab]}</h2>
              <div className="char-tabs" role="group" aria-label="Danh mục trang phục">
                {TAB_ORDER.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className="char-tab"
                    aria-pressed={activeTab === tab}
                    onClick={() => {
                      setActiveTab(tab);
                      const nextParams = new URLSearchParams(searchParams);
                      if (tab === "FEATURED") nextParams.delete("tab");
                      else nextParams.set("tab", tab);
                      setSearchParams(nextParams, { replace: true });
                    }}
                  >
                    {CATEGORY_LABELS[tab]}
                  </button>
                ))}
              </div>
            </div>

            <div className="char-grid" role="group" aria-label="Danh sách vật phẩm">
              {visibleItems.length === 0 && (
                <p className="char-status-note">Chưa có vật phẩm trong mục này.</p>
              )}
              {visibleItems.map((item) => {
                const isActive = isItemActiveInAppearance(preview, item);
                const isEquipped = isItemActiveInAppearance(savedAppearance, item);
                const cardAppearance = resolvePreviewForItem(
                  item.category === "SKIN" ? DEFAULT_CHARACTER_APPEARANCE : preview,
                  item,
                );
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={isActive}
                    className="char-item-card"
                    data-selected={isActive}
                    onClick={() => handleSelectItem(item)}
                  >
                    <span className={`char-rarity char-rarity--${item.rarity}`}>
                      {RARITY_LABELS[item.rarity]}
                    </span>
                    <span className="char-item-card__preview">
                      {item.category === "AVATAR_FRAME" ? (
                        <ProfileAvatar
                          avatarKey={encodeCharacterAvatarKey(cardAppearance)}
                          className="char-frame-card-preview"
                        />
                      ) : (
                        <CharacterAvatarImage
                          appearance={cardAppearance}
                          variant="full"
                          pose={pose}
                          size={320}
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
                        {formatCoins(item.priceCoins)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* RIGHT STAGE — Sticky 3D Character Preview */}
          <aside ref={stageRef} className="char-stage-panel" aria-label="Sân khấu xem trước nhân vật 3D">
            <div className="char-stage-panel__head">
              <h2>Nhân vật của tôi</h2>
              <span>Kéo để xoay · Nhấp đúp căn giữa</span>
            </div>

            <CharacterStage3D
              appearance={preview}
              pose={pose}
              accentColor={activeScene.accent}
              className="char-stage-canvas"
            />

            <div className="char-stage-avatar-strip">
              <ProfileAvatar
                avatarKey={encodeCharacterAvatarKey(preview)}
                className="char-stage-avatar-preview"
              />
              <div className="char-stage-avatar-meta">
                <strong>
                  {hub.catalog.find(
                    (i) => i.category === "AVATAR_FRAME" && i.shortCode === normalizeFrameCode(preview.frameCode),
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
              {lockedPreviewItem ? (
                <>
                  <button
                    type="button"
                    className="char-primary-btn char-primary-btn--unlock"
                    disabled={busy || hub.focusCoins < lockedPreviewItem.priceCoins}
                    onClick={() => { void handleUnlockSelected(); }}
                  >
                    <Lock size={16} aria-hidden="true" />
                    {unlockMut.isPending
                      ? "Đang mở khóa…"
                      : `Mở khóa ${lockedPreviewItem.name} · ${formatCoins(lockedPreviewItem.priceCoins)} xu`}
                  </button>
                  {hub.focusCoins < lockedPreviewItem.priceCoins && (
                    <p className="char-status-note char-status-note--warn">
                      Cần thêm {formatCoins(lockedPreviewItem.priceCoins - hub.focusCoins)} xu.{" "}
                      <button
                        type="button"
                        className="char-link-inline"
                        onClick={() => setOpenDialog("quests")}
                      >
                        Làm nhiệm vụ
                      </button>
                    </p>
                  )}
                  <button
                    type="button"
                    className="char-secondary-btn"
                    onClick={handleResetPreview}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Hoàn tác xem thử
                  </button>
                </>
              ) : isDirty ? (
                <>
                  <button
                    type="button"
                    className="char-primary-btn"
                    disabled={busy}
                    onClick={() => { void handleSaveLoadout(); }}
                  >
                    <Check size={16} aria-hidden="true" />
                    {loadoutMutation.isPending ? "Đang lưu…" : "Lưu ngoại hình"}
                  </button>
                  <div className="char-secondary-row">
                    <button
                      type="button"
                      className="char-secondary-btn"
                      onClick={handleResetPreview}
                    >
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
                    Ngoại hình hiện tại đang hiển thị trong phòng học và hồ sơ.
                  </p>
                  <button
                    type="button"
                    className="char-secondary-btn"
                    onClick={() => { setActionError(""); setOpenDialog("presets"); }}
                  >
                    <BookmarkPlus size={14} aria-hidden="true" />
                    Lưu thành bộ ngoại hình
                  </button>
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
                  ? "Hộp bí ẩn Focoya"
                  : "Ngoại hình đã lưu"}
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
            {openDialog === "quests" &&
              hub.quests.map((quest) => {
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
              })}

            {openDialog === "box" && (
              <div className="char-box-stage">
                {boxResult ? (
                  <>
                    <div className="char-box-preview">
                      <CharacterAvatarImage
                        appearance={resolvePreviewForItem(
                          boxResult.item.category === "SKIN" ? DEFAULT_CHARACTER_APPEARANCE : preview,
                          boxResult.item,
                        )}
                        variant="full"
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
                      Mặc ngay
                    </button>
                  </>
                ) : (
                  <>
                    <Sparkles size={38} color="#a5b4fc" aria-hidden="true" />
                    <strong>Còn {unownedPoolCount} vật phẩm chưa mở khóa</strong>
                    <p className="char-status-note">
                      Mỗi hộp nhận ngẫu nhiên 1 vật phẩm mới bạn chưa có. Tỷ lệ: Chung 60%, Hiếm 30%, Huyền thoại 10%.
                    </p>
                    <button
                      type="button"
                      className="char-primary-btn"
                      style={{ width: "100%" }}
                      disabled={
                        boxMut.isPending ||
                        unownedPoolCount === 0 ||
                        hub.focusCoins < hub.mysteryBoxPrice
                      }
                      onClick={() => { void handleOpenBox(); }}
                    >
                      <Gift size={16} aria-hidden="true" />
                      {boxMut.isPending
                        ? "Đang mở…"
                        : unownedPoolCount === 0
                          ? "Đã sưu tập đủ"
                          : `Mở hộp · ${formatCoins(hub.mysteryBoxPrice)} xu`}
                    </button>
                    {hub.focusCoins < hub.mysteryBoxPrice && unownedPoolCount > 0 && (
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
                {!lockedPreviewItem ? (
                  <form className="char-preset-form" onSubmit={(e) => { void handleCreatePreset(e); }}>
                    <label className="rooms-sr-only" htmlFor="char-preset-name">
                      Tên bộ ngoại hình mới
                    </label>
                    <input
                      id="char-preset-name"
                      type="text"
                      maxLength={40}
                      placeholder="VD: Đêm ôn thi, Sáng cà phê…"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="char-primary-btn"
                      disabled={
                        createPresetMut.isPending ||
                        hub.presets.length >= hub.maxPresets ||
                        !presetName.trim()
                      }
                    >
                      Lưu bộ
                    </button>
                  </form>
                ) : (
                  <p className="char-status-note char-status-note--warn">
                    Hãy mở khóa vật phẩm đang xem thử trước khi lưu thành bộ ngoại hình.
                  </p>
                )}

                {hub.presets.length === 0 ? (
                  <p className="char-status-note">
                    Chưa có bộ ngoại hình nào. Hãy lưu bộ đồ yêu thích để đổi nhanh ngay trong phòng học.
                  </p>
                ) : (
                  <ul className="char-preset-list">
                    {hub.presets.map((preset) => (
                      <li key={preset.id} className="char-preset-row">
                        <div className="char-preset-row__thumb">
                          <CharacterAvatarImage
                            appearance={{
                              bodyToneCode: preset.bodyToneCode,
                              headgearCode: preset.headgearCode,
                              outfitCode: preset.outfitCode,
                              accessoryCode: preset.accessoryCode,
                              auraCode: preset.auraCode,
                            }}
                            variant="bust"
                            pose="IDLE"
                            size={112}
                          />
                        </div>
                        <div className="char-preset-row__info">
                          <strong>{preset.name}</strong>
                        </div>
                        <div className="char-preset-row__actions">
                          <button
                            type="button"
                            className="char-secondary-btn"
                            disabled={applyPresetMut.isPending}
                            onClick={() => { void handleApplyPreset(preset.id, preset.name); }}
                          >
                            Mặc
                          </button>
                          <button
                            type="button"
                            className="char-secondary-btn"
                            aria-label={`Xóa bộ ${preset.name}`}
                            disabled={deletePresetMut.isPending}
                            onClick={() => { void handleDeletePreset(preset.id, preset.name); }}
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

            {actionError && (
              <p className="char-status-note char-status-note--warn" role="alert">
                {actionError}
              </p>
            )}
          </div>
        </dialog>
      </main>
    </div>
  );
}
