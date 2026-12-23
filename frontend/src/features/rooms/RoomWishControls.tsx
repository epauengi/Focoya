import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Pin, Plus, Trees, X } from "lucide-react";
import { getSession, subscribeSession } from "@/auth/session";
import { useRoomPreferences } from "./RoomsLayout";
import { readPinnedWish, subscribePinnedWish, writePinnedWish } from "../wishes/pinnedWish";
import { WishComposeModal } from "../wishes/WishComposeModal";
import { getInkStyle, getPaperStyle, type WishItem } from "../wishes/wishModel";
import { wishesQuery } from "../wishes/wishQueries";
import "../wishes/wishing-tree.css";

export function RoomPinnedWishNote({ hidden = false }: { hidden?: boolean }) {
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const pinned = useSyncExternalStore(
    subscribePinnedWish,
    () => readPinnedWish(user?.id),
    () => null,
  );

  if (hidden || !pinned || typeof document === "undefined") return null;

  const paper = getPaperStyle(pinned.paperColor);
  const ink = getInkStyle(pinned.inkColor);

  return createPortal(
    <aside
      className="focus-pinned-wish"
      aria-label="Điều ước đang dán trong phòng học"
      style={{
        backgroundColor: paper.bg,
        borderColor: paper.border,
        color: ink.hex,
      }}
    >
      <span
        className="focus-pinned-wish__pin"
        style={{ backgroundColor: paper.ribbon }}
        aria-hidden="true"
      />
      <button
        type="button"
        className="focus-pinned-wish__close"
        aria-label="Gỡ tờ điều ước khỏi màn hình"
        title="Gỡ khỏi màn hình"
        onClick={() => writePinnedWish(user?.id, null)}
      >
        <X size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>
      <span className="focus-pinned-wish__label">Điều ước của bạn</span>
      <p className="wish-handwriting focus-pinned-wish__text">{pinned.content}</p>
    </aside>,
    document.body,
  );
}

export function RoomWishControls() {
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  const { notify } = useRoomPreferences();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const pinned = useSyncExternalStore(
    subscribePinnedWish,
    () => readPinnedWish(user?.id),
    () => null,
  );

  const myWishesQuery = useQuery({
    ...wishesQuery("mine", "ALL", "recent"),
    enabled: Boolean(user?.id) && popoverOpen,
  });

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPopoverOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen]);

  function handleSelectExisting(wish: WishItem) {
    if (!user?.id) return;
    if (pinned?.id === wish.id) {
      writePinnedWish(user.id, null);
      notify("Đã gỡ điều ước khỏi màn hình phòng học.");
    } else {
      writePinnedWish(user.id, wish);
      notify("Đã dán điều ước lên màn hình phòng học! ✨");
      setPopoverOpen(false);
    }
  }

  const myWishes = myWishesQuery.data?.wishes ?? [];

  return (
    <div className="focus-wish-picker" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className="focus-tool"
        aria-expanded={popoverOpen}
        aria-controls={panelId}
        aria-label="Chọn hoặc viết điều ước dán lên phòng học"
        title="Điều ước của bạn"
        onClick={() => setPopoverOpen((v) => !v)}
      >
        <Trees size={19} strokeWidth={1.85} aria-hidden="true" />
      </button>

      {popoverOpen && (
        <section id={panelId} className="focus-wish-popover" aria-label="Điều ước của bạn">
          <div className="focus-wish-popover__head">
            <h2>Điều ước của bạn</h2>
            <Link
              to="/wishing-tree"
              className="focus-wish-popover__link"
              onClick={() => setPopoverOpen(false)}
            >
              Mở Cây Đa
            </Link>
          </div>

          <div className="focus-wish-list">
            {myWishesQuery.isPending ? (
              <p className="focus-wish-empty">Đang tải điều ước của bạn…</p>
            ) : myWishes.length === 0 ? (
              <p className="focus-wish-empty">
                Bạn chưa có điều ước nào. Viết điều ước đầu tiên để dán lên góc học tập nhé!
              </p>
            ) : (
              myWishes.map((wish) => {
                const paper = getPaperStyle(wish.paperColor);
                const ink = getInkStyle(wish.inkColor);
                const isPinned = pinned?.id === wish.id;
                return (
                  <button
                    key={wish.id}
                    type="button"
                    className={`focus-wish-option${isPinned ? " is-pinned" : ""}`}
                    style={{
                      backgroundColor: paper.bg,
                      borderColor: isPinned ? "#2563eb" : paper.border,
                      color: ink.hex,
                    }}
                    onClick={() => handleSelectExisting(wish)}
                  >
                    <span className="wish-handwriting focus-wish-option__text">{wish.content}</span>
                    <span className="focus-wish-option__badge">
                      <Pin size={11} aria-hidden="true" />
                      {isPinned ? "Đang dán" : "Dán"}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            className="focus-wish-popover__create"
            onClick={() => {
              setPopoverOpen(false);
              setComposeOpen(true);
            }}
          >
            <Plus size={15} strokeWidth={2.4} aria-hidden="true" />
            <span>Viết điều ước mới</span>
          </button>
        </section>
      )}

      {composeOpen && (
        <WishComposeModal
          userId={user?.id}
          displayName={user?.displayName}
          defaultPinToRoom
          onClose={() => setComposeOpen(false)}
          onCreated={(wish, wasPinned) => {
            if (wish.rejected) {
              notify(`Điều ước bị chuyển sang mục Bị loại: ${wish.rejectionReason ?? "Nội dung không hợp lệ."}`);
              return;
            }
            notify(
              wasPinned
                ? "Đã treo điều ước lên Cây Đa và dán lên màn hình phòng học! ✨"
                : "Đã treo điều ước lên Cây Đa thành công! ✨",
            );
          }}
        />
      )}
    </div>
  );
}
