import { useEffect, useId, useRef } from "react";
import { Award, BookOpen, Flame, Moon, Sprout, X, Zap } from "lucide-react";
import type { UnlockedBadge } from "./studySession";
import "./badge-unlock-overlay.css";

type BadgeUnlockOverlayProps = {
  badge: UnlockedBadge;
  remainingCount: number;
  unlockedTotal?: number | null;
  catalogTotal?: number | null;
  onDismiss: () => void;
  onViewBadges: () => void;
};

function renderBadgeEmblem(iconKey: string | null) {
  switch (iconKey) {
    case "sprout":
      return <Sprout size={30} strokeWidth={2} aria-hidden="true" />;
    case "book-open":
      return <BookOpen size={30} strokeWidth={2} aria-hidden="true" />;
    case "flame":
      return <Flame size={30} strokeWidth={2} aria-hidden="true" />;
    case "moon":
      return <Moon size={30} strokeWidth={2} aria-hidden="true" />;
    case "zap":
      return <Zap size={30} strokeWidth={2} aria-hidden="true" />;
    default:
      return <Award size={30} strokeWidth={2} aria-hidden="true" />;
  }
}

export function BadgeUnlockOverlay({
  badge,
  remainingCount,
  unlockedTotal,
  catalogTotal,
  onDismiss,
  onViewBadges,
}: BadgeUnlockOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [badge.id]);

  const hasMore = remainingCount > 0;
  const showProgress =
    typeof unlockedTotal === "number" &&
    unlockedTotal > 0 &&
    typeof catalogTotal === "number" &&
    catalogTotal > 0;

  return (
    <dialog
      ref={dialogRef}
      className="badge-unlock-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onDismiss();
        }
      }}
    >
      <div className="badge-unlock-card">
        <button
          type="button"
          className="badge-unlock-close"
          onClick={onDismiss}
          aria-label="Đóng thông báo huy hiệu"
        >
          <X size={18} strokeWidth={2} aria-hidden="true" />
        </button>

        <div className="badge-unlock-emblem-wrap" aria-hidden="true">
          <span className="badge-unlock-dot badge-unlock-dot--1" />
          <span className="badge-unlock-dot badge-unlock-dot--2" />
          <span className="badge-unlock-dot badge-unlock-dot--3" />
          <span className="badge-unlock-dot badge-unlock-dot--4" />
          <div className="badge-unlock-icon">{renderBadgeEmblem(badge.iconKey)}</div>
        </div>

        <span className="badge-unlock-eyebrow">
          Mở khóa huy hiệu{hasMore ? ` · Còn ${remainingCount}` : ""}
        </span>

        <h2 id={titleId} className="badge-unlock-title">
          {badge.name}
        </h2>

        <p id={descId} className="badge-unlock-desc">
          {badge.description || "Chúc mừng bạn đã đạt được cột mốc học tập mới!"}
        </p>

        {showProgress && (
          <p className="badge-unlock-progress">
            Đã mở khóa {unlockedTotal} / {catalogTotal} huy hiệu
          </p>
        )}

        <div className="badge-unlock-actions">
          <button
            type="button"
            className="badge-unlock-btn badge-unlock-btn--primary"
            onClick={onDismiss}
          >
            {hasMore ? "Huy hiệu tiếp theo" : "Tiếp tục học"}
          </button>
          <button
            type="button"
            className="badge-unlock-btn badge-unlock-btn--secondary"
            onClick={onViewBadges}
          >
            Xem huy hiệu
          </button>
        </div>
      </div>
    </dialog>
  );
}
