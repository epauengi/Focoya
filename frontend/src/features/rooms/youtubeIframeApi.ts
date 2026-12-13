export type YouTubePlayer = {
  destroy: () => void;
  loadVideoById?: (videoId: string) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
};

export type YouTubeNamespace = {
  Player: new (
    element: HTMLElement | string,
    options: {
      host?: string;
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_API_SRC = 'https://www.youtube.com/iframe_api';
const LOAD_TIMEOUT_MS = 6000;

let pendingLoad: Promise<YouTubeNamespace> | null = null;

export function loadYouTubeIframeApi(): Promise<YouTubeNamespace> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (pendingLoad) {
    return pendingLoad;
  }

  pendingLoad = new Promise<YouTubeNamespace>((resolve, reject) => {
    let settled = false;
    const prevCallback = window.onYouTubeIframeAPIReady;

    const cleanup = (timer: ReturnType<typeof setTimeout>) => {
      clearTimeout(timer);
    };

    const fail = (message: string, timer: ReturnType<typeof setTimeout>) => {
      if (settled) return;
      settled = true;
      cleanup(timer);
      pendingLoad = null;
      reject(new Error(message));
    };

    const timer = setTimeout(() => {
      fail('Timed out loading YouTube IFrame API.', timer);
    }, LOAD_TIMEOUT_MS);

    window.onYouTubeIframeAPIReady = () => {
      try {
        prevCallback?.();
      } catch {
        // Ignore third-party callback failures.
      }
      if (settled) return;
      if (window.YT?.Player) {
        settled = true;
        cleanup(timer);
        resolve(window.YT);
      } else {
        fail('YouTube IFrame API loaded without YT.Player.', timer);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${YOUTUBE_API_SRC}"]`);
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = YOUTUBE_API_SRC;
      script.async = true;
      script.onerror = () => fail('Failed to load YouTube IFrame API script.', timer);
      document.head.appendChild(script);
    }
  });

  return pendingLoad;
}
