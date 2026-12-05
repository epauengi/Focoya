import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { FocoyaLogo } from "./FocoyaLogo";

interface EntryCurtainProps {
  onRevealStart?: () => void;
}

const CURTAIN_SEEN_KEY = "focoya:landing:curtain-seen";

function shouldSkipCurtainInitially(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  try {
    return sessionStorage.getItem(CURTAIN_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function EntryCurtain({ onRevealStart }: EntryCurtainProps) {
  const curtainRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const liftedRef = useRef(false);
  const [dismissed, setDismissed] = useState(shouldSkipCurtainInitially);

  const liftCurtain = useCallback(
    (immediate = false) => {
      if (liftedRef.current) return;
      liftedRef.current = true;
      try {
        sessionStorage.setItem(CURTAIN_SEEN_KEY, "1");
      } catch {
        // Ignore private browsing sessionStorage restrictions.
      }
      onRevealStart?.();

      const curtain = curtainRef.current;
      if (!curtain || immediate) {
        setDismissed(true);
        return;
      }

      gsap.to(curtain, {
        yPercent: -100,
        duration: 0.42,
        ease: "power4.inOut",
        onComplete: () => {
          setDismissed(true);
        },
      });
    },
    [onRevealStart],
  );

  useEffect(() => {
    if (dismissed) {
      onRevealStart?.();
      return;
    }

    const line = lineRef.current;
    if (!line) {
      liftCurtain(true);
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        line,
        { scaleX: 0 },
        { scaleX: 1, duration: 0.2, ease: "power2.out" },
      );
    }, curtainRef);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === " ") {
        liftCurtain(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const minDelay = new Promise<void>((resolve) => window.setTimeout(resolve, 120));
    const maxCap = new Promise<void>((resolve) => window.setTimeout(resolve, 260));
    const fontsReady = document.fonts?.ready ?? Promise.resolve();

    void Promise.race([Promise.all([minDelay, fontsReady]), maxCap]).then(() => {
      liftCurtain(false);
    });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      ctx.revert();
    };
  }, [dismissed, liftCurtain, onRevealStart]);

  if (dismissed) return null;

  return (
    <div
      ref={curtainRef}
      className="fl-curtain"
      aria-hidden="true"
      onClick={() => liftCurtain(false)}
    >
      <div className="fl-curtain-inner">
        <FocoyaLogo />
        <div ref={lineRef} className="fl-curtain-line" />
      </div>
    </div>
  );
}
