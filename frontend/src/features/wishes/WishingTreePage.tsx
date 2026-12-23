import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Heart,
  List,
  Music,
  Pin,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trees,
  UserRound,
  Volume2,
  X,
} from "lucide-react";
import { getSession, subscribeSession } from "@/auth/session";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { useRoomPreferences } from "../rooms/RoomsLayout";
import { readPinnedWish, subscribePinnedWish, writePinnedWish } from "./pinnedWish";
import { WishComposeModal } from "./WishComposeModal";
import {
  getInkStyle,
  getPaperStyle,
  WISH_CATEGORIES,
  WISH_CATEGORY_LABELS,
  type WishCategory,
  type WishItem,
} from "./wishModel";
import {
  deleteWishMutation,
  toggleBlessMutation,
  toggleFulfillMutation,
  wishesQuery,
  type WishFilter,
  type WishSort,
} from "./wishQueries";
import "./wishing-tree.css";

// 26 vị trí đính cố định trên tán Cây Đa trong ảnh nền 16:9 banyan-scene.jpg (1344x756)
// Sắp xếp xen kẽ rộng rãi khắp tán lá để các thẻ điều ước không đè lên nhau
const BANYAN_ANCHORS: readonly { x: number; y: number; tilt: number }[] = [
  { x: 34, y: 33, tilt: -1.8 },
  { x: 61, y: 33, tilt: 1.6 },
  { x: 47, y: 22, tilt: -1.4 },
  { x: 25, y: 36, tilt: 2.0 },
  { x: 70, y: 35, tilt: -1.8 },
  { x: 39, y: 44, tilt: 1.5 },
  { x: 58, y: 44, tilt: -1.5 },
  { x: 50, y: 13, tilt: 1.2 },
  { x: 22, y: 46, tilt: -2.0 },
  { x: 75, y: 47, tilt: 1.8 },
  { x: 31, y: 25, tilt: -1.6 },
  { x: 64, y: 24, tilt: 1.7 },
  { x: 43, y: 32, tilt: 1.4 },
  { x: 53, y: 32, tilt: -1.4 },
  { x: 30, y: 45, tilt: -1.7 },
  { x: 67, y: 46, tilt: 1.9 },
  { x: 41, y: 16, tilt: -1.8 },
  { x: 58, y: 16, tilt: 1.8 },
  { x: 39, y: 23, tilt: 1.3 },
  { x: 55, y: 22, tilt: -1.5 },
  { x: 70, y: 26, tilt: 1.6 },
  { x: 76, y: 38, tilt: -2.1 },
  { x: 27, y: 54, tilt: 1.6 },
  { x: 36, y: 55, tilt: -1.5 },
  { x: 63, y: 55, tilt: 1.5 },
  { x: 72, y: 56, tilt: -1.7 },
];

