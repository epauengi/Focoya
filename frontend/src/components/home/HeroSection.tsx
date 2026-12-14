import { Fragment, useRef, useSyncExternalStore } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { getSession, subscribeSession } from "@/auth/session";
import { MagneticButton } from "./MagneticButton";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface HeroSectionProps {
  revealReady: boolean;
  onScrollToSection: (hash: string) => void;
}

const HERO_WORDS = ["Ngồi", "vào", "bàn,", "tập", "trung", "cùng", "nhau."];

export function HeroSection({ revealReady, onScrollToSection }: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const hasPlayedRevealRef = useRef(false);

  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";
  const primaryTo = isAuthenticated ? "/rooms" : "/register";
  const primaryLabel = isAuthenticated ? "Vào phòng học" : "Bắt đầu học miễn phí";

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (revealReady && !hasPlayedRevealRef.current) {
          hasPlayedRevealRef.current = true;
          const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
          tl.fromTo(
            ".fl-hero-word",
            { yPercent: 105, opacity: 0 },
            { yPercent: 0, opacity: 1, duration: 0.62, stagger: 0.04 },
          )
            .fromTo(
              ".landing-hero-lead",
              { y: 14, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.44 },
              "-=0.34",
            )
            .fromTo(
              ".landing-hero-action",
              { y: 12, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.4 },
              "-=0.28",
            );
        }

        gsap.to(".landing-hero-img", {
          yPercent: 12,
          scale: 1.08,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.6,
          },
        });

        gsap.to(".landing-hero-center", {
          y: -48,
          opacity: 0.35,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.6,
          },
        });
      });
    },
    { scope: sectionRef, dependencies: [revealReady] },
  );

  return (
    <section ref={sectionRef} className="landing-hero">
      <div className="landing-hero-media" aria-hidden="true">
        <img
          src="/room-assets/midnight.png"
          alt=""
          width={1440}
          height={900}
          className="landing-hero-img"
          fetchPriority="high"
          decoding="async"
        />
        <div className="landing-hero-scrim" />
      </div>

      <div className="landing-shell landing-hero-content">
        <div className="landing-hero-center">
          <h1 className="landing-hero-title">
            {HERO_WORDS.map((word, index) => (
              <Fragment key={`${word}-${index}`}>
                <span className="fl-word-mask">
                  <span className="fl-hero-word">{word}</span>
                </span>
                {index < HERO_WORDS.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>
          <p className="landing-hero-lead">
            Chọn góc học yên tĩnh, bật nhịp Pomodoro 25 phút và học cùng bạn bè theo thời gian thực mà không cần mở camera.
          </p>
          <div className="landing-hero-action">
            <MagneticButton to={primaryTo} className="landing-cta-primary">
              {primaryLabel}
            </MagneticButton>
            <button
              type="button"
              className="landing-cta-secondary"
              onClick={() => onScrollToSection("#workbench")}
            >
              Thử bàn học ngay
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
