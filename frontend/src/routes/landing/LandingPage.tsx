import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { Link, useNavigate } from "react-router";
import Lenis from "lenis";
import { getSession, subscribeSession } from "@/auth/session";
import { useBackendReadiness } from "@/api/useBackendReadiness";
import { FocoyaMark } from "@/components/home/FocoyaLogo";
import {
  createAmbientAudio,
  DEFAULT_AMBIENT_VOLUME,
  type AmbientPreset,
  type Playback,
} from "@/features/rooms/ambientAudio";
import "@/styles/landing.css";
import {
  LANDING_COPY,
  MARQUEE_SPACES,
  PREVIEW_ROOMS,
  SERVICE_CARD_META,
  type LandingLang,
  type MarqueeSpaceItem,
  type PreviewRoomId,
} from "./landingContent";
import { FocoyaHeroVisual } from "./FocoyaHeroVisual";
import { FocoyaRoomPreview } from "./FocoyaRoomPreview";
import { FocoyaServiceIcon } from "./FocoyaServiceIcon";

const TITLE_STEPS = [13, 63, 69, 66, 57, 47, 40, 32, 26, 22, 17, 13, 10, 7, 5, 3, 1];
const CARD_STEPS = [87, 71, 61, 51, 42, 34, 28, 21, 17, 13, 9, 6, 5, 2, 1];

function buildNormalizedProgress(steps: number[]): number[] {
  const total = steps.reduce((sum, step) => sum + step, 0);
  const progress = [0];
  let acc = 0;
  for (const step of steps) {
    acc += step;
    progress.push(acc / total);
  }
  return progress;
}

const TITLE_PROGRESS = buildNormalizedProgress(TITLE_STEPS);
const CARD_PROGRESS = buildNormalizedProgress(CARD_STEPS);

function computeUnit(): number {
  const w = document.documentElement.clientWidth || window.innerWidth;
  return w > 820 ? w / 1440 : Math.min(w / 390, 1.5);
}

function ArrowSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}

function ChevronSvg() {
  return (
    <svg
      className="nw-chevron"
      viewBox="0 0 10 10"
      fill="none"
      stroke="#ffffff"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3.5l3 3 3-3" />
    </svg>
  );
}

function LayersIconSvg() {
  return (
    <svg
      className="nw-layers-icon"
      viewBox="0 0 75 80"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nw-slab-bottom" x1="2" y1="44" x2="73" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#f2cf66" />
        </linearGradient>
        <linearGradient id="nw-slab-middle" x1="2" y1="28" x2="73" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="nw-slab-top" x1="2" y1="8" x2="73" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="100%" stopColor="#60a5fa" />
        </linearGradient>
      </defs>

      {/* Bottom slab (warm gold) */}
      <path d="M2 58 L37.5 72 L73 58 L73 63 L37.5 77 L2 63 Z" fill="#dfb84d" />
      <polygon points="37.5,44 73,58 37.5,72 2,58" fill="url(#nw-slab-bottom)" />

      {/* Middle slab (Focoya royal blue) */}
      <path d="M2 42 L37.5 56 L73 42 L73 47 L37.5 61 L2 47 Z" fill="#1e40af" />
      <polygon points="37.5,28 73,42 37.5,56 2,42" fill="url(#nw-slab-middle)" />

      {/* Top slab (Focoya bright sky) */}
      <path d="M2 22 L37.5 36 L73 22 L73 27 L37.5 41 L2 27 Z" fill="#3b82f6" />
      <polygon points="37.5,8 73,22 37.5,36 2,22" fill="url(#nw-slab-top)" />
    </svg>
  );
}

