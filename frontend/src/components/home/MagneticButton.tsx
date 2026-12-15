import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router";
import gsap from "gsap";

interface MagneticBaseProps {
  children: ReactNode;
  className?: string;
  strength?: number;
}

interface MagneticLinkProps extends MagneticBaseProps {
  to: string;
  onClick?: () => void;
  ariaLabel?: string;
}

interface MagneticActionProps extends MagneticBaseProps {
  to?: undefined;
  type?: "button" | "submit" | "reset";
  onClick?: () => void;
  ariaLabel?: string;
  ariaPressed?: boolean;
}

type MagneticButtonProps = MagneticLinkProps | MagneticActionProps;

export function MagneticButton(props: MagneticButtonProps) {
  const outerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const strength = props.strength ?? 0.28;

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    const xTo = gsap.quickTo(outer, "x", { duration: 0.42, ease: "power3.out" });
    const yTo = gsap.quickTo(outer, "y", { duration: 0.42, ease: "power3.out" });
    const innerXTo = gsap.quickTo(inner, "x", { duration: 0.36, ease: "power3.out" });
    const innerYTo = gsap.quickTo(inner, "y", { duration: 0.36, ease: "power3.out" });

    function onMove(event: PointerEvent) {
      if (!outer) return;
      const rect = outer.getBoundingClientRect();
      const relX = event.clientX - (rect.left + rect.width / 2);
      const relY = event.clientY - (rect.top + rect.height / 2);
      const maxPull = 12;
      const pullX = Math.max(-maxPull, Math.min(maxPull, relX * strength));
      const pullY = Math.max(-maxPull, Math.min(maxPull, relY * strength));
      xTo(pullX);
      yTo(pullY);
      innerXTo(pullX * 0.35);
      innerYTo(pullY * 0.35);
    }

    function onLeave() {
      xTo(0);
      yTo(0);
      innerXTo(0);
      innerYTo(0);
    }

    outer.addEventListener("pointermove", onMove);
    outer.addEventListener("pointerleave", onLeave);

    return () => {
      outer.removeEventListener("pointermove", onMove);
      outer.removeEventListener("pointerleave", onLeave);
      gsap.set([outer, inner], { clearProps: "transform" });
    };
  }, [strength]);

  const combinedClass = `fl-magnetic ${props.className ?? ""}`.trim();

  if (typeof props.to === "string") {
    return (
      <Link
        ref={(node) => {
          outerRef.current = node;
        }}
        to={props.to}
        onClick={props.onClick}
        className={combinedClass}
        aria-label={props.ariaLabel}
      >
        <span ref={innerRef} className="fl-magnetic-inner">
          {props.children}
        </span>
      </Link>
    );
  }

  return (
    <button
      ref={(node) => {
        outerRef.current = node;
      }}
      type={props.type ?? "button"}
      onClick={props.onClick}
      className={combinedClass}
      aria-label={props.ariaLabel}
      aria-pressed={props.ariaPressed}
    >
      <span ref={innerRef} className="fl-magnetic-inner">
        {props.children}
      </span>
    </button>
  );
}
