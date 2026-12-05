import { useEffect, useRef } from "react";
import * as THREE from "three";
import { ROOM_SHOWCASE_ITEMS } from "@/data/homeData";

interface FocusAtmosphereCanvasProps {
  activeRoomId: string;
}

const BACKDROP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BACKDROP_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;
  uniform vec3 uAccentColor;
  uniform float uDark;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec2 center = vec2(0.5 + uMouse.x * 0.08, 0.42 - uScroll * 0.14 + uMouse.y * 0.06);
    float dist = distance(uv, center);

    float wave = sin(uv.x * 3.2 + uTime * 0.18) * cos(uv.y * 2.4 - uTime * 0.14) * 0.5 + 0.5;
    float radialGlow = smoothstep(0.95, 0.05, dist);
    float warmCore = smoothstep(0.62, 0.0, distance(uv, vec2(0.74 - uMouse.x * 0.05, 0.25 + uScroll * 0.1)));

    vec3 baseDark = vec3(0.024, 0.043, 0.094);
    vec3 baseLight = vec3(0.96, 0.972, 0.996);
    vec3 base = mix(baseLight, baseDark, uDark);

    vec3 warmGold = vec3(0.95, 0.75, 0.39);
    float accentStrength = mix(0.05, 0.22, uDark);
    float goldStrength = mix(0.0, 0.09, uDark);

    vec3 col = base;
    col = mix(col, uAccentColor, radialGlow * accentStrength * (0.7 + 0.3 * wave));
    col += warmGold * warmCore * goldStrength;

    gl_FragColor = vec4(col, mix(0.18, 0.56, uDark));
  }
`;

const RING_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 1.6);
    float alpha = clamp((0.35 + fresnel * 0.65) * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const MOTES_VERTEX = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aWarmth;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uScroll;
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.32 + aPhase) * 0.26 + uScroll * 0.55;
    pos.x += cos(uTime * 0.24 + aPhase * 1.3) * 0.22;
    pos.z += sin(uTime * 0.2 + aPhase * 0.7) * 0.18;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aScale * uPixelRatio * (130.0 / max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    vAlpha = 0.25 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.6 + aPhase));
    vWarmth = aWarmth;
  }
`;

const MOTES_FRAGMENT = /* glsl */ `
  uniform vec3 uAccentColor;
  uniform float uDark;
  varying float vAlpha;
  varying float vWarmth;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d);
    if (dist > 0.5) discard;

    float soft = smoothstep(0.5, 0.05, dist);
    vec3 goldDark = vec3(0.96, 0.77, 0.42);
    vec3 coolDark = mix(vec3(0.24, 0.45, 0.85), uAccentColor + vec3(0.18), 0.65);
    vec3 darkColor = mix(coolDark, goldDark, vWarmth);
    vec3 lightColor = mix(vec3(0.18, 0.42, 0.88), vec3(0.36, 0.56, 0.94), vWarmth);
    vec3 color = mix(lightColor, darkColor, uDark);

    gl_FragColor = vec4(color, soft * vAlpha * mix(0.16, 0.68, uDark));
  }
`;

