import { useCallback, useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "@/styles/landing.css";
import {
  DEFAULT_AMBIENT_VOLUME,
  createAmbientAudio,
  type AmbientPreset,
  type Playback,
} from "@/features/rooms/ambientAudio";
import { ROOM_SHOWCASE_ITEMS } from "@/data/homeData";
import { CapabilitiesSection } from "@/components/home/CapabilitiesSection";
import { CtaSection } from "@/components/home/CtaSection";
import { EntryCurtain } from "@/components/home/EntryCurtain";
import { FocusAtmosphereCanvas } from "@/components/home/FocusAtmosphereCanvas";
import { FocusWorkbenchSection } from "@/components/home/FocusWorkbenchSection";
import { FooterSection } from "@/components/home/FooterSection";
import { HeroSection } from "@/components/home/HeroSection";
import { HorizontalWorldsSection } from "@/components/home/HorizontalWorldsSection";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import { LandingCursor } from "@/components/home/LandingCursor";
import { Navbar } from "@/components/home/Navbar";

gsap.registerPlugin(ScrollTrigger);

export function LandingPage() {
  const [activeRoomId, setActiveRoomId] = useState(ROOM_SHOWCASE_ITEMS[0].id);
  const [audioState, setAudioState] = useState<Playback>("paused");
  const [audioVolume, setAudioVolume] = useState(DEFAULT_AMBIENT_VOLUME);
  const [revealReady, setRevealReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [workbenchInView, setWorkbenchInView] = useState(false);

  const lenisRef = useRef<Lenis | null>(null);
  const audioRef = useRef<ReturnType<typeof createAmbientAudio> | null>(null);
  const pendingPresetRef = useRef<AmbientPreset | null>(null);
  const foregroundRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = createAmbientAudio((state) => {
      setAudioState(state);
      if (state === "playing" && pendingPresetRef.current) {
        controller.setPreset(pendingPresetRef.current);
        pendingPresetRef.current = null;
      } else if (state === "paused" || state === "error") {
        pendingPresetRef.current = null;
      }
    });
    controller.setVolume(DEFAULT_AMBIENT_VOLUME, false);
    audioRef.current = controller;

    return () => {
      controller.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setVolume(audioVolume, false);
  }, [audioVolume]);

  useEffect(() => {
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceQuery.matches) return;

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(onTick);
      lenis.off("scroll", ScrollTrigger.update);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    const fg = foregroundRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (fg) {
      fg.inert = drawerOpen;
    }
    if (drawerOpen) {
      lenisRef.current?.stop();
    } else {
      lenisRef.current?.start();
    }
  }, [drawerOpen]);

  const scrollToY = useCallback((top: number) => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(top);
    } else {
      window.scrollTo({ top, behavior: "smooth" });
    }
  }, []);

  const scrollToSection = useCallback((hash: string) => {
    const id = hash.replace(/^#/, "");
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { offset: -72 });
    } else {
      target.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    const workbenchEl = document.getElementById("workbench");
    if (!workbenchEl || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        setWorkbenchInView(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.25 },
    );
    observer.observe(workbenchEl);
    return () => observer.disconnect();
  }, []);

  const handleSelectRoom = useCallback(
    (roomId: string) => {
      setActiveRoomId(roomId);
      const nextRoom = ROOM_SHOWCASE_ITEMS.find((room) => room.id === roomId);
      if (!nextRoom) return;
      if (audioState === "playing") {
        audioRef.current?.setPreset(nextRoom.preset);
      } else if (audioState === "starting") {
        pendingPresetRef.current = nextRoom.preset;
      }
    },
    [audioState],
  );

  const handleToggleAudio = useCallback(
    (roomId: string) => {
      const controller = audioRef.current;
      const targetRoom = ROOM_SHOWCASE_ITEMS.find((room) => room.id === roomId);
      if (!controller || !targetRoom) return;

      const isPlaying = audioState === "playing" || audioState === "starting";
      if (isPlaying && activeRoomId === roomId) {
        pendingPresetRef.current = null;
        controller.pause();
        return;
      }

      setActiveRoomId(roomId);
      if (audioState === "playing") {
        controller.setPreset(targetRoom.preset);
      } else if (audioState === "starting") {
        pendingPresetRef.current = targetRoom.preset;
      } else {
        void controller.play(targetRoom.preset);
      }
    },
    [activeRoomId, audioState],
  );

  const handleStopAudio = useCallback(() => {
    pendingPresetRef.current = null;
    audioRef.current?.pause();
  }, []);

  const handleFocusRoomInWorkbench = useCallback(
    (roomId: string) => {
      handleSelectRoom(roomId);
      scrollToSection("#workbench");
    },
    [handleSelectRoom, scrollToSection],
  );

  const handleRevealStart = useCallback(() => {
    setRevealReady(true);
  }, []);

  const activeRoom =
    ROOM_SHOWCASE_ITEMS.find((room) => room.id === activeRoomId) ?? ROOM_SHOWCASE_ITEMS[0];
  const showFloatingAudio =
    !workbenchInView &&
    (audioState === "playing" || audioState === "starting" || audioState === "error");

  return (
    <div className="landing-page">
      <a className="landing-skip-link" href="#main-content">
        Chuyển tới nội dung chính
      </a>

      <FocusAtmosphereCanvas activeRoomId={activeRoomId} />
      <LandingCursor />
      <EntryCurtain onRevealStart={handleRevealStart} />

      <div ref={foregroundRef} className="fl-foreground">
        <Navbar
          activeRoomId={activeRoomId}
          onSelectRoomAndScroll={handleFocusRoomInWorkbench}
          onScrollToSection={scrollToSection}
          onDrawerOpenChange={setDrawerOpen}
        />
        <main id="main-content">
          <HeroSection
            revealReady={revealReady}
            onScrollToSection={scrollToSection}
          />
          <HorizontalWorldsSection
            activeRoomId={activeRoomId}
            audioState={audioState}
            onToggleAudio={handleToggleAudio}
            onFocusRoomInWorkbench={handleFocusRoomInWorkbench}
            onScrollToY={scrollToY}
          />
          <FocusWorkbenchSection
            activeRoomId={activeRoomId}
            onSelectRoom={handleSelectRoom}
            audioState={audioState}
            onToggleAudio={handleToggleAudio}
          />
          <CapabilitiesSection />
          <HowItWorksSection />
          <CtaSection />
        </main>
        <FooterSection onScrollToSection={scrollToSection} />
      </div>

      {showFloatingAudio ? (
        <aside className="fl-floating-audio" aria-label="Điều khiển âm thanh nền đang phát">
          <div className="fl-floating-audio-info">
            <span className="fl-floating-audio-room">{activeRoom.name}</span>
            <span className="fl-floating-audio-state">
              {audioState === "error"
                ? "Trình duyệt chặn phát âm thanh"
                : audioState === "starting"
                  ? `Đang mở ${activeRoom.ambienceLabel.toLowerCase()}...`
                  : activeRoom.ambienceLabel}
            </span>
          </div>

          {audioState !== "error" ? (
            <label className="fl-floating-volume">
              <span className="landing-sr-only">Âm lượng âm thanh nền</span>
              <input
                type="range"
                min={0}
                max={100}
                value={audioVolume}
                onChange={(event) => setAudioVolume(Number(event.target.value))}
                className="fl-floating-slider"
                aria-label="Âm lượng âm thanh nền"
              />
            </label>
          ) : null}

          <button
            type="button"
            className="fl-floating-audio-stop"
            onClick={handleStopAudio}
          >
            {audioState === "error" ? "Đóng" : "Tắt tiếng"}
          </button>
        </aside>
      ) : null}
    </div>
  );
}

export default LandingPage;
