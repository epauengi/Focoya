import { useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import type { Playback } from "@/features/rooms/ambientAudio";
import { ROOM_SHOWCASE_ITEMS } from "@/data/homeData";
import { MagneticButton } from "./MagneticButton";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface HorizontalWorldsSectionProps {
  activeRoomId: string;
  audioState: Playback;
  onToggleAudio: (roomId: string) => void;
  onFocusRoomInWorkbench: (roomId: string) => void;
  onScrollToY: (top: number) => void;
}

export function HorizontalWorldsSection({
  activeRoomId,
  audioState,
  onToggleAudio,
  onFocusRoomInWorkbench,
  onScrollToY,
}: HorizontalWorldsSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [visibleIndex, setVisibleIndex] = useState(0);

  useGSAP(
    () => {
      const section = sectionRef.current;
      const viewport = viewportRef.current;
      const track = trackRef.current;
      if (!section || !viewport || !track) return;

      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const getScrollDistance = () =>
          Math.max(0, track.scrollWidth - viewport.clientWidth);

        const horizontalTween = gsap.to(track, {
          x: () => -getScrollDistance(),
          ease: "none",
          scrollTrigger: {
            id: "horizontal-worlds",
            trigger: section,
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            start: "top top",
            end: () => `+=${Math.max(900, getScrollDistance())}`,
            onUpdate: (self) => {
              const idx = Math.min(
                ROOM_SHOWCASE_ITEMS.length - 1,
                Math.round(self.progress * (ROOM_SHOWCASE_ITEMS.length - 1)),
              );
              setVisibleIndex(idx);
            },
          },
        });

        const images = gsap.utils.toArray<HTMLElement>(".fl-world-img", track);
        images.forEach((img) => {
          gsap.fromTo(
            img,
            { scale: 1.12, xPercent: -4 },
            {
              scale: 1.04,
              xPercent: 4,
              ease: "none",
              scrollTrigger: {
                containerAnimation: horizontalTween,
                trigger: img.closest(".fl-world-card"),
                start: "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        });
      });
    },
    { scope: sectionRef },
  );

  function handleMobileScroll() {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    if (ScrollTrigger.getById("horizontal-worlds")) return;

    const cards = Array.from(track.children) as HTMLElement[];
    if (cards.length === 0) return;

    const centerX = viewport.scrollLeft + viewport.clientWidth / 2;
    let closestIdx = 0;
    let closestDist = Infinity;
    cards.forEach((card, index) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(cardCenter - centerX);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = index;
      }
    });
    setVisibleIndex(closestIdx);
  }

  function scrollSnapToCard(index: number) {
    const clamped = Math.max(0, Math.min(ROOM_SHOWCASE_ITEMS.length - 1, index));
    setVisibleIndex(clamped);

    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const trigger = ScrollTrigger.getById("horizontal-worlds");
    if (trigger) {
      const targetProgress = clamped / Math.max(1, ROOM_SHOWCASE_ITEMS.length - 1);
      const targetScroll = trigger.start + (trigger.end - trigger.start) * targetProgress;
      onScrollToY(targetScroll);
      return;
    }

    const card = track.children[clamped] as HTMLElement | undefined;
    if (card) {
      viewport.scrollTo({ left: card.offsetLeft - 24, behavior: "smooth" });
    }
  }

  const audioPlaying = audioState === "playing" || audioState === "starting";
  const formattedIndex = String(visibleIndex + 1).padStart(2, "0");
  const formattedTotal = String(ROOM_SHOWCASE_ITEMS.length).padStart(2, "0");

  return (
    <section ref={sectionRef} className="fl-worlds-section" id="spaces">
      <div className="landing-shell fl-worlds-header">
        <div className="fl-worlds-title-wrap">
          <h2 className="landing-section-heading">Bốn không gian cho từng nhịp học</h2>
          <p className="landing-section-lead">
            Cuộn để dạo qua bốn bầu không khí minh họa riêng biệt và mở phòng bạn thích lên bàn học thử bên dưới.
          </p>
        </div>

        <div className="fl-worlds-meta">
          <span className="fl-worlds-counter" aria-live="polite">
            {formattedIndex} / {formattedTotal}
          </span>
          <div className="fl-worlds-nav">
            <button
              type="button"
              className="fl-worlds-arrow"
              aria-label="Xem phòng trước"
              disabled={visibleIndex === 0}
              onClick={() => scrollSnapToCard(visibleIndex - 1)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              className="fl-worlds-arrow"
              aria-label="Xem phòng tiếp theo"
              disabled={visibleIndex === ROOM_SHOWCASE_ITEMS.length - 1}
              onClick={() => scrollSnapToCard(visibleIndex + 1)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div
        ref={viewportRef}
        className="fl-worlds-viewport"
        onScroll={handleMobileScroll}
      >
        <div ref={trackRef} className="fl-worlds-track">
          {ROOM_SHOWCASE_ITEMS.map((room, index) => {
            const isRoomSelected = activeRoomId === room.id;
            const isRoomActiveAudio = audioPlaying && isRoomSelected;
            const isRoomError = audioState === "error" && isRoomSelected;
            const audioLabel = isRoomError
              ? "Không thể phát âm thanh trên trình duyệt này"
              : audioState === "starting" && isRoomSelected
                ? `Đang mở ${room.ambienceLabel.toLowerCase()}...`
                : isRoomActiveAudio
                  ? `Đang phát: ${room.ambienceLabel}`
                  : `Nghe thử ${room.ambienceLabel.toLowerCase()}`;

            return (
              <article
                key={room.id}
                className="fl-world-card"
                aria-label={`Không gian ${room.name}`}
              >
                <div className="fl-world-media" aria-hidden="true">
                  <img
                    src={room.image}
                    alt=""
                    width={1280}
                    height={720}
                    loading={index === 0 ? "eager" : "lazy"}
                    className="fl-world-img"
                    decoding="async"
                  />
                  <div className="fl-world-scrim" />
                </div>

                <div className="fl-world-top">
                  <div className="fl-world-heading-group">
                    <h3 className="fl-world-title">{room.name}</h3>
                    <p className="fl-world-subtitle">{room.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    className="landing-audio-btn"
                    aria-pressed={isRoomActiveAudio}
                    onClick={() => onToggleAudio(room.id)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {isRoomActiveAudio ? (
                        <>
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                        </>
                      ) : (
                        <>
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <line x1="22" y1="9" x2="16" y2="15" />
                          <line x1="16" y1="9" x2="22" y2="15" />
                        </>
                      )}
                    </svg>
                    <span>{audioLabel}</span>
                  </button>
                </div>

                <div className="fl-world-bottom">
                  <p className="fl-world-desc">{room.description}</p>

                  <MagneticButton
                    type="button"
                    className="fl-world-select-btn"
                    strength={0.2}
                    onClick={() => onFocusRoomInWorkbench(room.id)}
                  >
                    Mở trên bàn thử
                  </MagneticButton>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
