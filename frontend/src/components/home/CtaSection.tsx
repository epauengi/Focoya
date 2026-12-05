import { useRef, useSyncExternalStore } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { getSession, subscribeSession } from "@/auth/session";
import { MagneticButton } from "./MagneticButton";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function CtaSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";
  const targetTo = isAuthenticated ? "/rooms" : "/register";
  const ctaLabel = isAuthenticated ? "Vào phòng học" : "Tạo tài khoản miễn phí";

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".landing-closing-bg",
          { scale: 1.14, yPercent: -6 },
          {
            scale: 1.02,
            yPercent: 6,
            ease: "none",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.8,
            },
          },
        );
      });
    },
    { scope: sectionRef },
  );

  return (
    <section ref={sectionRef} className="landing-closing-cta">
      <img
        src="/room-assets/sunset.jpg"
        alt=""
        width={1280}
        height={720}
        loading="lazy"
        className="landing-closing-bg"
        decoding="async"
        aria-hidden="true"
      />
      <div className="landing-closing-scrim" aria-hidden="true" />

      <div className="landing-shell">
        <div className="landing-closing-inner">
          <h2 className="landing-closing-title">
            Một bàn học yên tĩnh luôn mở sẵn cho bạn.
          </h2>
          <p className="landing-closing-sub">
            Mở một phòng công khai để học ngay hoặc tạo phòng riêng gửi mã mời cho bạn bè.
          </p>
          <MagneticButton to={targetTo} className="landing-cta-primary">
            {ctaLabel}
          </MagneticButton>
        </div>
      </div>
    </section>
  );
}
