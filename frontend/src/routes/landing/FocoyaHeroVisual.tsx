import { useEffect, useRef } from "react";
import * as THREE from "three";

interface FocoyaHeroVisualProps {
  deepFocus: boolean;
}

const SCULPTURE_SRC = "/assets/focoya-hero-sculpture.png";

const VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uTex;
uniform float uTime;
uniform vec2 uPointer;
uniform float uIntensity;

varying vec2 vUv;

void main() {
  float t = uTime * (0.72 + 0.45 * uIntensity);

  // Sample 4 outer corners to match the studio cyclorama backdrop dynamically
  vec3 bg = (
    texture2D(uTex, vec2(0.02, 0.02)).rgb +
    texture2D(uTex, vec2(0.98, 0.02)).rgb +
    texture2D(uTex, vec2(0.02, 0.98)).rgb +
    texture2D(uTex, vec2(0.98, 0.98)).rgb
  ) * 0.25;

  // Mask cushions (lower region) vs ceramic Pomodoro dial (upper region)
  float clothMask = smoothstep(0.60, 0.34, vUv.y);
  float dialMask = smoothstep(0.42, 0.58, vUv.y);

  // Multi-harmonic traveling velvet wave
  float w1 = sin(vUv.x * 11.0 + t * 1.4 + vUv.y * 4.5);
  float w2 = cos(vUv.x * 7.5 - t * 1.1 + vUv.y * 7.8);
  float wave = (w1 * 0.62 + w2 * 0.38) * 0.0052 * uIntensity * clothMask;

  // Gentle vertical breathing of the ceramic dial
  float breath = sin(t * 1.05) * 0.0036 * uIntensity * dialMask;

  // Subtle depth parallax from pointer
  vec2 parallax = uPointer * mix(vec2(0.0035, 0.0025), vec2(0.008, 0.0055), dialMask);

  vec2 uv = clamp(
    vUv + vec2(wave * 0.55 - parallax.x, wave + breath - parallax.y),
    vec2(0.002),
    vec2(0.998)
  );

  vec3 col = texture2D(uTex, uv).rgb;

  // Distinguish sculpture + contact shadow from studio backdrop
  float distBg = distance(col, bg);
  float objMask = smoothstep(0.022, 0.11, distBg);

  // Subtle traveling studio light sheen along velvet wave crests
  float crest = max(0.0, w1 * 0.5 + w2 * 0.5);
  col += vec3(0.92, 0.96, 1.0) * (crest * 0.032 * uIntensity * clothMask * objMask);
  col = clamp(col, 0.0, 1.0);

  // Feather perimeter and studio backdrop seamlessly into the CSS stage
  // while keeping the glazed white ceramic dial face 100% opaque
  vec2 dialDelta = (uv - vec2(0.49, 0.64)) / vec2(0.185, 0.195);
  float dialCore = 1.0 - smoothstep(0.75, 1.0, length(dialDelta));
  float edgeDist = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;
  float edgeFade = 1.0 - smoothstep(0.80, 0.98, edgeDist);
  float bgFade = smoothstep(0.012, 0.068, distBg);
  float alpha = max(bgFade, dialCore) * edgeFade;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export function FocoyaHeroVisual({ deepFocus }: FocoyaHeroVisualProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetIntensityRef = useRef(deepFocus ? 0.72 : 1.18);

  useEffect(() => {
    targetIntensityRef.current = deepFocus ? 0.72 : 1.18;
  }, [deepFocus]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);

    const uniforms = {
      uTex: { value: null as THREE.Texture | null },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uIntensity: { value: reduced ? 0 : targetIntensityRef.current },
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
    let rafId = 0;
    const pointerTarget = new THREE.Vector2(0, 0);
    let lastTime = performance.now();

    const syncSize = () => {
      if (disposed) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
    };

    syncSize();

    const loader = new THREE.TextureLoader();
    let loadedTexture: THREE.Texture | null = null;
    loader.load(
      SCULPTURE_SRC,
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.NoColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        loadedTexture = texture;
        uniforms.uTex.value = texture;
        textureLoaded = true;
        renderer.render(scene, camera);
        canvas.classList.add("ready");
        container.classList.add("canvas-ready");
      },
      undefined,
      () => {
        // Fallback image stays visible when texture load fails
      },
    );

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncSize();
            if (textureLoaded && !disposed) {
              renderer.render(scene, camera);
            }
          })
        : null;
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((entry) => entry.isIntersecting);
            },
            { threshold: 0.01 },
          )
        : null;
    intersectionObserver?.observe(container);

    const canHover = !reduced && window.matchMedia("(hover: hover)").matches;
    const onPointerMove = (event: PointerEvent) => {
      if (!canHover) return;
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      pointerTarget.set(
        (event.clientX / vw - 0.5) * 2,
        -(event.clientY / vh - 0.5) * 2,
      );
    };
    if (canHover) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    const animate = (now: number) => {
      if (disposed || reduced) return;
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
      lastTime = now;

      if (textureLoaded && inView) {
        uniforms.uTime.value += dt;
        uniforms.uPointer.value.lerp(pointerTarget, Math.min(1, dt * 4.5));
        uniforms.uIntensity.value +=
          (targetIntensityRef.current - uniforms.uIntensity.value) * Math.min(1, dt * 4);
        renderer.render(scene, camera);
      }

      rafId = window.requestAnimationFrame(animate);
    };

    if (!reduced) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (canHover) {
        window.removeEventListener("pointermove", onPointerMove);
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      geometry.dispose();
      material.dispose();
      loadedTexture?.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div ref={containerRef} className="nw-hero-visual" aria-hidden="true">
      <img
        src={SCULPTURE_SRC}
        alt=""
        className="nw-hero-sculpture-img"
        decoding="async"
        fetchPriority="high"
      />
      <canvas ref={canvasRef} className="nw-hero-sculpture-canvas" />
    </div>
  );
}
