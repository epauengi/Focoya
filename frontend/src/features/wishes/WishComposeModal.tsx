import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, EyeOff, Pin, Sparkles, X } from "lucide-react";
import {
  getInkStyle,
  getPaperStyle,
  WISH_CATEGORIES,
  WISH_INK_PALETTE,
  WISH_PAPER_PALETTE,
  type WishCategory,
  type WishInkColor,
  type WishItem,
  type WishPaperColor,
} from "./wishModel";
import { createWishMutation } from "./wishQueries";
import { writePinnedWish } from "./pinnedWish";
import "./wishing-tree.css";

type WishComposeModalProps = {
  userId?: string;
  displayName?: string;
  defaultPinToRoom?: boolean;
  onClose: () => void;
  onCreated?: (wish: WishItem, pinnedToRoom: boolean) => void;
};

export function WishComposeModal({
  userId,
  displayName = "Bạn",
  defaultPinToRoom = false,
  onClose,
  onCreated,
}: WishComposeModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();

  const [content, setContent] = useState("");
  const [category, setCategory] = useState<WishCategory>("EXAM");
  const [paperColor, setPaperColor] = useState<WishPaperColor>("cream");
  const [inkColor, setInkColor] = useState<WishInkColor>("ink");
  const [anonymous, setAnonymous] = useState(false);
  const [pinToRoom, setPinToRoom] = useState(defaultPinToRoom);
  const [error, setError] = useState("");

  const createMut = useMutation(createWishMutation(userId));

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);

  const paper = getPaperStyle(paperColor);
  const ink = getInkStyle(inkColor);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = content.trim();
    if (trimmed.length < 2) {
      setError("Hãy viết điều ước ngắn gọn (ít nhất 2 ký tự).");
      return;
    }
    setError("");
    try {
      const created = await createMut.mutateAsync({
        content: trimmed,
        category,
        paperColor,
        inkColor,
        anonymous,
      });
      const willPin = pinToRoom && !created.rejected;
      if (willPin && userId) {
        writePinnedWish(userId, created);
      }
      onCreated?.(created, willPin);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chưa thể treo điều ước lúc này.");
    }
  }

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
      <div className="wish-compose-card">
        <div className="wish-compose-head">
          <div>
            <h2 id={titleId}>Viết thẻ điều ước</h2>
            <p>Treo lên Cây Đa Focoya và giữ động lực cho mỗi phiên học.</p>
          </div>
          <button type="button" className="wish-icon-close" onClick={onClose} aria-label="Đóng">
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Live handwritten note preview */}
        <div
          className="wish-live-preview"
          style={{
            backgroundColor: paper.bg,
            borderColor: paper.border,
            color: ink.hex,
          }}
        >
          <span className="wish-live-preview__ribbon" style={{ backgroundColor: paper.ribbon }} aria-hidden="true" />
          <p className="wish-handwriting wish-live-preview__text">
            {content.trim() || "Ước kỳ này qua hết các môn và luôn giữ nhịp học đều đặn…"}
          </p>
          <span className="wish-live-preview__author">
            — {anonymous ? "Một bạn học ẩn danh" : displayName}
          </span>
        </div>

        <form className="wish-compose-form" onSubmit={(e) => { void handleSubmit(e); }} noValidate>
          <div className="wish-field">
            <div className="wish-field__label-row">
              <label htmlFor={textId}>Nội dung điều ước</label>
              <span>{content.length}/140</span>
            </div>
            <textarea
              id={textId}
              rows={3}
              maxLength={140}
              placeholder="Ví dụ: Đạt A+ đồ án SE347 và giữ chuỗi học 14 ngày liên tiếp…"
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (error) setError("");
              }}
              required
            />
          </div>

          <div className="wish-field">
            <span className="wish-field__label">Chủ đề</span>
            <div className="wish-chip-row" role="group" aria-label="Chủ đề điều ước">
              {WISH_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="wish-chip"
                  aria-pressed={category === cat.id}
                  onClick={() => setCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="wish-color-row">
            <div className="wish-field">
              <span className="wish-field__label">Màu giấy note</span>
              <div className="wish-swatches" role="group" aria-label="Chọn màu giấy note">
                {WISH_PAPER_PALETTE.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="wish-swatch"
                    style={{ backgroundColor: option.bg, borderColor: option.border }}
                    aria-pressed={paperColor === option.id}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => setPaperColor(option.id)}
                  >
                    {paperColor === option.id && <Check size={14} color="#151b29" strokeWidth={2.6} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="wish-field">
              <span className="wish-field__label">Màu mực chữ</span>
              <div className="wish-swatches" role="group" aria-label="Chọn màu chữ viết">
                {WISH_INK_PALETTE.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="wish-swatch wish-swatch--ink"
                    style={{ backgroundColor: option.hex }}
                    aria-pressed={inkColor === option.id}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => setInkColor(option.id)}
                  >
                    {inkColor === option.id && <Check size={14} color="#ffffff" strokeWidth={2.6} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="wish-toggles">
            <label className="wish-toggle">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />
              <EyeOff size={15} aria-hidden="true" />
              <span>Treo ẩn danh (ẩn tên &amp; avatar của bạn)</span>
            </label>

            <label className="wish-toggle">
              <input
                type="checkbox"
                checked={pinToRoom}
                onChange={(e) => setPinToRoom(e.target.checked)}
              />
              <Pin size={15} aria-hidden="true" />
              <span>Dán tờ note này lên màn hình phòng học</span>
            </label>
          </div>

          {error && <p className="wish-error" role="alert">{error}</p>}

          <div className="wish-compose-actions">
            <button type="button" className="wish-btn wish-btn--ghost" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="wish-btn wish-btn--primary" disabled={createMut.isPending}>
              <Sparkles size={15} aria-hidden="true" />
              <span>{createMut.isPending ? "Đang treo…" : "Treo điều ước"}</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