export function FocusAtmosphereCanvas({ activeRoomId }: FocusAtmosphereCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const targetColorRef = useRef(new THREE.Color("#3B82F6"));

  useEffect(() => {
    const room = ROOM_SHOWCASE_ITEMS.find((item) => item.id === activeRoomId);
    if (room) {
      targetColorRef.current.set(room.moodHex);
    }
  }, [activeRoomId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.className = "fl-webgl-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      40,
    );
    camera.position.set(0, 0, 7.2);

    const isDarkNow = () =>
      document.documentElement.getAttribute("data-theme") === "dark" ? 1.0 : 0.0;

    // 1. Circadian gradient backdrop quad
    const backdropGeo = new THREE.PlaneGeometry(2, 2);
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX,
      fragmentShader: BACKDROP_FRAGMENT,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2(0, 0) },
        uScroll: { value: 0 },
        uAccentColor: { value: targetColorRef.current.clone() },
        uDark: { value: isDarkNow() },
      },
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.frustumCulled = false;
    backdropMesh.renderOrder = -10;
    scene.add(backdropMesh);

    // 2. Two sculptural orbital focus rings
    const ringGroup = new THREE.Group();
    const ringOuterGeo = new THREE.TorusGeometry(2.45, 0.014, 16, 120);
    const initialDark = isDarkNow();
    const ringOuterMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color("#60A5FA") },
        uOpacity: { value: initialDark > 0.5 ? 0.34 : 0.12 },
      },
    });
    const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    ringOuter.rotation.set(Math.PI * 0.28, -Math.PI * 0.14, 0);

    const ringInnerGeo = new THREE.TorusGeometry(1.75, 0.009, 14, 100);
    const ringInnerMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color("#F5C26B") },
        uOpacity: { value: initialDark > 0.5 ? 0.24 : 0.08 },
      },
    });
    const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.set(-Math.PI * 0.22, Math.PI * 0.24, 0.4);

    ringGroup.add(ringOuter, ringInner);
    ringGroup.position.set(0, 0.1, 0.2);
    scene.add(ringGroup);

    // 3. 3D Bokeh lamp-dust motes
    const moteCount = 260;
    const positions = new Float32Array(moteCount * 3);
    const scales = new Float32Array(moteCount);
    const phases = new Float32Array(moteCount);
    const warmth = new Float32Array(moteCount);

    for (let i = 0; i < moteCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5;
      scales[i] = 0.6 + Math.random() * 1.8;
      phases[i] = Math.random() * Math.PI * 2;
      warmth[i] = Math.random() > 0.45 ? 1.0 : 0.0;
    }

    const motesGeo = new THREE.BufferGeometry();
    motesGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    motesGeo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    motesGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    motesGeo.setAttribute("aWarmth", new THREE.BufferAttribute(warmth, 1));

    const motesMat = new THREE.ShaderMaterial({
      vertexShader: MOTES_VERTEX,
      fragmentShader: MOTES_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uScroll: { value: 0 },
        uAccentColor: { value: targetColorRef.current.clone() },
        uDark: { value: initialDark },
      },
    });
    const motesPoints = new THREE.Points(motesGeo, motesMat);
    scene.add(motesPoints);

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const timer = new THREE.Timer();
    timer.connect(document);
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    function onPointerMove(event: PointerEvent) {
      pointerTarget.x = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerTarget.y = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    }

    function onResize() {
      if (!renderer) return;
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);

    const themeObserver = new MutationObserver(() => {
      const dark = isDarkNow();
      backdropMat.uniforms.uDark.value = dark;
      motesMat.uniforms.uDark.value = dark;
      ringOuterMat.uniforms.uOpacity.value = dark > 0.5 ? 0.34 : 0.12;
      ringInnerMat.uniforms.uOpacity.value = dark > 0.5 ? 0.24 : 0.08;
      if (reduceQuery.matches && renderer) {
        renderer.render(scene, camera);
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    let rafId = 0;
    let disposed = false;

    const renderFrame = (timestamp?: number) => {
      if (disposed || !renderer) return;

      timer.update(timestamp);
      const elapsed = timer.getElapsed();
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollNorm = Math.min(1, Math.max(0, window.scrollY / maxScroll));

      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.045;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.045;

      backdropMat.uniforms.uTime.value = elapsed;
      backdropMat.uniforms.uMouse.value.set(pointerCurrent.x, pointerCurrent.y);
      backdropMat.uniforms.uScroll.value = scrollNorm;
      backdropMat.uniforms.uAccentColor.value.lerp(targetColorRef.current, 0.035);

      motesMat.uniforms.uTime.value = elapsed;
      motesMat.uniforms.uScroll.value = scrollNorm;
      motesMat.uniforms.uAccentColor.value.lerp(targetColorRef.current, 0.035);

      ringOuterMat.uniforms.uColor.value.lerp(targetColorRef.current, 0.035);

      ringGroup.rotation.y = pointerCurrent.x * 0.18 + scrollNorm * 0.85;
      ringGroup.rotation.x = -pointerCurrent.y * 0.14 + scrollNorm * 0.35;
      ringGroup.position.z = 0.2 + Math.sin(scrollNorm * Math.PI) * 1.15;
      ringOuter.rotation.z = elapsed * 0.06;
      ringInner.rotation.z = -elapsed * 0.085;

      motesPoints.rotation.y = pointerCurrent.x * 0.05;
      motesPoints.rotation.x = -pointerCurrent.y * 0.04;

      renderer.render(scene, camera);

      if (!reduceQuery.matches && !document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && !reduceQuery.matches && rafId === 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handleMotionChange = () => {
      if (reduceQuery.matches) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderFrame();
      } else if (rafId === 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    reduceQuery.addEventListener("change", handleMotionChange);

    renderFrame();

    return () => {
      disposed = true;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
      reduceQuery.removeEventListener("change", handleMotionChange);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      themeObserver.disconnect();
      timer.disconnect();
      timer.dispose();

      backdropGeo.dispose();
      backdropMat.dispose();
      ringOuterGeo.dispose();
      ringOuterMat.dispose();
      ringInnerGeo.dispose();
      ringInnerMat.dispose();
      motesGeo.dispose();
      motesMat.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fl-webgl-layer" aria-hidden="true" />;
}