// Các hạt ánh nắng bokeh to/nhỏ màu vàng nhạt phủ ngoài cùng khung cảnh
const SUNLIGHT_BOKEH: readonly {
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
  blur: number;
  duration: number;
  delay: number;
}[] = [
  // Vòng tròn bokeh lớn vừa phải (hiệu ứng ánh nắng mềm)
  { x: 11, y: 18, size: 46, color: "#fff7c2", opacity: 0.22, blur: 2, duration: 11, delay: 0.0 },
  { x: 26, y: 27, size: 34, color: "#fef08a", opacity: 0.19, blur: 1.5, duration: 13, delay: 1.4 },
  { x: 38, y: 14, size: 40, color: "#fffbeb", opacity: 0.2, blur: 2, duration: 12, delay: 2.1 },
  { x: 74, y: 22, size: 44, color: "#fde68a", opacity: 0.19, blur: 2, duration: 14, delay: 0.7 },
  { x: 86, y: 42, size: 36, color: "#fff9db", opacity: 0.21, blur: 1.5, duration: 11.5, delay: 2.8 },
  { x: 18, y: 66, size: 38, color: "#fef3c7", opacity: 0.18, blur: 1.5, duration: 13.5, delay: 1.9 },
  { x: 64, y: 58, size: 30, color: "#fff4b8", opacity: 0.18, blur: 1.5, duration: 12.5, delay: 0.4 },
  { x: 45, y: 74, size: 42, color: "#fef9c3", opacity: 0.17, blur: 2, duration: 15, delay: 3.2 },
  // Vòng tròn trung bình
  { x: 15, y: 39, size: 16, color: "#fffbeb", opacity: 0.28, blur: 0.8, duration: 9.5, delay: 0.8 },
  { x: 32, y: 52, size: 20, color: "#fef08a", opacity: 0.24, blur: 1, duration: 10.5, delay: 2.4 },
  { x: 54, y: 26, size: 18, color: "#fff7c2", opacity: 0.26, blur: 0.8, duration: 9, delay: 1.2 },
  { x: 68, y: 38, size: 14, color: "#fde68a", opacity: 0.28, blur: 0.8, duration: 8.5, delay: 3.1 },
  { x: 81, y: 16, size: 22, color: "#fffbeb", opacity: 0.24, blur: 1, duration: 11, delay: 0.5 },
  { x: 24, y: 80, size: 16, color: "#fef3c7", opacity: 0.25, blur: 0.8, duration: 10, delay: 2.0 },
  { x: 58, y: 78, size: 14, color: "#fff4b8", opacity: 0.27, blur: 0.8, duration: 9.2, delay: 1.6 },
  { x: 91, y: 68, size: 19, color: "#fef08a", opacity: 0.23, blur: 1, duration: 12, delay: 2.7 },
  // Các chấm sáng nhỏ li ti (bụi nắng lấp lánh)
  { x: 8, y: 12, size: 5, color: "#ffffff", opacity: 0.65, blur: 0, duration: 6.5, delay: 0.2 },
  { x: 19, y: 24, size: 4, color: "#fef9c3", opacity: 0.72, blur: 0, duration: 7.2, delay: 1.5 },
  { x: 29, y: 11, size: 6, color: "#fff7c2", opacity: 0.58, blur: 0.4, duration: 6.8, delay: 2.6 },
  { x: 43, y: 29, size: 4, color: "#ffffff", opacity: 0.62, blur: 0, duration: 7.8, delay: 0.9 },
  { x: 52, y: 44, size: 6, color: "#fef08a", opacity: 0.52, blur: 0.4, duration: 8.2, delay: 2.1 },
  { x: 61, y: 13, size: 4, color: "#fffbeb", opacity: 0.68, blur: 0, duration: 6.4, delay: 1.1 },
  { x: 72, y: 31, size: 5, color: "#ffffff", opacity: 0.64, blur: 0, duration: 7.4, delay: 3.0 },
  { x: 84, y: 25, size: 4, color: "#fef9c3", opacity: 0.7, blur: 0, duration: 6.9, delay: 0.6 },
  { x: 93, y: 19, size: 5, color: "#fff7c2", opacity: 0.55, blur: 0.4, duration: 7.6, delay: 2.3 },
  { x: 13, y: 54, size: 4, color: "#fffbeb", opacity: 0.6, blur: 0, duration: 7.1, delay: 1.8 },
  { x: 36, y: 63, size: 3.5, color: "#ffffff", opacity: 0.68, blur: 0, duration: 6.6, delay: 0.4 },
  { x: 49, y: 59, size: 5, color: "#fef08a", opacity: 0.54, blur: 0.4, duration: 8.0, delay: 2.9 },
  { x: 66, y: 69, size: 4, color: "#fffbeb", opacity: 0.65, blur: 0, duration: 6.7, delay: 1.3 },
  { x: 78, y: 54, size: 5, color: "#fff7c2", opacity: 0.56, blur: 0.4, duration: 7.5, delay: 0.7 },
  { x: 88, y: 78, size: 3.5, color: "#ffffff", opacity: 0.66, blur: 0, duration: 6.3, delay: 2.2 },
  { x: 31, y: 85, size: 5, color: "#fef9c3", opacity: 0.6, blur: 0, duration: 7.3, delay: 1.0 },
  { x: 70, y: 84, size: 4, color: "#fffbeb", opacity: 0.62, blur: 0, duration: 6.8, delay: 2.5 },
];