function SpaceMarkSvg({ id }: { id: MarqueeSpaceItem["id"] }) {
  switch (id) {
    case "rainy":
      return (
        <svg className="nw-marquee-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M13 26h17.5a6.5 6.5 0 0 0 .8-12.95 8.5 8.5 0 0 0-16.4-1.7A5.5 5.5 0 0 0 13 26Z"
            fill="#DBEAFE"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 31.5l-2 5.5M22.5 31.5l-2 5.5M29.5 31.5l-2 5.5"
            stroke="#60A5FA"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "library":
      return (
        <svg className="nw-marquee-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M31.5 11.5a4.8 4.8 0 0 1-5.8-5.8 5.2 5.2 0 1 0 5.8 5.8Z"
            fill="#FDE68A"
            stroke="#D97706"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M22 20.5c-3.2-2.2-7.5-3-12-2.5v15c4.5-.5 8.8.3 12 2.5 3.2-2.2 7.5-3 12-2.5V18c-4.5-.5-8.8.3-12 2.5Z"
            fill="#DBEAFE"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M22 20.5v15"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "autumn":
      return (
        <svg className="nw-marquee-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M32.5 10.5C22.5 10 14 14.5 12.5 23.5c-.9 5.3 2.5 9.8 7.5 10 9.5.4 13.5-8.5 12.5-23Z"
            fill="#FEF3C7"
            stroke="#D97706"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 35.5c4.2-4.5 9.8-10.5 17-19M20 26.5l5.5.5M18 22.5l1-4.5"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "sunset":
      return (
        <svg className="nw-marquee-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M13 24.5a9 9 0 0 1 18 0"
            fill="#FDE68A"
            stroke="#D97706"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 27.5c3.5 0 3.5-2.2 7-2.2s3.5 2.2 7 2.2 3.5-2.2 7-2.2 3.5 2.2 6 2.2"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 33.5c3.2 0 3.2-2 6.5-2s3.2 2 6.5 2 3.2-2 6.5-2 3.2 2 5.5 2"
            stroke="#60A5FA"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "private":
      return (
        <svg className="nw-marquee-mark" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path
            d="M15.5 19.5v-4a6.5 6.5 0 0 1 13 0v4"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="11"
            y="19.5"
            width="22"
            height="16.5"
            rx="4.5"
            fill="#DBEAFE"
            stroke="#1D4ED8"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="26.5" r="2.2" fill="#D97706" />
          <path
            d="M22 28.7v3"
            stroke="#D97706"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function LandingPage() {
  useBackendReadiness();
  const navigate = useNavigate();
  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";

  const [lang, setLang] = useState<LandingLang>("vi");
  const [audioState, setAudioState] = useState<Playback>("paused");
  const [activePreset, setActivePreset] = useState<AmbientPreset>("rain");
  const [activeRoomId, setActiveRoomId] = useState<PreviewRoomId>("rainy");
  const [openCardIdx, setOpenCardIdx] = useState<number | null>(null);
  const audioRef = useRef<ReturnType<typeof createAmbientAudio> | null>(null);

  const partnersPanelRef = useRef<HTMLElement>(null);
  const partnersHeadRef = useRef<HTMLDivElement>(null);
  const partnersPRef = useRef<HTMLParagraphElement>(null);
  const partnersLinkRef = useRef<HTMLAnchorElement>(null);
  const marqueeTrackRef = useRef<HTMLDivElement>(null);
  const marqueePausedRef = useRef(false);

  const servicesPanelRef = useRef<HTMLElement>(null);
  const servicesHeadRef = useRef<HTMLDivElement>(null);
  const servicesPRef = useRef<HTMLParagraphElement>(null);
  const servicesLinkRef = useRef<HTMLAnchorElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([null, null, null]);

  const lenisRef = useRef<Lenis | null>(null);
  const copy = LANDING_COPY[lang];

  useEffect(() => {
    const controller = createAmbientAudio((state) => {
      setAudioState(state);
    });
    controller.setVolume(DEFAULT_AMBIENT_VOLUME, false);
    audioRef.current = controller;

    return () => {
      controller.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    html.classList.add("nw-landing");
    body.classList.add("nw-landing");
    if (!reduced) {
      html.classList.add("anim");
    }

    const syncUnit = () => {
      html.style.setProperty("--u", `${computeUnit()}px`);
    };

    syncUnit();
    window.addEventListener("resize", syncUnit);

    return () => {
      window.removeEventListener("resize", syncUnit);
      html.classList.remove("nw-landing", "anim");
      body.classList.remove("nw-landing");
      html.style.removeProperty("--u");
    };
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      return;
    }

    const lenis = new Lenis({
      lerp: 0.067,
      wheelMultiplier: 1,
      smoothWheel: true,
      autoRaf: false,
    });
    lenisRef.current = lenis;

    const timers: number[] = [];
    let partnersTriggered = false;
    let servicesTriggered = false;
    const cardTriggered = [false, false, false];
    let marqueeOffset = 0;
    let marqueeSpeed = 1;
    let lastTime = performance.now();
    let rafId = 0;

    const animatePanelTitle = (
      headEl: HTMLElement | null,
      pEl: HTMLElement | null,
      linkEl: HTMLElement | null,
    ) => {
      if (!headEl || headEl.classList.contains("in")) return;
      const u = computeUnit();
      const startX = -491 * u;
      headEl.classList.add("in");
      headEl.animate(
        TITLE_PROGRESS.map((p) => ({
          transform: `translateX(${(startX * (1 - p)).toFixed(2)}px)`,
        })),
        { duration: 530, easing: "linear", fill: "backwards" },
      );

      if (pEl) {
        pEl.classList.add("in");
        pEl.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 650,
          delay: 330,
          easing: "linear",
          fill: "both",
        });
      }

      if (linkEl) {
        linkEl.classList.add("in");
        linkEl.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 650,
          delay: 450,
          easing: "linear",
          fill: "both",
        });
      }
    };

    const animateCardRise = (index: number, isMobile: boolean) => {
      if (cardTriggered[index]) return;
      const cardEl = cardRefs.current[index];
      if (!cardEl) return;
      cardTriggered[index] = true;
      const u = computeUnit();
      const startY = (isMobile ? 537.6 : 448) * u;
      cardEl.classList.add("in");
      cardEl.animate(
        CARD_PROGRESS.map((p) => ({
          transform: `translateY(${(startY * (1 - p)).toFixed(2)}px)`,
        })),
        { duration: 550, easing: "linear", fill: "backwards" },
      );
    };

    const schedule = (fn: () => void, delayMs: number) => {
      const id = window.setTimeout(fn, delayMs);
      timers.push(id);
    };

    const checkEntrances = () => {
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const isMobile = vw <= 820;

      if (!partnersTriggered && partnersPanelRef.current) {
        const top = partnersPanelRef.current.getBoundingClientRect().top;
        if (top <= vh * (isMobile ? 0.6 : 0.25)) {
          partnersTriggered = true;
          animatePanelTitle(
            partnersHeadRef.current,
            partnersPRef.current,
            partnersLinkRef.current,
          );
        }
      }

      if (!isMobile) {
        if (!servicesTriggered && servicesPanelRef.current) {
          const top = servicesPanelRef.current.getBoundingClientRect().top;
          if (top <= vh * 0.25) {
            servicesTriggered = true;
            animateCardRise(0, false);
            schedule(() => {
              animatePanelTitle(
                servicesHeadRef.current,
                servicesPRef.current,
                servicesLinkRef.current,
              );
            }, 270);
            schedule(() => animateCardRise(1, false), 333);
            schedule(() => animateCardRise(2, false), 667);
          }
        }
      } else {
        if (!servicesTriggered && servicesPanelRef.current) {
          const top = servicesPanelRef.current.getBoundingClientRect().top;
          if (top <= vh * 0.6) {
            servicesTriggered = true;
            animatePanelTitle(
              servicesHeadRef.current,
              servicesPRef.current,
              servicesLinkRef.current,
            );
          }
        }
        for (let i = 0; i < 3; i++) {
          if (!cardTriggered[i] && cardRefs.current[i]) {
            const top = cardRefs.current[i]!.getBoundingClientRect().top;
            if (top <= vh * 0.92) {
              animateCardRise(i, true);
            }
          }
        }
      }
    };

    const tickFrame = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
      lastTime = now;

      lenis.raf(now);

      const track = marqueeTrackRef.current;
      if (track) {
        const u = computeUnit();
        const children = track.children;
        if (children.length >= MARQUEE_SPACES.length) {
          const cardEl = children[0] as HTMLElement;
          const style = window.getComputedStyle(track);
          const gap = parseFloat(style.columnGap || style.gap || "0") || 0;
          const setWidth = (cardEl.offsetWidth + gap) * MARQUEE_SPACES.length;
          if (setWidth > 0) {
            const targetSpeed = marqueePausedRef.current ? 0 : 1;
            marqueeSpeed += (targetSpeed - marqueeSpeed) * Math.min(1, dt * 8);
            marqueeOffset -= 90 * u * dt * marqueeSpeed;
            while (marqueeOffset <= -setWidth) {
              marqueeOffset += setWidth;
            }
            track.style.transform = `translate3d(${marqueeOffset.toFixed(2)}px, 0, 0)`;
          }
        }
      }

      checkEntrances();

      rafId = window.requestAnimationFrame(tickFrame);
    };

    checkEntrances();
    rafId = window.requestAnimationFrame(tickFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const scrollToTarget = useCallback((targetHash: string) => {
    const lenis = lenisRef.current;
    if (targetHash === "#top") {
      if (lenis) {
        lenis.scrollTo(0);
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }
    const targetEl = document.getElementById(targetHash.slice(1));
    if (!targetEl) return;
    if (lenis) {
      lenis.scrollTo(targetEl, { offset: -10 });
    } else {
      const top = targetEl.getBoundingClientRect().top + window.scrollY - 10;
      window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    }
  }, []);

  const scrollToAnchor = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, targetHash: string) => {
      event.preventDefault();
      scrollToTarget(targetHash);
    },
    [scrollToTarget],
  );

  const handleCardClick = useCallback(
    (index: number, event: MouseEvent<HTMLElement>) => {
      const isTouch = window.matchMedia("(hover: none)").matches;
      const clickedLink = (event.target as HTMLElement).closest("a");
      if (isTouch) {
        if (openCardIdx !== index) {
          if (clickedLink) {
            event.preventDefault();
          }
          setOpenCardIdx(index);
          return;
        }
        if (!clickedLink) {
          setOpenCardIdx(null);
        }
        return;
      }

      if (!clickedLink) {
        const meta = SERVICE_CARD_META[index];
        navigate(isAuthenticated ? meta.routeAuth : meta.routeGuest);
      }
    },
    [isAuthenticated, navigate, openCardIdx],
  );

  const handleCardKeyDown = useCallback(
    (index: number, event: KeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setOpenCardIdx((prev) => (prev === index ? null : index));
      }
    },
    [],
  );

  const isAudioActive = audioState === "playing" || audioState === "starting";
  const heroRainOn = isAudioActive && activePreset === "rain";

  const handleTurnRainOn = useCallback(() => {
    const controller = audioRef.current;
    if (!controller) return;
    setActivePreset("rain");
    if (audioState === "playing") {
      controller.setPreset("rain");
    } else if (!isAudioActive) {
      void controller.play("rain");
    }
  }, [audioState, isAudioActive]);

  const handleTurnRainOff = useCallback(() => {
    if (!isAudioActive && audioState !== "error") return;
    audioRef.current?.pause();
  }, [audioState, isAudioActive]);

  const handleSelectPreviewRoom = useCallback(
    (roomId: PreviewRoomId) => {
      setActiveRoomId(roomId);
      const room = PREVIEW_ROOMS.find((item) => item.id === roomId);
      if (!room) return;
      setActivePreset(room.preset);
      if (audioState === "playing") {
        audioRef.current?.setPreset(room.preset);
      }
    },
    [audioState],
  );

  const handleToggleRoomAudio = useCallback(
    (preset: AmbientPreset) => {
      const controller = audioRef.current;
      if (!controller) return;
      if (isAudioActive && activePreset === preset) {
        controller.pause();
        return;
      }
      setActivePreset(preset);
      if (audioState === "playing") {
        controller.setPreset(preset);
      } else if (!isAudioActive) {
        void controller.play(preset);
      }
    },
    [activePreset, audioState, isAudioActive],
  );

  const handleMarqueeSelect = useCallback(
    (space: MarqueeSpaceItem) => {
      if (space.action.type === "preview") {
        handleSelectPreviewRoom(space.action.roomId);
        scrollToTarget("#preview");
        return;
      }
      navigate(isAuthenticated ? space.action.toAuth : space.action.toGuest);
    },
    [handleSelectPreviewRoom, isAuthenticated, navigate, scrollToTarget],
  );

  const primaryCtaRoute = isAuthenticated ? "/rooms" : "/register";
  const headerCtaRoute = isAuthenticated ? "/rooms" : "/login";
  const primaryCtaLabel = isAuthenticated ? copy.ctaPillAuth : copy.ctaPillGuest;
  const heroActionLabel = isAuthenticated ? copy.heroActionAuth : copy.heroActionGuest;
  const partnersActionRoute = isAuthenticated ? "/rooms" : "/register";
  const partnersActionLabel = isAuthenticated ? copy.partnersLinkAuth : copy.partnersLinkGuest;
  const servicesActionRoute = isAuthenticated ? "/rooms" : "/register";
  const servicesActionLabel = isAuthenticated ? copy.servicesLinkAuth : copy.servicesLinkGuest;

  return (
    <div className="nw-page">
      <a href="#main-content" className="nw-skip-link">
        {copy.skipToContent}
      </a>

      {/* Section 1: Hero */}
      <header className="nw-hero" id="top">
        <div className="nw-stage">
          <div className="nw-hero-media" aria-hidden="true">
            <FocoyaHeroVisual deepFocus={heroRainOn} />
          </div>

          <div className="nw-copy">
            <h1 className="nw-h1" aria-label={copy.heroAriaLabel}>
              <span>{copy.heroLine1}</span>
              <span className="nw-h1-line2">
                <LayersIconSvg />
                <span>{copy.heroLine2}</span>
              </span>
            </h1>

            <Link to={primaryCtaRoute} className="nw-contact-row">
              <span className="nw-circle-arrow nw-circle-arrow--brand">
                <ArrowSvg />
              </span>
              <span>{heroActionLabel}</span>
            </Link>

            <div className="nw-full-rule" aria-hidden="true" />

            <p className="nw-hero-p">{copy.heroParagraph}</p>
          </div>
        </div>

        {/* Unified vector cutout bezel (eliminates subpixel seams between tabs and fillets) */}
        <div className="nw-hero-frame-layer" aria-hidden="true">
          <svg
            className="nw-hero-frame-svg"
            viewBox="0 0 1347 774"
            preserveAspectRatio="none"
          >
            <path
              fill="var(--frame)"
              fillRule="evenodd"
              d="M-4 -4H1351V778H-4ZM282 0H972A32 32 0 0 1 1004 32V46A40 40 0 0 0 1044 86H1315A32 32 0 0 1 1347 118V740A34 34 0 0 1 1313 774H346A32 32 0 0 1 314 742A28 28 0 0 0 286 714H32A32 32 0 0 1 0 682V122A32 32 0 0 1 32 90H210A40 40 0 0 0 250 50V32A32 32 0 0 1 282 0Z"
            />
          </svg>
        </div>

        <a
          href="#top"
          className="nw-logo"
          onClick={(event) => scrollToAnchor(event, "#top")}
        >
          <span className="nw-logo-mark">
            <FocoyaMark />
          </span>
          <span>Focoya</span>
        </a>

        <nav className="nw-nav-pill" aria-label="Main">
          {copy.nav.map((item) => {
            if (item.type === "anchor") {
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(event) => scrollToAnchor(event, item.href)}
                >
                  {item.label}
                </a>
              );
            }
            if (item.type === "route") {
              return (
                <Link key={item.to} to={item.to}>
                  {item.label}
                </Link>
              );
            }
            const label = isAuthenticated ? item.labelAuth : item.labelGuest;
            const to = isAuthenticated ? item.toAuth : item.toGuest;
            return (
              <Link key={to} to={to}>
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="nw-right-actions">
          <button
            type="button"
            className="nw-pill nw-pill--lang"
            aria-label={copy.langToggleAria}
            onClick={() => setLang((prev) => (prev === "vi" ? "en" : "vi"))}
          >
            <span>{copy.langLabel}</span>
            <ChevronSvg />
          </button>

          <Link to={headerCtaRoute} className="nw-pill nw-pill--connect">
            <span className="nw-circle-arrow nw-circle-arrow--white">
              <ArrowSvg />
            </span>
            <span>{primaryCtaLabel}</span>
          </Link>
        </div>

        <div
          className="nw-mode"
          title={audioState === "error" ? copy.audioErrorLabel : undefined}
        >
          <span className="nw-mode-label">
            {heroRainOn ? <span className="nw-mode-dot" aria-hidden="true" /> : null}
            <span>{copy.modeLabel}</span>
          </span>
          <div className="nw-mode-group" role="group" aria-label={copy.modeLabel}>
            <button
              type="button"
              className="nw-mode-btn"
              aria-pressed={heroRainOn}
              onClick={handleTurnRainOn}
            >
              {copy.modeOn}
            </button>
            <button
              type="button"
              className="nw-mode-btn"
              aria-pressed={!heroRainOn}
              onClick={handleTurnRainOff}
            >
              {copy.modeOff}
            </button>
          </div>
          <span className="nw-sr-only" aria-live="polite">
            {audioState === "error" ? copy.audioErrorLabel : ""}
          </span>
        </div>
      </header>

      <main id="main-content">
        {/* Section 2: Study Spaces Marquee */}
        <section ref={partnersPanelRef} className="nw-panel nw-partners" id="partners">
          <div ref={partnersHeadRef} className="nw-panel-head">
            <h2 className="nw-h2">{copy.partnersTitle}</h2>
          </div>
          <div className="nw-hairline" aria-hidden="true" />
          <p ref={partnersPRef} className="nw-panel-p">
            {copy.partnersParagraph}
          </p>
          <Link
            ref={partnersLinkRef}
            to={partnersActionRoute}
            id="contact"
            className="nw-panel-link"
          >
            <span className="nw-circle-arrow nw-circle-arrow--brand">
              <ArrowSvg />
            </span>
            <span>{partnersActionLabel}</span>
          </Link>

          <div
            className="nw-marquee"
            onMouseEnter={() => {
              marqueePausedRef.current = true;
            }}
            onMouseLeave={() => {
              marqueePausedRef.current = false;
            }}
            onFocus={() => {
              marqueePausedRef.current = true;
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                marqueePausedRef.current = false;
              }
            }}
          >
            <div ref={marqueeTrackRef} className="nw-marquee-track">
              {MARQUEE_SPACES.map((space) => (
                <button
                  key={`main-${space.id}`}
                  type="button"
                  className="nw-marquee-card nw-marquee-card--btn"
                  onClick={() => handleMarqueeSelect(space)}
                >
                  <span className="nw-marquee-badge">
                    <SpaceMarkSvg id={space.id} />
                  </span>
                  <span className="nw-marquee-text">
                    <span className="nw-marquee-word">{space.title[lang]}</span>
                    <span className="nw-marquee-sub">{space.subtitle[lang]}</span>
                  </span>
                </button>
              ))}
              {[0, 1, 2].map((cloneIdx) =>
                MARQUEE_SPACES.map((space) => (
                  <div
                    key={`clone-${cloneIdx}-${space.id}`}
                    className="nw-marquee-card nw-marquee-card--btn"
                    aria-hidden="true"
                    onClick={() => handleMarqueeSelect(space)}
                  >
                    <span className="nw-marquee-badge">
                      <SpaceMarkSvg id={space.id} />
                    </span>
                    <span className="nw-marquee-text">
                      <span className="nw-marquee-word">{space.title[lang]}</span>
                      <span className="nw-marquee-sub">{space.subtitle[lang]}</span>
                    </span>
                  </div>
                )),
              )}
            </div>
          </div>
        </section>

        {/* Section 3: Services / Features */}
        <section ref={servicesPanelRef} className="nw-panel nw-services" id="services">
          <div ref={servicesHeadRef} className="nw-panel-head">
            <h2 className="nw-h2">{copy.servicesTitle}</h2>
          </div>
          <div className="nw-hairline" aria-hidden="true" />
          <p ref={servicesPRef} className="nw-panel-p">
            {copy.servicesParagraph}
          </p>
          <Link
            ref={servicesLinkRef}
            to={servicesActionRoute}
            className="nw-panel-link"
          >
            <span className="nw-circle-arrow nw-circle-arrow--white">
              <ArrowSvg />
            </span>
            <span>{servicesActionLabel}</span>
          </Link>

          <div className="nw-cards">
            {SERVICE_CARD_META.map((meta, idx) => {
              const cardCopy = copy.cards[idx];
              const targetRoute = isAuthenticated ? meta.routeAuth : meta.routeGuest;
              const isOpen = openCardIdx === idx;
              return (
                <article
                  key={meta.num}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  className={`nw-card${meta.twoLine ? " nw-card--twoline" : ""}${isOpen ? " on" : ""}`}
                  tabIndex={0}
                  onClick={(event) => handleCardClick(idx, event)}
                  onKeyDown={(event) => handleCardKeyDown(idx, event)}
                >
                  {/* Base face */}
                  <div className="nw-face nw-face--base">
                    <div className="nw-num-tab">{meta.num}</div>
                    <h3 className="nw-card-title">
                      {cardCopy.titleLines.map((line, lineIdx) => (
                        <span key={line}>
                          {lineIdx > 0 ? <br /> : null}
                          {line}
                        </span>
                      ))}
                    </h3>
                    <Link to={targetRoute} className="nw-card-more">
                      <span className="nw-circle-arrow nw-circle-arrow--accent">
                        <ArrowSvg />
                      </span>
                      <span>{cardCopy.cta}</span>
                    </Link>
                  </div>

                  {/* Fill face (hover / open) */}
                  <div className="nw-face nw-face--fill" aria-hidden="true">
                    <div className="nw-num-tab">{meta.num}</div>
                    <h3 className="nw-card-title">
                      {cardCopy.titleLines.map((line, lineIdx) => (
                        <span key={line}>
                          {lineIdx > 0 ? <br /> : null}
                          {line}
                        </span>
                      ))}
                    </h3>
                    <p className="nw-card-desc">{cardCopy.description}</p>
                    <Link to={targetRoute} className="nw-card-more" tabIndex={-1}>
                      <span className="nw-circle-arrow nw-circle-arrow--ink">
                        <ArrowSvg />
                      </span>
                      <span>{cardCopy.cta}</span>
                    </Link>
                  </div>

                  {/* Bespoke 3D ceramic service icon */}
                  <FocoyaServiceIcon
                    variant={meta.iconId}
                    src={meta.iconSrc}
                    active={isOpen}
                    phaseOffset={meta.phaseOffset}
                  />
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 4: Live Interactive Room Preview */}
        <section className="nw-panel nw-preview-panel" id="preview">
          <FocoyaRoomPreview
            copy={copy.preview}
            activeRoomId={activeRoomId}
            onSelectRoom={handleSelectPreviewRoom}
            audioState={audioState}
            activePreset={activePreset}
            onToggleRoomAudio={handleToggleRoomAudio}
            enterRoute={primaryCtaRoute}
            isAuthenticated={isAuthenticated}
          />
        </section>

        {/* Section 5: FAQ & Closing CTA + Footer */}
        <section className="nw-panel nw-closing-panel" id="faq">
          <div className="nw-closing-grid">
            <div className="nw-closing-lead">
              <h2 className="nw-closing-title">{copy.faq.title}</h2>
              <p className="nw-closing-sub">{copy.faq.subtitle}</p>
              <Link to={primaryCtaRoute} className="nw-closing-cta">
                <span className="nw-circle-arrow nw-circle-arrow--white">
                  <ArrowSvg />
                </span>
                <span>
                  {isAuthenticated ? copy.faq.ctaAuth : copy.faq.ctaGuest}
                </span>
              </Link>
              <p className="nw-closing-trust">{copy.faq.trustNote}</p>
            </div>

            <div className="nw-faq-wrap">
              <h3 className="nw-faq-heading">{copy.faq.heading}</h3>
              <div className="nw-faq-list">
                {copy.faq.items.map((item) => (
                  <details
                    key={item.question}
                    className="nw-faq-item"
                    onToggle={() => lenisRef.current?.resize()}
                  >
                    <summary className="nw-faq-summary">
                      <span>{item.question}</span>
                      <svg
                        className="nw-faq-plus"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="5" x2="12" y2="19" />
                        <line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </summary>
                    <p className="nw-faq-answer">{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>

          <footer className="nw-footer">
            <div className="nw-footer-grid">
              <div className="nw-footer-brand">
                <a
                  href="#top"
                  className="nw-footer-logo"
                  onClick={(event) => scrollToAnchor(event, "#top")}
                >
                  <span className="nw-logo-mark">
                    <FocoyaMark />
                  </span>
                  <span>Focoya</span>
                </a>
                <p className="nw-footer-tagline">{copy.footer.tagline}</p>
              </div>

              <div>
                <h3 className="nw-footer-heading">{copy.footer.exploreHeading}</h3>
                <ul className="nw-footer-links">
                  {copy.footer.exploreLinks.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        onClick={(event) => scrollToAnchor(event, link.href)}
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="nw-footer-heading">{copy.footer.appHeading}</h3>
                <ul className="nw-footer-links">
                  {(isAuthenticated
                    ? copy.footer.appLinksAuth
                    : copy.footer.appLinksGuest
                  ).map((link) => (
                    <li key={link.to}>
                      <Link to={link.to}>{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="nw-footer-bottom">
              <span>{copy.footer.copyright}</span>
              <div className="nw-footer-utils">
                <button
                  type="button"
                  className="nw-footer-lang"
                  aria-label={copy.langToggleAria}
                  onClick={() => setLang((prev) => (prev === "vi" ? "en" : "vi"))}
                >
                  <span>{copy.langLabel}</span>
                </button>
                <a
                  href="#top"
                  className="nw-footer-top"
                  onClick={(event) => scrollToAnchor(event, "#top")}
                >
                  {copy.footer.backToTop}
                </a>
              </div>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}

export default LandingPage;
