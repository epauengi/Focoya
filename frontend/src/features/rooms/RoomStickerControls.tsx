import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Smile } from "lucide-react";
import { useRoomReactions } from "./RoomPresence";
import "./room-stickers.css";

export type RoomStickerOption = {
  id: string;
  label: string;
  src: string;
};

export const ROOM_STICKERS: readonly RoomStickerOption[] = [
  { id: "bread-smart", label: "Bánh mỳ giỏi mọi môn", src: "/stickers/bread-smart.png" },
  { id: "pass-charm", label: "Bùa qua môn", src: "/stickers/pass-charm.png" },
  { id: "a-plus", label: "Điểm A+", src: "/stickers/a-plus.png" },
  { id: "lucky-clover", label: "Cỏ 4 lá may mắn", src: "/stickers/lucky-clover.png" },
  { id: "zen-monk", label: "Tịnh tâm gõ mõ", src: "/stickers/zen-monk.png" },
  { id: "angry-study", label: "Quyết tâm học bài", src: "/stickers/angry-study.png" },
  { id: "loopy-stress", label: "Căng thẳng quá", src: "/stickers/loopy-stress.png" },
  { id: "study-for-me", label: "Học giùm tui cái", src: "/stickers/study-for-me.png" },
];

const STICKER_BY_ID = new Map(ROOM_STICKERS.map((s) => [s.id, s]));

export function RoomStickerStage({ hidden = false }: { hidden?: boolean }) {
  const { reactions } = useRoomReactions();
  if (hidden || reactions.length === 0 || typeof document === "undefined") return null;

  return createPortal(
    <div className="focus-sticker-stage" aria-hidden="true">
      {reactions.map((item) => {
        const sticker = STICKER_BY_ID.get(item.stickerId);
        if (!sticker) return null;
        return (
          <div
            key={item.id}
            className="focus-floating-sticker"
            style={
              {
                "--sticker-left": `${item.lanePercent}%`,
                "--sticker-tilt": `${item.tiltDeg}deg`,
              } as CSSProperties
            }
          >
            <img src={sticker.src} alt="" className="focus-floating-sticker__img" />
            <span className="focus-floating-sticker__sender">{item.displayName}</span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

export function RoomStickerControls() {
  const { ready, sendReaction } = useRoomReactions();
  const [open, setOpen] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => () => {
    if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
  }, []);

  function handleSend(stickerId: string) {
    if (!ready || coolingDown) return;
    if (sendReaction(stickerId)) {
      setCoolingDown(true);
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
      cooldownTimer.current = setTimeout(() => setCoolingDown(false), 1000);
    }
  }

  return (
    <div className="focus-sticker-picker" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className="focus-tool"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Thả sticker trong phòng"
        title="Thả sticker"
        onClick={() => setOpen((v) => !v)}
      >
        <Smile size={19} strokeWidth={1.85} aria-hidden="true" />
      </button>

      {open && (
        <section id={panelId} className="focus-sticker-popover" aria-label="Chọn sticker để thả trong phòng">
          <div className="focus-sticker-popover__head">
            <h2>Thả sticker</h2>
            <span>{ready ? "Hiện nổi cho cả phòng" : "Đang kết nối phòng…"}</span>
          </div>
          <div className="focus-sticker-grid">
            {ROOM_STICKERS.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                className="focus-sticker-option"
                disabled={!ready || coolingDown}
                title={sticker.label}
                aria-label={`Thả sticker ${sticker.label}`}
                onClick={() => handleSend(sticker.id)}
              >
                <img src={sticker.src} alt="" loading="lazy" />
                <span>{sticker.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