function SunlightBokehOverlay() {
  return (
    <div className="wish-sunlight-layer" aria-hidden="true">
      <div className="wish-sunlight-wash" />
      {SUNLIGHT_BOKEH.map((orb, idx) => (
        <span
          key={idx}
          className="wish-sunlight-orb"
          style={
            {
              left: `${orb.x}%`,
              top: `${orb.y}%`,
              width: `${orb.size}px`,
              height: `${orb.size}px`,
              backgroundColor: orb.color,
              "--orb-opacity": orb.opacity,
              "--orb-blur": `${orb.blur}px`,
              "--orb-duration": `${orb.duration}s`,
              "--orb-delay": `${orb.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function WishDetailDialog({
  wish,
  isPinned,
  onClose,
  onBless,
  onFulfill,
  onDelete,
  onTogglePin,
  busy,
}: {
  wish: WishItem;
  isPinned: boolean;
  onClose: () => void;
  onBless: () => void;
  onFulfill: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  busy: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const paper = getPaperStyle(wish.paperColor);
  const ink = getInkStyle(wish.inkColor);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, [wish.id]);

  return (
    <dialog
      ref={dialogRef}
      className="wish-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="wish-detail-card">
        <div className="wish-detail-head">
          <div className="wish-detail-author">
            {wish.anonymous ? (
              <span className="wish-anon-avatar" aria-hidden="true">
                <UserRound size={18} />
              </span>
            ) : (
              <ProfileAvatar
                className="wish-author-avatar"
                avatarKey={wish.authorAvatarKey}
                displayName={wish.authorName ?? "Bạn học Focoya"}
              />
            )}
            <div>
              <strong id={titleId}>
                {wish.anonymous ? "Một bạn học ẩn danh" : wish.authorName ?? "Bạn học Focoya"}
                {wish.mine ? " (bạn)" : ""}
              </strong>
              <span>
                {WISH_CATEGORY_LABELS[wish.category]} · {formatDate(wish.createdAt)}
              </span>
            </div>
          </div>
          <button type="button" className="wish-icon-close" onClick={onClose} aria-label="Đóng">
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div
          className={`wish-detail-paper${wish.fulfilled ? " is-fulfilled" : ""}`}
          style={{
            backgroundColor: paper.bg,
            borderColor: wish.fulfilled ? "#f59e0b" : paper.border,
            color: ink.hex,
          }}
        >
          <span className="wish-live-preview__ribbon" style={{ backgroundColor: paper.ribbon }} aria-hidden="true" />
          {wish.fulfilled && (
            <span className="wish-fulfilled-pill">
              <CheckCircle2 size={14} aria-hidden="true" />
              Đã thành hiện thực
            </span>
          )}
          <p className="wish-handwriting wish-detail-paper__text">{wish.content}</p>
        </div>

        <div className="wish-detail-actions">
          <button
            type="button"
            className={`wish-btn ${wish.blessedByMe ? "wish-btn--blessed" : "wish-btn--primary"}`}
            disabled={busy}
            onClick={onBless}
          >
            <Heart size={15} fill={wish.blessedByMe ? "currentColor" : "none"} aria-hidden="true" />
            <span>
              {wish.blessedByMe ? "Đã gửi lời chúc" : "Chúc thành hiện thực"} ({wish.blessingCount})
            </span>
          </button>

          {wish.mine && (
            <>
              <button
                type="button"
                className={`wish-btn ${isPinned ? "wish-btn--pinned" : "wish-btn--ghost"}`}
                onClick={onTogglePin}
              >
                <Pin size={15} aria-hidden="true" />
                <span>{isPinned ? "Gỡ khỏi phòng học" : "Dán lên phòng học"}</span>
              </button>
              <button type="button" className="wish-btn wish-btn--ghost" disabled={busy} onClick={onFulfill}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>{wish.fulfilled ? "Bỏ đánh dấu đạt được" : "Đã thành hiện thực"}</span>
              </button>
              <button type="button" className="wish-btn wish-btn--danger" disabled={busy} onClick={onDelete}>
                <Trash2 size={15} aria-hidden="true" />
                <span>Gỡ thẻ</span>
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function WishingTreePage() {
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const { notify } = useRoomPreferences();

  const [viewMode, setViewMode] = useState<"tree" | "list">("tree");
  const [filter, setFilter] = useState<WishFilter>("all");
  const [category, setCategory] = useState<WishCategory | "ALL">("ALL");
  const [sort, setSort] = useState<WishSort>("recent");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [selectedWishId, setSelectedWishId] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const userPausedRef = useRef(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = 0.55;
    let disposed = false;
    let resumeHandler: (() => void) | null = null;

    const tryAutoPlay = async () => {
      if (disposed || userPausedRef.current) return;
      try {
        await audio.play();
        if (!disposed) setMusicPlaying(true);
      } catch {
        // Browser blocked autoplay before first gesture — start automatically on first interaction
        resumeHandler = () => {
          if (resumeHandler) {
            window.removeEventListener("pointerdown", resumeHandler);
            window.removeEventListener("keydown", resumeHandler);
            resumeHandler = null;
          }
          if (!disposed && !userPausedRef.current) {
            void audio.play().then(() => {
              if (!disposed) setMusicPlaying(true);
            }).catch(() => {});
          }
        };
        window.addEventListener("pointerdown", resumeHandler, { once: true });
        window.addEventListener("keydown", resumeHandler, { once: true });
      }
    };

    void tryAutoPlay();

    return () => {
      disposed = true;
      if (resumeHandler) {
        window.removeEventListener("pointerdown", resumeHandler);
        window.removeEventListener("keydown", resumeHandler);
      }
      audio.pause();
      audio.currentTime = 0;
    };
  }, []);

  async function toggleMusic() {
    const audio = audioRef.current;
    if (!audio) return;
    if (musicPlaying) {
      userPausedRef.current = true;
      audio.pause();
      setMusicPlaying(false);
      return;
    }
    userPausedRef.current = false;
    try {
      audio.volume = 0.55;
      await audio.play();
      setMusicPlaying(true);
    } catch {
      setMusicPlaying(false);
      notify("Trình duyệt chưa cho phép phát nhạc, hãy bấm lại nút nhạc nhé.");
    }
  }

  useEffect(() => {
    if (!filterMenuOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFilterMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filterMenuOpen]);

  const pinnedWish = useSyncExternalStore(
    subscribePinnedWish,
    () => readPinnedWish(user?.id),
    () => null,
  );

  const listQuery = useQuery(wishesQuery(filter, category, sort));
  const blessMut = useMutation(toggleBlessMutation());
  const fulfillMut = useMutation(toggleFulfillMutation());
  const deleteMut = useMutation(deleteWishMutation());

  const wishes = listQuery.data?.wishes ?? [];
  const treeWishes = useMemo(() => wishes.slice(0, BANYAN_ANCHORS.length), [wishes]);
  const selectedWish = useMemo(
    () => wishes.find((w) => w.id === selectedWishId) ?? null,
    [wishes, selectedWishId],
  );

  const busy = blessMut.isPending || fulfillMut.isPending || deleteMut.isPending;

  async function handleBless(wish: WishItem) {
    try {
      const updated = await blessMut.mutateAsync(wish.id);
      if (updated.blessedByMe) {
        notify("Đã gửi lời chúc tích cực tới thẻ điều ước ✨");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Chưa thể gửi lời chúc.");
    }
  }

  async function handleFulfill(wish: WishItem) {
    try {
      const updated = await fulfillMut.mutateAsync(wish.id);
      notify(updated.fulfilled ? "Chúc mừng điều ước của bạn đã thành hiện thực! 🎉" : "Đã cập nhật lại trạng thái điều ước.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể cập nhật điều ước.");
    }
  }

  async function handleDelete(wish: WishItem) {
    if (!window.confirm("Bạn muốn gỡ thẻ điều ước này khỏi Cây Đa?")) return;
    try {
      await deleteMut.mutateAsync(wish.id);
      if (pinnedWish?.id === wish.id) {
        writePinnedWish(user?.id, null);
      }
      setSelectedWishId(null);
      notify("Đã gỡ thẻ điều ước.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Không thể gỡ thẻ điều ước.");
    }
  }

  function handleTogglePin(wish: WishItem) {
    if (!user?.id) return;
    if (pinnedWish?.id === wish.id) {
      writePinnedWish(user.id, null);
      notify("Đã gỡ tờ note khỏi màn hình phòng học.");
    } else {
      writePinnedWish(user.id, wish);
      notify("Đã dán điều ước lên màn hình phòng học!");
    }
  }

  const isListView = viewMode === "list" || filter === "rejected";
  const activeFilterCount =
    (filter !== "all" ? 1 : 0) +
    (category !== "ALL" ? 1 : 0) +
    (sort !== "recent" ? 1 : 0) +
    (viewMode === "list" ? 1 : 0);

  return (
    <main id="room-main" className={`wish-page${isListView ? " wish-page--list" : ""}`} tabIndex={-1}>
      <div className="wish-corner-title">
        <h1>Cây Đa Điều Ước</h1>
        <p>
          {isListView
            ? `Đang xem ${wishes.length} điều ước dạng danh sách`
            : `Đang treo ${treeWishes.length}/${BANYAN_ANCHORS.length} vị trí trên tán cây · Bấm thẻ để đọc hoặc bấm điểm sáng để treo mới`}
        </p>
      </div>

      <section className={`banyan-stage${isListView ? " is-dimmed" : ""}`} aria-label="Cây Đa Điều Ước">
        <div className="banyan-scene">
          <img
            src="/wishing-tree/banyan-scene.jpg"
            alt="Cây Đa Điều Ước trên đồi hoa dưới bầu trời xanh trong"
            className="banyan-scene-img"
            draggable={false}
          />

          {!isListView && !listQuery.isPending && !listQuery.isError && (
            <div className="banyan-anchors-layer">
              {BANYAN_ANCHORS.map((anchor, idx) => {
                const wish = treeWishes[idx];
                if (!wish) {
                  return (
                    <button
                      key={`spot-${idx}`}
                      type="button"
                      className="banyan-empty-spot"
                      style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                      onClick={() => setComposeOpen(true)}
                      title="Bấm để treo điều ước lên cành này"
                      aria-label={`Vị trí trống trên cành số ${idx + 1}, bấm để treo điều ước`}
                    >
                      <span className="banyan-empty-spot__dot" aria-hidden="true" />
                    </button>
                  );
                }

                const paper = getPaperStyle(wish.paperColor);
                const ink = getInkStyle(wish.inkColor);
                return (
                  <div
                    key={wish.id}
                    className="banyan-anchor-node"
                    style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                  >
                    <span
                      className="banyan-anchor-pin"
                      style={{ backgroundColor: wish.fulfilled ? "#fbbf24" : paper.ribbon }}
                      aria-hidden="true"
                    />
                    <span
                      className="banyan-anchor-cord"
                      style={{ backgroundColor: paper.ribbon }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className={`banyan-tag${wish.fulfilled ? " is-fulfilled" : ""}${wish.mine ? " is-mine" : ""}`}
                      style={
                        {
                          "--tag-tilt": `${anchor.tilt}deg`,
                          backgroundColor: paper.bg,
                          borderColor: wish.fulfilled ? "#f59e0b" : paper.border,
                          color: ink.hex,
                        } as CSSProperties
                      }
                      onClick={() => setSelectedWishId(wish.id)}
                      aria-label={`Xem điều ước: ${wish.content}`}
                    >
                      <span className="wish-handwriting banyan-tag__text">{wish.content}</span>
                      <span className="banyan-tag__foot">
                        <span>{wish.anonymous ? "Ẩn danh" : wish.authorName ?? "Focoya"}</span>
                        <span className="banyan-tag__bless">
                          <Heart size={9} fill={wish.blessedByMe ? "currentColor" : "none"} aria-hidden="true" />
                          {wish.blessingCount}
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <SunlightBokehOverlay />

      {listQuery.isPending ? (
        <div className="wish-center-overlay">
          <div className="wish-empty" role="status">Đang tải Cây Đa Điều Ước…</div>
        </div>
      ) : listQuery.isError ? (
        <div className="wish-center-overlay">
          <div className="wish-empty" role="alert">
            <p>{listQuery.error instanceof Error ? listQuery.error.message : "Không thể tải danh sách điều ước."}</p>
            <button type="button" className="wish-btn wish-btn--primary" onClick={() => { void listQuery.refetch(); }}>
              Thử lại
            </button>
          </div>
        </div>
      ) : isListView ? (
        <div className="wish-list-overlay">
          {wishes.length === 0 ? (
            <div className="wish-empty">
              <Sparkles size={26} aria-hidden="true" />
              <h2>Chưa có thẻ điều ước nào ở mục này</h2>
              <p>Hãy là người đầu tiên treo một điều ước đẹp lên tán cây đa nhé.</p>
              <button type="button" className="wish-btn wish-btn--primary" onClick={() => setComposeOpen(true)}>
                <Plus size={16} aria-hidden="true" />
                <span>Treo điều ước đầu tiên</span>
              </button>
            </div>
          ) : (
            <section className="wish-list-grid" aria-label="Danh sách toàn bộ điều ước">
              {wishes.map((wish) => {
                const paper = getPaperStyle(wish.paperColor);
                const ink = getInkStyle(wish.inkColor);
                const isPinned = pinnedWish?.id === wish.id;
                return (
                  <article
                    key={wish.id}
                    className={`wish-list-card${wish.fulfilled ? " is-fulfilled" : ""}${wish.rejected ? " is-rejected" : ""}`}
                    style={{
                      backgroundColor: wish.rejected ? "#fff5f5" : paper.bg,
                      borderColor: wish.rejected ? "#fca5a5" : wish.fulfilled ? "#f59e0b" : paper.border,
                      color: wish.rejected ? "#7f1d1d" : ink.hex,
                    }}
                  >
                    <span
                      className="wish-live-preview__ribbon"
                      style={{ backgroundColor: wish.rejected ? "#dc2626" : paper.ribbon }}
                      aria-hidden="true"
                    />
                    <div className="wish-list-card__top">
                      <span className="wish-list-card__cat">{WISH_CATEGORY_LABELS[wish.category]}</span>
                      {wish.rejected ? (
                        <span className="wish-rejected-pill">
                          <AlertTriangle size={12} aria-hidden="true" />
                          Không hợp lệ
                        </span>
                      ) : wish.fulfilled ? (
                        <span className="wish-fulfilled-pill wish-fulfilled-pill--sm">
                          <CheckCircle2 size={12} aria-hidden="true" />
                          Đạt được
                        </span>
                      ) : null}
                    </div>

                    <p className="wish-handwriting wish-list-card__text">{wish.content}</p>

                    {wish.rejected && wish.rejectionReason && (
                      <p className="wish-rejected-reason">
                        <strong>Lý do bị loại:</strong> {wish.rejectionReason}
                      </p>
                    )}

                    <div className="wish-list-card__meta">
                      <div className="wish-list-card__author">
                        {wish.anonymous ? (
                          <span className="wish-anon-avatar wish-anon-avatar--sm" aria-hidden="true">
                            <UserRound size={13} />
                          </span>
                        ) : (
                          <ProfileAvatar
                            className="wish-author-avatar wish-author-avatar--sm"
                            avatarKey={wish.authorAvatarKey}
                            displayName={wish.authorName ?? "Bạn học Focoya"}
                          />
                        )}
                        <span>
                          {wish.anonymous ? "Một bạn học ẩn danh" : wish.authorName ?? "Bạn học Focoya"}
                          {wish.mine ? " (bạn)" : ""}
                        </span>
                      </div>
                      <time>{formatDate(wish.createdAt)}</time>
                    </div>

                    <div className="wish-list-card__actions">
                      {!wish.rejected && (
                        <button
                          type="button"
                          className={`wish-mini-btn${wish.blessedByMe ? " is-active" : ""}`}
                          disabled={busy}
                          onClick={() => { void handleBless(wish); }}
                        >
                          <Heart size={13} fill={wish.blessedByMe ? "currentColor" : "none"} aria-hidden="true" />
                          <span>Chúc ({wish.blessingCount})</span>
                        </button>
                      )}

                      {wish.mine && !wish.rejected && (
                        <>
                          <button
                            type="button"
                            className={`wish-mini-btn${isPinned ? " is-pinned" : ""}`}
                            onClick={() => handleTogglePin(wish)}
                          >
                            <Pin size={13} aria-hidden="true" />
                            <span>{isPinned ? "Đang dán" : "Dán phòng"}</span>
                          </button>
                          <button
                            type="button"
                            className="wish-mini-btn"
                            disabled={busy}
                            onClick={() => { void handleFulfill(wish); }}
                            title={wish.fulfilled ? "Bỏ đánh dấu đạt được" : "Đánh dấu đã thành hiện thực"}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />
                          </button>
                        </>
                      )}

                      {wish.mine && (
                        <button
                          type="button"
                          className="wish-mini-btn wish-mini-btn--danger"
                          disabled={busy}
                          onClick={() => { void handleDelete(wish); }}
                          title="Gỡ thẻ"
                          aria-label="Gỡ thẻ điều ước"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          {wish.rejected && <span>Xóa thẻ</span>}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      ) : null}

      <div className="wish-bottom-dock" ref={dockRef}>
        {filterMenuOpen && (
          <div className="wish-filter-menu" role="dialog" aria-label="Bộ lọc và chế độ xem điều ước">
            <div className="wish-filter-menu__head">
              <strong>Bộ lọc &amp; Hiển thị</strong>
              <button
                type="button"
                className="wish-filter-menu__close"
                aria-label="Đóng bộ lọc"
                onClick={() => setFilterMenuOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="wish-filter-menu__section">
              <span className="wish-filter-menu__label">Chế độ xem</span>
              <div className="wish-filter-menu__row">
                <button
                  type="button"
                  className="wish-scope-tab"
                  aria-pressed={!isListView}
                  onClick={() => {
                    if (filter === "rejected") setFilter("all");
                    setViewMode("tree");
                  }}
                >
                  <Trees size={14} aria-hidden="true" />
                  <span>Trên cây</span>
                </button>
                <button
                  type="button"
                  className="wish-scope-tab"
                  aria-pressed={isListView}
                  onClick={() => setViewMode("list")}
                >
                  <List size={14} aria-hidden="true" />
                  <span>Danh sách ({wishes.length})</span>
                </button>
              </div>
            </div>

            <div className="wish-filter-menu__section">
              <span className="wish-filter-menu__label">Phạm vi</span>
              <div className="wish-filter-menu__row">
                {(
                  [
                    ["all", "Tất cả"],
                    ["mine", `Của tôi (${listQuery.data?.myActiveCount ?? 0}/${listQuery.data?.maxActiveWishes ?? 5})`],
                    ["fulfilled", "Đạt được"],
                    ["rejected", "Bị loại"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`wish-scope-tab${key === "rejected" ? " wish-scope-tab--rejected" : ""}`}
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      if (key === "rejected") setViewMode("list");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="wish-filter-menu__selects">
              <label className="wish-filter-menu__field">
                <span>Chủ đề</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as WishCategory | "ALL")}
                >
                  <option value="ALL">Mọi chủ đề</option>
                  {WISH_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.label}</option>
                  ))}
                </select>
              </label>

              <label className="wish-filter-menu__field">
                <span>Sắp xếp</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as WishSort)}
                >
                  <option value="recent">Mới treo gần đây</option>
                  <option value="popular">Nhiều lời chúc nhất</option>
                </select>
              </label>
            </div>
          </div>
        )}

        <div className="wish-dock-bar">
          <audio
            ref={audioRef}
            src="/wishing-tree/wishing-tree-bgm.mp3"
            loop
            preload="auto"
            onEnded={() => setMusicPlaying(false)}
          />
          <button
            type="button"
            className={`wish-btn wish-btn--glass wish-btn--music${musicPlaying ? " is-playing" : ""}`}
            aria-pressed={musicPlaying}
            aria-label={musicPlaying ? "Tắt nhạc nền Cây Điều Ước" : "Phát nhạc nền Cây Điều Ước"}
            title={musicPlaying ? "Tắt nhạc nền" : "Phát nhạc nền"}
            onClick={() => { void toggleMusic(); }}
          >
            {musicPlaying ? (
              <Volume2 size={15} aria-hidden="true" />
            ) : (
              <Music size={15} aria-hidden="true" />
            )}
            <span>{musicPlaying ? "Đang phát" : "Nhạc nền"}</span>
            {musicPlaying && (
              <span className="wish-music-bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </button>

          <button
            type="button"
            className={`wish-btn wish-btn--glass${filterMenuOpen ? " is-open" : ""}`}
            aria-expanded={filterMenuOpen}
            onClick={() => setFilterMenuOpen((prev) => !prev)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && <span className="wish-dock-badge">{activeFilterCount}</span>}
          </button>

          <button
            type="button"
            className="wish-btn wish-btn--primary"
            onClick={() => {
              setFilterMenuOpen(false);
              setComposeOpen(true);
            }}
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            <span>Treo điều ước</span>
          </button>
        </div>
      </div>

      {composeOpen && (
        <WishComposeModal
          userId={user?.id}
          displayName={user?.displayName}
          onClose={() => setComposeOpen(false)}
          onCreated={(wish, pinned) => {
            if (wish.rejected) {
              setFilter("rejected");
              setViewMode("list");
              notify(`Điều ước bị chuyển sang mục Bị loại: ${wish.rejectionReason ?? "Nội dung không hợp lệ."}`);
              return;
            }
            notify(
              pinned
                ? "Đã treo điều ước lên Cây Đa và dán lên phòng học! ✨"
                : "Đã treo điều ước lên Cây Đa thành công! ✨",
            );
          }}
        />
      )}

      {selectedWish && (
        <WishDetailDialog
          wish={selectedWish}
          isPinned={pinnedWish?.id === selectedWish.id}
          onClose={() => setSelectedWishId(null)}
          onBless={() => { void handleBless(selectedWish); }}
          onFulfill={() => { void handleFulfill(selectedWish); }}
          onDelete={() => { void handleDelete(selectedWish); }}
          onTogglePin={() => handleTogglePin(selectedWish)}
          busy={busy}
        />
      )}
    </main>
  );
}
