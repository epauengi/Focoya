import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RotateCcw, RotateCw } from "lucide-react";
import {
  applyCharacterPose,
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
  type CharacterRig,
} from "./characterBuilder3D";
import {
  encodeCharacterAvatarKey,
  renderCharacterSvgFallback,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";

interface CharacterStage3DProps {
  appearance: CharacterAppearance;
  pose: CharacterPose;
  accentColor?: string;
  className?: string;
}

export function CharacterStage3D({
  appearance,
  pose,
  accentColor = "#60a5fa",
  className,
}: CharacterStage3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const poseRef = useRef<CharacterPose>(pose);
  const [webglFailed, setWebglFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const floorRingRef = useRef<THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const dragRef = useRef({ active: false, lastX: 0, targetYaw: -0.18, yaw: -0.18, velocity: 0 });

  const avatarKey = encodeCharacterAvatarKey(appearance);

  useEffect(() => {
    poseRef.current = pose;
    renderOnceRef.current?.();
  }, [pose]);

  useEffect(() => {
    if (rimLightRef.current) {
      rimLightRef.current.color.set(accentColor);
    }
    if (floorRingRef.current) {
      floorRingRef.current.material.color.set(accentColor);
    }
    renderOnceRef.current?.();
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
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Soft studio IBL reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.45;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    camera.position.set(0, 1.25, 4.1);
    camera.lookAt(0, 0.85, 0);
    cameraRef.current = camera;

    const hemi = new THREE.HemisphereLight("#f4f7ff", "#1e293b", 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff2df", 1.5);
    keyLight.position.set(2.4, 4.2, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    const d = 1.8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = 2.6;
    keyLight.shadow.camera.bottom = -0.4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#cbd5e1", 0.65);
    fillLight.position.set(-2.5, 1.4, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(accentColor, 1.45);
    rimLight.position.set(-2.2, 2.6, -2.6);
    rimLightRef.current = rimLight;
    scene.add(rimLight);

    // Soft shadow catcher + luminous pedestal ring at y = 0
    const shadowCatcher = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 48),
      new THREE.ShadowMaterial({ opacity: 0.34 }),
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0;
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.74, 64),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      }),
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.004;
    floorRingRef.current = floorRing;
    scene.add(floorRing);

    const pedestalDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 64),
      new THREE.MeshBasicMaterial({
        color: "#1e293b",
        transparent: true,
        opacity: 0.35,
      }),
    );
    pedestalDisc.rotation.x = -Math.PI / 2;
    pedestalDisc.position.y = 0.001;
    scene.add(pedestalDisc);

    const resize = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.zoom = Math.min(1, camera.aspect);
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
      dragRef.current.targetYaw = -0.18;
      dragRef.current.velocity = 0;
      if (reducedMotion) {
        dragRef.current.yaw = -0.18;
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
        disposeCharacterRig(rigRef.current);
        rigRef.current = null;
      }
      shadowCatcher.geometry.dispose();
      shadowCatcher.material.dispose();
      floorRing.geometry.dispose();
      floorRing.material.dispose();
      pedestalDisc.geometry.dispose();
      pedestalDisc.material.dispose();
      envTarget.dispose();
      pmrem.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      rimLightRef.current = null;
      floorRingRef.current = null;
      renderer.dispose();
      canvas.remove();
    };
    // Mount WebGL context strictly once per stage instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    let cancelled = false;
    setLoading(true);
    loadCharacter(appearance)
      .then((source) => {
        if (cancelled) return;
        const rig = buildCharacterRig(appearance, source);
        if (rigRef.current) {
          scene.remove(rigRef.current.root);
          disposeCharacterRig(rigRef.current);
        }
        scene.add(rig.root);
        rigRef.current = rig;

        // Frame camera dynamically to fit the character cleanly
        const cam = cameraRef.current;
        if (cam) {
          const midY = rig.boundsHeight * 0.5;
          const wizard = appearance.mode === "CUSTOM" && appearance.headgearCode === "h7";
          const dist = Math.max(3.5, rig.boundsHeight * (wizard ? 2.8 : 2.25));
          cam.position.set(0, midY + rig.boundsHeight * 0.14, dist);
          cam.lookAt(0, midY * 0.98, 0);
        }

        setLoading(false);
        renderOnceRef.current?.();
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setWebglFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatarKey]);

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
    drag.targetYaw += (direction * Math.PI) / 6;
    drag.yaw = drag.targetYaw;
    renderOnceRef.current?.();
  }

  return (
    <div
      ref={containerRef}
      className={className}
      role="group"
      aria-label="Sân khấu nhân vật 3D"
      data-loading={loading || undefined}
    >
      {loading && <div className="char-stage-loading" aria-hidden="true">Đang tải mô hình 3D…</div>}
      <button type="button" className="char-rotate" aria-label="Xoay trái" onClick={() => rotate(-1)}>
        <RotateCcw size={18} />
      </button>
      <button type="button" className="char-rotate" aria-label="Xoay phải" onClick={() => rotate(1)}>
        <RotateCw size={18} />
      </button>
    </div>
  );
}
