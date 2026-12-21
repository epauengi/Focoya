import * as THREE from "three";
import {
  applyCharacterPose,
  buildCharacterRig,
  loadCharacter,
  disposeCharacterRig,
} from "./characterBuilder3D";
import {
  encodeCharacterAvatarKey,
  renderCharacterSvgFallback,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";

export type CharacterSnapshotVariant = "full" | "bust" | "head";

const MAX_CACHE_ENTRIES = 120;
const snapshotCache = new Map<string, string>();
let sharedRenderer: THREE.WebGLRenderer | null | undefined;

function getSharedRenderer(): THREE.WebGLRenderer | null {
  if (sharedRenderer !== undefined) return sharedRenderer;
  if (typeof document === "undefined") {
    sharedRenderer = null;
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
    renderer.toneMappingExposure = 1.08;
    sharedRenderer = renderer;
    return renderer;
  } catch {
    sharedRenderer = null;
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
  const renderer = getSharedRenderer();
  if (!renderer) return null;

  try {
    renderer.setSize(size, size, false);

    const scene = new THREE.Scene();

    // Studio 3-point lighting matching Focoya midnight studio mood
    const hemi = new THREE.HemisphereLight("#eef4ff", "#1e293b", 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff7e8", 1.9);
    keyLight.position.set(2.4, 3.6, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#7aa7ff", 1.1);
    rimLight.position.set(-2.6, 2.2, -2.5);
    scene.add(rimLight);

    const rig = buildCharacterRig(appearance, await loadCharacter(appearance));
    // Slight three-quarter turn reads more alive than flat front
    rig.root.rotation.y = variant === "head" ? -0.18 : -0.26;
    applyCharacterPose(rig, pose, 0.35, true);
    scene.add(rig.root);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    if (variant === "head") {
      camera.position.set(0, 0.96, 3.55);
      camera.lookAt(0, 0.94, 0);
    } else if (variant === "bust") {
      camera.position.set(0, 0.62, 4.15);
      camera.lookAt(0, 0.45, 0);
    } else {
      const tall = appearance.headgearCode === "h7";
      camera.position.set(0, 0.6, tall ? 6.35 : 5.55);
      camera.lookAt(0, tall ? 0.52 : 0.3, 0);
    }

    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");

    scene.remove(rig.root);
    disposeCharacterRig(rig.root);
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
      await renderSnapshotNow(job.appearance, job.variant, job.pose, job.size) ??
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
  size = variant === "full" ? 240 : variant === "bust" ? 160 : 112,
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
