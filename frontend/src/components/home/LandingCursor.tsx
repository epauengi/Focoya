import { useEffect, useRef } from "react";
import gsap from "gsap";

export function LandingCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    if (!cursor) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    const xTo = gsap.quickTo(cursor, "x", { duration: 0.24, ease: "power3.out" });
    const yTo = gsap.quickTo(cursor, "y", { duration: 0.24, ease: "power3.out" });

    let visible = false;

    function onPointerMove(event: PointerEvent) {
      if (!cursor) return;
      const target = event.target as HTMLElement | null;
      const isTextInput = Boolean(target?.closest("input, textarea, select"));

      if (isTextInput) {
        if (visible) {
          visible = false;
          gsap.to(cursor, { autoAlpha: 0, duration: 0.14, overwrite: "auto" });
        }
        return;
      }

      if (!visible) {
        visible = true;
        gsap.to(cursor, { autoAlpha: 1, duration: 0.18, overwrite: "auto" });
      }
      xTo(event.clientX);
      yTo(event.clientY);

      const isInteractive = Boolean(
        target?.closest("a, button, summary, [role='tab'], [data-cursor='active']"),
      );
      cursor.classList.toggle("fl-cursor--active", isInteractive);
    }

    function onPointerLeave() {
      visible = false;
      if (cursor) {
        gsap.to(cursor, { autoAlpha: 0, duration: 0.18, overwrite: "auto" });
      }
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
    };
  }, []);

  return <div ref={cursorRef} className="fl-cursor" aria-hidden="true" />;
}
