import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  applyCharacterPose,
  buildCharacterRig,
  disposeCharacterRig,
  loadCharacter,
} from "./characterBuilder3D";
import {
  encodeCharacterAvatarKey,
  renderCharacterSvgFallback,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";

export type CharacterSnapshotVariant = "full" | "bust" | "head";

const MAX_CACHE_ENTRIES = 160;
const snapshotCache = new Map<string, string>();
let sharedCtx: {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture;
} | null | undefined;

function getSharedContext() {
  if (sharedCtx !== undefined) return sharedCtx;
  if (typeof document === "undefined") {
    sharedCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "low-power",
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    sharedCtx = { renderer, envTexture: envRT.texture };
    return sharedCtx;
  } catch {
    sharedCtx = null;
    return null;
  }
}

function getCacheKey(
  appearance: CharacterAppearance,
  variant: CharacterSnapshotVariant,
  pose: CharacterPose,
  size: number,
) {
  return `${encodeCharacterAvatarKey(appearance)}|${variant}|${pose}|${size}`;
}

function setLru(key: string, value: string) {
  if (snapshotCache.has(key)) {
    snapshotCache.delete(key);
  }
  snapshotCache.set(key, value);
  if (snapshotCache.size > MAX_CACHE_ENTRIES) {
    const firstKey = snapshotCache.keys().next().value;
    if (firstKey !== undefined) {
      snapshotCache.delete(firstKey);
    }
  }
}

export function getCachedCharacterSnapshot(
  appearance: CharacterAppearance,
  variant: CharacterSnapshotVariant,
  pose: CharacterPose,
  size: number,
): string | null {
  const key = getCacheKey(appearance, variant, pose, size);
  const cached = snapshotCache.get(key);
  if (!cached) return null;
  setLru(key, cached);
  return cached;
}

export function getCharacterFallbackDataUrl(
  appearance: CharacterAppearance,
  variant: CharacterSnapshotVariant,
): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    renderCharacterSvgFallback(appearance, variant),
  )}`;
}

async function renderSnapshotNow(
  appearance: CharacterAppearance,
  variant: CharacterSnapshotVariant,
  pose: CharacterPose,
  size: number,
): Promise<string | null> {
  const ctx = getSharedContext();
  if (!ctx) return null;
  const { renderer, envTexture } = ctx;

  try {
    renderer.setSize(size, size, false);

    const scene = new THREE.Scene();
    scene.environment = envTexture;
    scene.environmentIntensity = 0.45;

    const hemi = new THREE.HemisphereLight("#f4f7ff", "#1e293b", 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff2df", 1.5);
    keyLight.position.set(2.4, 3.8, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#cbd5e1", 0.55);
    fillLight.position.set(-2.2, 1.2, 2.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight("#7aa7ff", 1.25);
    rimLight.position.set(-2.6, 2.2, -2.5);
    scene.add(rimLight);

    const rig = buildCharacterRig(appearance, await loadCharacter(appearance));
    rig.root.rotation.y = variant === "head" ? -0.14 : -0.2;
    applyCharacterPose(rig, pose, 0.35, true);
    scene.add(rig.root);

    const h = rig.boundsHeight;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    const wizard = appearance.mode === "CUSTOM" && appearance.headgearCode === "h7";
    if (variant === "head") {
      const targetY = wizard ? h * 0.93 : rig.headFocusY;
      // Leave room for ears and wide faces without shrinking human portraits.
      const distance = wizard ? 1.32 : THREE.MathUtils.clamp((1 - targetY / h) * 5.4, 0.88, 2.2);
      camera.position.set(0, targetY + 0.06, h * distance);
      camera.lookAt(0, targetY, 0);
    } else if (variant === "bust") {
      const targetY = wizard ? h * 0.79 : rig.bustFocusY;
      camera.position.set(0, targetY + 0.08, Math.max(h * 1.48, (h - targetY) * 4.6, wizard ? h * 1.92 : 0));
      camera.lookAt(0, targetY, 0);
    } else {
      const midY = h * 0.5;
      camera.position.set(0, midY + h * 0.12, Math.max(3.15, h * (wizard ? 2.95 : 2.25)));
      camera.lookAt(0, midY * 0.98, 0);
    }

    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");

    scene.remove(rig.root);
    disposeCharacterRig(rig);
    return dataUrl;
  } catch {
    return null;
  }
}

type PendingJob = {
  key: string;
  appearance: CharacterAppearance;
  variant: CharacterSnapshotVariant;
  pose: CharacterPose;
  size: number;
  resolvers: Array<(url: string) => void>;
};

const queue: PendingJob[] = [];
const inflight = new Map<string, PendingJob>();
let draining = false;

function scheduleDrain() {
  if (draining) return;
  draining = true;
  const run = async () => {
    const job = queue.shift();
    if (!job) {
      draining = false;
      return;
    }
    const cached = getCachedCharacterSnapshot(job.appearance, job.variant, job.pose, job.size);
    const result =
      cached ??
      (await renderSnapshotNow(job.appearance, job.variant, job.pose, job.size)) ??
      getCharacterFallbackDataUrl(job.appearance, job.variant);
    inflight.delete(job.key);
    if (!cached && result.startsWith("data:image/png")) {
      setLru(job.key, result);
    }
    for (const resolve of job.resolvers) {
      resolve(result);
    }
    if (queue.length > 0) {
      window.requestAnimationFrame(run);
    } else {
      draining = false;
    }
  };
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(run);
  } else {
    queueMicrotask(run);
  }
}

export function requestCharacterSnapshot(
  appearance: CharacterAppearance,
  variant: CharacterSnapshotVariant = "head",
  pose: CharacterPose = "IDLE",
  size = variant === "full" ? 260 : variant === "bust" ? 160 : 112,
): Promise<string> {
  const key = getCacheKey(appearance, variant, pose, size);
  const cached = getCachedCharacterSnapshot(appearance, variant, pose, size);
  if (cached) return Promise.resolve(cached);

  const existing = inflight.get(key);
  if (existing) {
    return new Promise((resolve) => existing.resolvers.push(resolve));
  }

  return new Promise((resolve) => {
    const job: PendingJob = { key, appearance, variant, pose, size, resolvers: [resolve] };
    inflight.set(key, job);
    queue.push(job);
    scheduleDrain();
  });
}
