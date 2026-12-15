import { useEffect, useRef } from "react";
import * as THREE from "three";

export type ServiceIconVariant = "presence" | "pomodoro" | "streak";

interface FocoyaServiceIconProps {
  variant: ServiceIconVariant;
  src: string;
  active: boolean;
  phaseOffset: number;
}

const VARIANT_CODE: Record<ServiceIconVariant, number> = {
  presence: 0,
  pomodoro: 1,
  streak: 2,
};

const VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uTex;
uniform float uTime;
uniform float uHover;
uniform float uVariant;
uniform float uPhase;

varying vec2 vUv;

void main() {
  vec4 tex = texture2D(uTex, vUv);
  float alpha = tex.a;

  if (alpha < 0.005) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 col = tex.rgb;
  float t = uTime + uPhase;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));

  // Diagonal traveling studio specular sheen across glossy ceramic surfaces
  float sweepSpeed = mix(0.42, 0.95, uHover);
  float diag = vUv.x * 0.78 - vUv.y * 0.62 - fract(t * sweepSpeed * 0.38) * 2.2 + 0.7;
  float sweep = exp(-diag * diag * 26.0);
  float glossMask = smoothstep(0.45, 0.92, luma);
  col += vec3(0.95, 0.98, 1.0) * (sweep * glossMask * mix(0.065, 0.13, uHover));

  // Gentle breathing highlight tailored to each Focoya icon's accent glaze
  float pulse = 0.5 + 0.5 * sin(t * 2.1);

  if (uVariant < 0.5) {
    // Presence: subtle breathing luminance on sky-blue & amber companion glazes
    float blueOrAmber = smoothstep(0.08, 0.28, abs(col.b - col.r));
    col += vec3(0.05, 0.08, 0.14) * (blueOrAmber * pulse * mix(0.35, 0.75, uHover));
  } else if (uVariant < 1.5) {
    // Pomodoro: calm acoustic wave / progress-arc shimmer along blue-dominant glaze
    float blueDominance = smoothstep(0.06, 0.26, col.b - col.r);
    float wavePhase = 0.5 + 0.5 * sin(t * 2.4 - (vUv.x + vUv.y) * 6.0);
    col += vec3(0.04, 0.10, 0.18) * (blueDominance * wavePhase * mix(0.42, 0.85, uHover));
  } else {
    // Streak: warm golden shimmer strictly inside the amber focus spark glaze
    float warmMask = smoothstep(0.08, 0.34, col.r - col.b) * smoothstep(0.28, 0.75, col.g);
    col += vec3(0.14, 0.10, 0.02) * (warmMask * pulse * mix(0.45, 0.9, uHover));
  }

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export function FocoyaServiceIcon({
  variant,
  src,
  active,
  phaseOffset,
}: FocoyaServiceIconProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetActiveRef = useRef(active);

  useEffect(() => {
    targetActiveRef.current = active;
  }, [active]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      // Static crisp transparent PNG fallback renders cleanly under reduced motion
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        premultipliedAlpha: true,
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    camera.position.set(0, 0, 3.6);

    const geometry = new THREE.PlaneGeometry(1.66, 1.66, 1, 1);
    const uniforms = {
      uTex: { value: null as THREE.Texture | null },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uVariant: { value: VARIANT_CODE[variant] },
      uPhase: { value: phaseOffset },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    let disposed = false;
    let textureLoaded = false;
    let inView = true;
    let isHovered = false;
    let rafId = 0;
    let lastTime = performance.now();

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let hoverSmooth = 0;
    let liftSmooth = 0;
    let scaleSmooth = 1;

    const syncSize = () => {
      if (disposed) return;
      const rect = container.getBoundingClientRect();
      const size = Math.max(1, Math.round(rect.width));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(size, size, false);
    };

    syncSize();

    const drawCurrentFrame = () => {
      if (disposed || !textureLoaded) return;
      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      rafId = 0;
      if (disposed) return;
      if (!inView || document.hidden) return;

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      if (textureLoaded) {
        uniforms.uTime.value += dt;
        const t = uniforms.uTime.value + phaseOffset;

        const engaged = isHovered || targetActiveRef.current;
        const damp = 1 - Math.exp(-dt * 8.5);

        hoverSmooth += ((engaged ? 1 : 0) - hoverSmooth) * damp;
        uniforms.uHover.value = hoverSmooth;

        const targetX = engaged ? pointerTarget.x : 0;
        const targetY = engaged ? pointerTarget.y : 0;
        pointerSmooth.x += (targetX - pointerSmooth.x) * damp;
        pointerSmooth.y += (targetY - pointerSmooth.y) * damp;

        liftSmooth += ((engaged ? 0.055 : 0) - liftSmooth) * damp;
        scaleSmooth += ((engaged ? 1.055 : 1) - scaleSmooth) * damp;

        const idleFloatY = Math.sin(t * 1.35) * 0.036;
        const idleSwayY = Math.sin(t * 0.85) * 0.06;
        const idleSwayX = Math.cos(t * 0.72) * 0.035;

        mesh.position.set(0, idleFloatY + liftSmooth, 0);
        mesh.rotation.set(
          idleSwayX - pointerSmooth.y * 0.16,
          idleSwayY + pointerSmooth.x * 0.22,
          0,
        );
        mesh.scale.setScalar(scaleSmooth);

        renderer.render(scene, camera);
      }

      rafId = window.requestAnimationFrame(animate);
    };

    const syncLoop = () => {
      if (disposed) return;
      if (inView && !document.hidden) {
        if (!rafId) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(animate);
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loader = new THREE.TextureLoader();
    let loadedTexture: THREE.Texture | null = null;
    loader.load(
      src,
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.NoColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        loadedTexture = texture;
        uniforms.uTex.value = texture;
        textureLoaded = true;
        drawCurrentFrame();
        canvas.classList.add("ready");
        container.classList.add("canvas-ready");
        syncLoop();
      },
      undefined,
      () => {
        // Fallback transparent PNG remains visible if texture load fails
      },
    );

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncSize();
            drawCurrentFrame();
          })
        : null;
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((entry) => entry.isIntersecting);
              syncLoop();
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(container);

    const onVisibilityChange = () => {
      syncLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const canHover = window.matchMedia("(hover: hover)").matches;
    const cardEl = canHover ? container.closest(".nw-card") : null;

    const updatePointerFromCard = (event: Event) => {
      if (!cardEl || !(event instanceof PointerEvent)) return;
      const rect = cardEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };

    const onPointerEnter = (event: Event) => {
      isHovered = true;
      updatePointerFromCard(event);
    };

    const onPointerMove = (event: Event) => {
      if (!isHovered) isHovered = true;
      updatePointerFromCard(event);
    };

    const onPointerLeave = () => {
      isHovered = false;
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    if (cardEl) {
      cardEl.addEventListener("pointerenter", onPointerEnter, { passive: true });
      cardEl.addEventListener("pointermove", onPointerMove, { passive: true });
      cardEl.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    syncLoop();

    return () => {
      disposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (cardEl) {
        cardEl.removeEventListener("pointerenter", onPointerEnter);
        cardEl.removeEventListener("pointermove", onPointerMove);
        cardEl.removeEventListener("pointerleave", onPointerLeave);
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      geometry.dispose();
      material.dispose();
      loadedTexture?.dispose();
      renderer.dispose();
      canvas.classList.remove("ready");
      container.classList.remove("canvas-ready");
    };
  }, [phaseOffset, src, variant]);

  return (
    <div ref={containerRef} className="nw-icon" aria-hidden="true">
      <img
        src={src}
        alt=""
        className="nw-icon-fallback"
        decoding="async"
      />
      <canvas ref={canvasRef} className="nw-icon-canvas" />
    </div>
  );
}
