import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RotateCcw, RotateCw } from "lucide-react";
import {
  applyCharacterPose,
  buildCharacterRig,
  disposeCharacterRig,
  type CharacterRig,
} from "./characterBuilder3D";
import {
  renderCharacterSvgFallback,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";

interface CharacterStage3DProps {
  appearance: CharacterAppearance;
  pose: CharacterPose;
  accentColor?: string;
  silhouette?: boolean;
  className?: string;
}

export function CharacterStage3D({
  appearance,
  pose,
  accentColor = "#60a5fa",
  silhouette = false,
  className,
}: CharacterStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const poseRef = useRef<CharacterPose>(pose);
  const [webglFailed, setWebglFailed] = useState(false);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const dragRef = useRef({ active: false, lastX: 0, targetYaw: -0.22, yaw: -0.22, velocity: 0 });

  useEffect(() => {
    poseRef.current = pose;
    renderOnceRef.current?.();
  }, [pose]);

  useEffect(() => {
    if (rimLightRef.current) {
      rimLightRef.current.color.set(accentColor);
      renderOnceRef.current?.();
    }
  }, [accentColor]);

  // Mount WebGLRenderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "default",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    camera.position.set(0, 0.62, 6.75);
    camera.lookAt(0, 0.42, 0);

    const hemi = new THREE.HemisphereLight("#eef4ff", "#172033", 1.2);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff6e6", 1.95);
    keyLight.position.set(2.8, 4.0, 3.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#cbd5e1", 0.55);
    fillLight.position.set(-2.2, 0.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(accentColor, 1.35);
    rimLight.position.set(-2.6, 2.4, -2.8);
    rimLightRef.current = rimLight;
    scene.add(rimLight);

    // Subtle studio floor disc under the character
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.02, 48),
      new THREE.MeshBasicMaterial({
        color: "#93c5fd",
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      }),
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -1.05;
    scene.add(floorRing);

    const resize = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      renderOnceRef.current?.();
    });
    resizeObserver.observe(container);

    const startTime = performance.now();
    const renderFrame = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const drag = dragRef.current;
      if (!drag.active) {
        drag.targetYaw += drag.velocity;
        drag.velocity *= 0.92;
      }
      drag.yaw += (drag.targetYaw - drag.yaw) * 0.14;
      if (rigRef.current) {
        rigRef.current.root.rotation.y = drag.yaw;
        applyCharacterPose(rigRef.current, poseRef.current, elapsed, reducedMotion);
      }
      renderer.render(scene, camera);
    };

    renderOnceRef.current = () => renderFrame(performance.now());

    let rafId = 0;
    const loop = (now: number) => {
      renderFrame(now);
      rafId = window.requestAnimationFrame(loop);
    };
    if (reducedMotion) {
      renderFrame(performance.now());
    } else {
      rafId = window.requestAnimationFrame(loop);
    }

    const onPointerDown = (e: PointerEvent) => {
      dragRef.current.active = true;
      dragRef.current.lastX = e.clientX;
      dragRef.current.velocity = 0;
      canvas.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.targetYaw += dx * 0.011;
      dragRef.current.velocity = reducedMotion ? 0 : dx * 0.0025;
      if (reducedMotion) {
        dragRef.current.yaw = dragRef.current.targetYaw;
        renderFrame(performance.now());
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      dragRef.current.active = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };
    const onDoubleClick = () => {
      dragRef.current.targetYaw = -0.22;
      dragRef.current.velocity = 0;
      if (reducedMotion) {
        dragRef.current.yaw = -0.22;
        renderFrame(performance.now());
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("dblclick", onDoubleClick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("dblclick", onDoubleClick);
      renderOnceRef.current = null;
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposeCharacterRig(rigRef.current.root);
        rigRef.current = null;
      }
      disposeCharacterRig(floorRing);
      sceneRef.current = null;
      rimLightRef.current = null;
      renderer.dispose();
      canvas.remove();
    };
    // Mount WebGL context strictly once per stage instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild modular chibi rig whenever appearance or silhouette changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeCharacterRig(rigRef.current.root);
      rigRef.current = null;
    }
    const nextRig = buildCharacterRig(appearance);
    if (silhouette) {
      nextRig.root.traverse((node) => {
        if (node instanceof THREE.Mesh && node !== nextRig.pedestalGlow) {
          node.material = new THREE.MeshBasicMaterial({ color: "#0b1020" });
        }
      });
    }
    nextRig.root.rotation.y = dragRef.current.yaw;
    scene.add(nextRig.root);
    rigRef.current = nextRig;
    renderOnceRef.current?.();
  }, [appearance, silhouette]);

  if (webglFailed) {
    const svg = renderCharacterSvgFallback(appearance, "full");
    return (
      <div
        className={`character-stage-fallback ${className ?? ""}`}
        role="img"
        aria-label="Xem trước nhân vật 3D"
      >
        <img
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
          alt="Nhân vật Focoya"
        />
      </div>
    );
  }

  function rotate(direction: number) {
    const drag = dragRef.current;
    drag.velocity = 0;
    drag.targetYaw += direction * Math.PI / 6;
    drag.yaw = drag.targetYaw;
    renderOnceRef.current?.();
  }

  return (
    <div ref={containerRef} className={className} role="group" aria-label="Sân khấu nhân vật 3D">
      <button type="button" className="char-rotate" aria-label="Xoay trái" onClick={() => rotate(-1)}>
        <RotateCcw size={18} />
      </button>
      <button type="button" className="char-rotate" aria-label="Xoay phải" onClick={() => rotate(1)}>
        <RotateCw size={18} />
      </button>
    </div>
  );
}
