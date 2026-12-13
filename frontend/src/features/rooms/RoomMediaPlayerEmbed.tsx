import { memo, useEffect, useRef, useState } from 'react';
import { ExternalLink, SkipForward } from 'lucide-react';
import type { MediaItem } from './roomMedia';
import { loadYouTubeIframeApi, type YouTubePlayer } from './youtubeIframeApi';

type Props = {
  item: MediaItem;
  hasNext: boolean;
  onNext: () => void;
  onEnded: () => void;
};

function withYouTubeAutoplay(embedUrl: string): string {
  try {
    const url = new URL(embedUrl);
    url.searchParams.set('autoplay', '1');
    return url.toString();
  } catch {
    return embedUrl;
  }
}

export const RoomMediaPlayerEmbed = memo(function RoomMediaPlayerEmbed({
  item,
  hasNext,
  onNext,
  onEnded,
}: Props) {
  if (item.provider === 'YOUTUBE') {
    return (
      <YouTubeEmbedPlayer
        key={item.id}
        item={item}
        hasNext={hasNext}
        onNext={onNext}
        onEnded={onEnded}
      />
    );
  }

  if (item.provider === 'SPOTIFY') {
    return (
      <div className="focus-media__embed-wrap">
        <div className="focus-media__embed focus-media__embed--spotify">
          <iframe
            key={item.id}
            src={item.embedUrl}
            width="100%"
            height="152"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            title={item.title}
          />
        </div>
        <p className="focus-media__embed-note">
          Đăng nhập Spotify Premium trên trình duyệt để nghe trọn bài.
        </p>
      </div>
    );
  }

  return (
    <div className="focus-media__embed-wrap">
      <div className="focus-media__embed focus-media__embed--soundcloud">
        <iframe
          key={item.id}
          src={item.embedUrl}
          width="100%"
          height="166"
          allow="autoplay"
          loading="lazy"
          title={item.title}
        />
      </div>
    </div>
  );
});

function YouTubeEmbedPlayer({ item, hasNext, onNext, onEnded }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onEndedRef = useRef(onEnded);
  const [fallbackIframe, setFallbackIframe] = useState(false);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    const hostEl = hostRef.current;
    let cancelled = false;
    let player: YouTubePlayer | null = null;

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !hostEl) return;
        const container = document.createElement('div');
        hostEl.replaceChildren(container);

        const isPlaylist = item.mediaType === 'PLAYLIST';
        player = new YT.Player(container, {
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          ...(isPlaylist
            ? {
                playerVars: {
                  listType: 'playlist',
                  list: item.externalId,
                  autoplay: 1,
                  rel: 0,
                  modestbranding: 1,
                  playsinline: 1,
                },
              }
            : {
                videoId: item.externalId,
                playerVars: {
                  autoplay: 1,
                  rel: 0,
                  modestbranding: 1,
                  playsinline: 1,
                },
              }),
          events: {
            onStateChange: (event) => {
              if (event.data === 0) {
                onEndedRef.current();
              }
            },
            onError: (event) => {
              if (!cancelled) {
                setErrorCode(event.data);
              }
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFallbackIframe(true);
        }
      });

    return () => {
      cancelled = true;
      try {
        player?.destroy();
      } catch {
        // Ignore teardown issues if iframe was already detached.
      }
      hostEl?.replaceChildren();
    };
  }, [item.externalId, item.mediaType]);

  return (
    <div className="focus-media__embed-wrap">
      <div className="focus-media__embed focus-media__embed--youtube">
        {fallbackIframe ? (
          <iframe
            src={withYouTubeAutoplay(item.embedUrl)}
            title={item.title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <div ref={hostRef} className="focus-media__yt-host" />
        )}
      </div>

      {errorCode !== null && (
        <div className="focus-media__embed-error" role="alert">
          <p>Video này không cho phép phát nhúng hoặc hiện không khả dụng (mã {errorCode}).</p>
          <div className="focus-media__embed-error-actions">
            <a
              href={item.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-media__inline-link"
            >
              <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
              <span>Mở trên YouTube</span>
            </a>
            {hasNext && (
              <button type="button" className="focus-media__inline-btn" onClick={onNext}>
                <SkipForward size={14} strokeWidth={2} aria-hidden="true" />
                <span>Bài tiếp theo</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
