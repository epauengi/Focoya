import { useEffect, useMemo, useState } from "react";
import {
  encodeCharacterAvatarKey,
  type CharacterAppearance,
  type CharacterPose,
} from "./characterModel";
import {
  getCachedCharacterSnapshot,
  getCharacterFallbackDataUrl,
  requestCharacterSnapshot,
  type CharacterSnapshotVariant,
} from "./characterSnapshotter";

interface CharacterAvatarImageProps {
  appearance: CharacterAppearance;
  variant?: CharacterSnapshotVariant;
  pose?: CharacterPose;
  size?: number;
  className?: string;
  alt?: string;
}

export function CharacterAvatarImage({
  appearance,
  variant = "head",
  pose = "IDLE",
  size,
  className,
  alt = "",
}: CharacterAvatarImageProps) {
  const px = size ?? (variant === "full" ? 240 : variant === "bust" ? 160 : 112);
  const avatarKey = encodeCharacterAvatarKey(appearance);
  const stableKey = `${avatarKey}|${variant}|${pose}|${px}`;

  const fallback = useMemo(
    () => getCharacterFallbackDataUrl(appearance, variant),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [avatarKey, variant],
  );
  const [resolved, setResolved] = useState<{ key: string; url: string } | null>(() => {
    const cached = getCachedCharacterSnapshot(appearance, variant, pose, px);
    return cached ? { key: stableKey, url: cached } : null;
  });

  useEffect(() => {
    const cached = getCachedCharacterSnapshot(appearance, variant, pose, px);
    if (cached) {
      setResolved({ key: stableKey, url: cached });
      return;
    }
    let active = true;
    void requestCharacterSnapshot(appearance, variant, pose, px).then((url) => {
      if (active) {
        setResolved({ key: stableKey, url });
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableKey]);

  const src = resolved?.key === stableKey ? resolved.url : fallback;
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      aria-hidden={alt === "" ? true : undefined}
      draggable={false}
    />
  );
}
