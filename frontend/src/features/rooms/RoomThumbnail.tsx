import { useState, type ComponentProps } from 'react';
import { roomThumbnail } from './roomScene';

type ThumbnailProps = ComponentProps<'img'> & { src: string; alt: string };

/** Keep full-resolution artwork out of galleries, but tolerate a missing thumbnail on older deployments. */
export function RoomThumbnail({ src, alt, onError, ...props }: ThumbnailProps) {
  const [failed, setFailed] = useState('');
  const source = failed === src ? src : roomThumbnail(src);
  return (
    <img
      loading="lazy"
      decoding="async"
      {...props}
      alt={alt}
      src={source}
      onError={(event) => {
        if (source !== src) setFailed(src);
        else onError?.(event);
      }}
    />
  );
}
