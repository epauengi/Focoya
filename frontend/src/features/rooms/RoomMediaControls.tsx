import {
  Component,
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ErrorInfo,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  ExternalLink,
  Link2,
  ListMusic,
  Maximize2,
  Music,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError } from '../../auth/session';
import {
  FALLBACK_MEDIA_PRESETS,
  clientParseMediaUrl,
  enqueueMediaItem,
  getAdjacentMediaId,
  readStoredMediaState,
  removeMediaItem,
  writeStoredMediaState,
  type MediaItem,
  type MediaProvider,
  type StoredMediaState,
} from './roomMedia';
import { mediaPresetsQuery, resolveMediaUrl } from './roomMediaApi';
import { RoomMediaPlayerEmbed } from './RoomMediaPlayerEmbed';
import './room-media.css';

type MediaTab = 'presets' | 'link' | 'queue';

const PROVIDER_LABELS: Record<MediaProvider, string> = {
  YOUTUBE: 'YouTube',
  SPOTIFY: 'Spotify',
  SOUNDCLOUD: 'SoundCloud',
};

class MediaErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RoomMedia render failure:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <button
          type="button"
          className="focus-tool focus-media__toggle"
          disabled
          aria-label="Trình phát nhạc tạm thời gặp sự cố"
          title="Trình phát nhạc tạm thời không khả dụng"
        >
          <Music size={20} strokeWidth={1.85} aria-hidden="true" />
        </button>
      );
    }
    return this.props.children;
  }
}

export const RoomMediaControls = memo(function RoomMediaControls() {
  return (
    <MediaErrorBoundary>
      <RoomMediaControlsInner />
    </MediaErrorBoundary>
  );
});

function RoomMediaControlsInner() {
  const [stored, setStored] = useState<StoredMediaState>(() => readStoredMediaState());
  const [isOpen, setIsOpen] = useState(false);
  const [isPlayerActive, setIsPlayerActive] = useState(false);
  const [activeTab, setActiveTab] = useState<MediaTab>('presets');
  const [urlInput, setUrlInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [resolving, setResolving] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);

  const toggleRef = useRef<HTMLButtonElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const linkInputId = useId();

  const presetsResult = useQuery({
    ...mediaPresetsQuery(),
    enabled: isOpen,
  });

  const presets = presetsResult.data && presetsResult.data.length > 0
    ? presetsResult.data
    : FALLBACK_MEDIA_PRESETS;

  const activeItem = stored.activeId
    ? stored.queue.find((item) => item.id === stored.activeId) ?? null
    : null;

  const persistState = useCallback((updater: (prev: StoredMediaState) => StoredMediaState) => {
    setStored((prev) => {
      const next = updater(prev);
      const saved = writeStoredMediaState(next);
      setStorageWarning(!saved);
      return next;
    });
  }, []);

  const playItem = useCallback((item: MediaItem) => {
    persistState((prev) => ({
      queue: enqueueMediaItem(prev.queue, item),
      activeId: item.id,
    }));
    setIsPlayerActive(true);
  }, [persistState]);

  const queueItem = useCallback((item: MediaItem) => {
    persistState((prev) => ({
      queue: enqueueMediaItem(prev.queue, item),
      activeId: prev.activeId ?? item.id,
    }));
  }, [persistState]);

  const handleStop = useCallback(() => {
    setIsPlayerActive(false);
  }, []);

  const handleNext = useCallback(() => {
    setStored((prev) => {
      const nextId = getAdjacentMediaId(prev.queue, prev.activeId, 'next');
      if (!nextId) return prev;
      const next = { ...prev, activeId: nextId };
      setStorageWarning(!writeStoredMediaState(next));
      return next;
    });
    setIsPlayerActive(true);
  }, []);

  const handlePrev = useCallback(() => {
    setStored((prev) => {
      const prevId = getAdjacentMediaId(prev.queue, prev.activeId, 'prev');
      if (!prevId) return prev;
      const next = { ...prev, activeId: prevId };
      setStorageWarning(!writeStoredMediaState(next));
      return next;
    });
    setIsPlayerActive(true);
  }, []);

  const handleRemoveQueueItem = useCallback((id: string) => {
    setStored((prev) => {
      const next = removeMediaItem(prev.queue, id, prev.activeId);
      if (next.activeId === null) {
        setIsPlayerActive(false);
      }
      setStorageWarning(!writeStoredMediaState(next));
      return next;
    });
  }, []);

  const handleClearQueue = useCallback(() => {
    setIsPlayerActive(false);
    persistState(() => ({ queue: [], activeId: null }));
  }, [persistState]);

  const handleResolveSubmit = async (mode: 'play' | 'queue') => {
    const parsed = clientParseMediaUrl(urlInput);
    if (!parsed.ok) {
      setLinkError(parsed.error);
      return;
    }

    setLinkError('');
    setResolving(true);
    try {
      const resolved = await resolveMediaUrl(parsed.url);
      if (mode === 'play') {
        playItem(resolved);
      } else {
        queueItem(resolved);
        setActiveTab('queue');
      }
      setUrlInput('');
    } catch (error) {
      if (error instanceof ApiError || error instanceof Error) {
        setLinkError(error.message);
      } else {
        setLinkError('Không thể kiểm tra đường dẫn này. Vui lòng thử lại.');
      }
    } finally {
      setResolving(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void handleResolveSubmit('play');
  };

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        toggleRef.current?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeTab === 'link') {
      const timer = setTimeout(() => linkInputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeTab]);

  const showSurface = isOpen || (isPlayerActive && activeItem !== null);
  const minimized = !isOpen && isPlayerActive && activeItem !== null;

  return (
    <div className="focus-media">
      <button
        ref={toggleRef}
        type="button"
        className="focus-tool focus-media__toggle"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label="Nhạc tập trung"
        title="Nhạc tập trung"
        data-playing={isPlayerActive && activeItem !== null}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Music size={20} strokeWidth={1.85} aria-hidden="true" />
        {isPlayerActive && activeItem !== null && (
          <span className="focus-media__live-dot" aria-hidden="true" />
        )}
      </button>

      {showSurface && (
        <section
          id={panelId}
          className="focus-media__surface"
          data-minimized={minimized ? 'true' : 'false'}
          aria-label={minimized ? 'Trình phát nhạc thu gọn' : 'Nhạc tập trung'}
        >
          {minimized && activeItem ? (
            <header className="focus-media__mini-header">
              <div className="focus-media__mini-title-wrap">
                <span className="focus-media__provider-badge">
                  {PROVIDER_LABELS[activeItem.provider]}
                </span>
                <p className="focus-media__mini-title" title={activeItem.title}>
                  {activeItem.title}
                </p>
              </div>
              <div className="focus-media__header-actions">
                <button
                  type="button"
                  className="focus-media__icon-btn"
                  aria-label="Mở rộng bảng nhạc"
                  title="Mở rộng"
                  onClick={() => setIsOpen(true)}
                >
                  <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="focus-media__icon-btn"
                  aria-label="Dừng phát nhạc"
                  title="Dừng phát"
                  onClick={handleStop}
                >
                  <X size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </header>
          ) : (
            <header className="focus-media__header">
              <div className="focus-media__title-group">
                <h2 className="focus-media__title">Nhạc tập trung</h2>
                {activeItem && isPlayerActive && (
                  <span className="focus-media__provider-badge">
                    {PROVIDER_LABELS[activeItem.provider]}
                  </span>
                )}
              </div>
              <div className="focus-media__header-actions">
                {isPlayerActive && activeItem && (
                  <button
                    type="button"
                    className="focus-media__icon-btn"
                    aria-label="Thu gọn thành trình phát nổi"
                    title="Thu gọn trình phát"
                    onClick={() => {
                      setIsOpen(false);
                      toggleRef.current?.focus();
                    }}
                  >
                    <ChevronDown size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="focus-media__icon-btn"
                  aria-label={isPlayerActive ? 'Dừng và đóng bảng nhạc' : 'Đóng bảng nhạc'}
                  title={isPlayerActive ? 'Dừng và đóng' : 'Đóng'}
                  onClick={() => {
                    if (isPlayerActive) {
                      setIsPlayerActive(false);
                    }
                    setIsOpen(false);
                    toggleRef.current?.focus();
                  }}
                >
                  <X size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </header>
          )}

          {isPlayerActive && activeItem && (
            <div className="focus-media__stage">
              <RoomMediaPlayerEmbed
                item={activeItem}
                hasNext={stored.queue.length > 1}
                onNext={handleNext}
                onEnded={handleNext}
              />
              {!minimized && (
                <div className="focus-media__now-bar">
                  <div className="focus-media__now-meta">
                    <p className="focus-media__now-title" title={activeItem.title}>
                      {activeItem.title}
                    </p>
                    <p className="focus-media__now-author">{activeItem.authorName}</p>
                  </div>
                  <div className="focus-media__now-actions">
                    {stored.queue.length > 1 && (
                      <>
                        <button
                          type="button"
                          className="focus-media__icon-btn"
                          aria-label="Bài trước"
                          title="Bài trước"
                          onClick={handlePrev}
                        >
                          <SkipBack size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="focus-media__icon-btn"
                          aria-label="Bài tiếp theo"
                          title="Bài tiếp theo"
                          onClick={handleNext}
                        >
                          <SkipForward size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <a
                      href={activeItem.canonicalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-media__icon-btn"
                      aria-label={`Mở trên ${PROVIDER_LABELS[activeItem.provider]}`}
                      title={`Mở trên ${PROVIDER_LABELS[activeItem.provider]}`}
                    >
                      <ExternalLink size={15} strokeWidth={2} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      className="focus-media__icon-btn focus-media__icon-btn--danger"
                      aria-label="Dừng phát"
                      title="Dừng phát"
                      onClick={handleStop}
                    >
                      <Square size={14} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {isOpen && (
            <div className="focus-media__panel-body">
              {!isPlayerActive && activeItem && (
                <div className="focus-media__resume-card">
                  <div className="focus-media__resume-meta">
                    <span className="focus-media__resume-label">Bài gần nhất</span>
                    <p className="focus-media__resume-title" title={activeItem.title}>
                      {activeItem.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="focus-media__resume-btn"
                    onClick={() => setIsPlayerActive(true)}
                  >
                    <Play size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>Phát</span>
                  </button>
                </div>
              )}

              {storageWarning && (
                <p className="focus-media__status-note" role="status">
                  Không lưu được hàng đợi vào trình duyệt này; danh sách chỉ giữ trong phiên hiện tại.
                </p>
              )}

              <div className="focus-media__tabs" role="tablist" aria-label="Nguồn nhạc">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'presets'}
                  className={`focus-media__tab${activeTab === 'presets' ? ' focus-media__tab--active' : ''}`}
                  onClick={() => setActiveTab('presets')}
                >
                  <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Gợi ý</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'link'}
                  className={`focus-media__tab${activeTab === 'link' ? ' focus-media__tab--active' : ''}`}
                  onClick={() => setActiveTab('link')}
                >
                  <Link2 size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Dán link</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'queue'}
                  className={`focus-media__tab${activeTab === 'queue' ? ' focus-media__tab--active' : ''}`}
                  onClick={() => setActiveTab('queue')}
                >
                  <ListMusic size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Hàng đợi ({stored.queue.length})</span>
                </button>
              </div>

              {activeTab === 'presets' && (
                <div className="focus-media__tab-content" role="tabpanel">
                  <ul className="focus-media__list">
                    {presets.map((item) => {
                      const isCurrent = activeItem?.id === item.id && isPlayerActive;
                      return (
                        <li
                          key={item.id}
                          className={`focus-media__item${isCurrent ? ' focus-media__item--active' : ''}`}
                        >
                          <button
                            type="button"
                            className="focus-media__item-play"
                            onClick={() => playItem(item)}
                          >
                            {item.thumbnailUrl ? (
                              <img
                                src={item.thumbnailUrl}
                                alt=""
                                className="focus-media__thumb"
                                loading="lazy"
                              />
                            ) : (
                              <span className="focus-media__thumb focus-media__thumb--fallback" aria-hidden="true">
                                <Music size={16} strokeWidth={1.9} />
                              </span>
                            )}
                            <span className="focus-media__item-text">
                              <span className="focus-media__item-title">{item.title}</span>
                              <span className="focus-media__item-sub">
                                {item.authorName} · {item.category ?? PROVIDER_LABELS[item.provider]}
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className="focus-media__icon-btn"
                            aria-label={`Thêm "${item.title}" vào hàng đợi`}
                            title="Thêm vào hàng đợi"
                            onClick={() => queueItem(item)}
                          >
                            <Plus size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {activeTab === 'link' && (
                <div className="focus-media__tab-content" role="tabpanel">
                  <form className="focus-media__link-form" onSubmit={handleFormSubmit} noValidate>
                    <label htmlFor={linkInputId} className="focus-media__field-label">
                      Đường dẫn YouTube, Spotify hoặc SoundCloud
                    </label>
                    <input
                      ref={linkInputRef}
                      id={linkInputId}
                      type="url"
                      className="focus-media__input"
                      placeholder="https://www.youtube.com/watch?v=..."
                      value={urlInput}
                      disabled={resolving}
                      onChange={(event) => {
                        setUrlInput(event.target.value);
                        if (linkError) setLinkError('');
                      }}
                    />
                    <p className="focus-media__hint">
                      Hỗ trợ link trực tiếp từ youtube.com, youtu.be, open.spotify.com và soundcloud.com (không hỗ trợ link rút gọn).
                    </p>
                    {linkError && (
                      <p className="focus-media__error" role="alert">
                        {linkError}
                      </p>
                    )}
                    <div className="focus-media__link-actions">
                      <button
                        type="submit"
                        className="focus-media__btn focus-media__btn--primary"
                        disabled={resolving}
                      >
                        <Play size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>{resolving ? 'Đang kiểm tra…' : 'Phát ngay'}</span>
                      </button>
                      <button
                        type="button"
                        className="focus-media__btn"
                        disabled={resolving}
                        onClick={() => void handleResolveSubmit('queue')}
                      >
                        <Plus size={15} strokeWidth={2} aria-hidden="true" />
                        <span>Thêm vào hàng đợi</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {activeTab === 'queue' && (
                <div className="focus-media__tab-content" role="tabpanel">
                  {stored.queue.length === 0 ? (
                    <div className="focus-media__empty">
                      <p>Hàng đợi đang trống.</p>
                      <p>Chọn nhanh ở tab Gợi ý hoặc dán đường dẫn bài hát để bắt đầu.</p>
                    </div>
                  ) : (
                    <>
                      <div className="focus-media__queue-bar">
                        <span>{stored.queue.length}/30 bài đã lưu</span>
                        <button
                          type="button"
                          className="focus-media__text-btn"
                          onClick={handleClearQueue}
                        >
                          Xóa tất cả
                        </button>
                      </div>
                      <ul className="focus-media__list">
                        {stored.queue.map((item) => {
                          const isCurrent = activeItem?.id === item.id;
                          return (
                            <li
                              key={item.id}
                              className={`focus-media__item${isCurrent ? ' focus-media__item--active' : ''}`}
                            >
                              <button
                                type="button"
                                className="focus-media__item-play"
                                onClick={() => playItem(item)}
                              >
                                {item.thumbnailUrl ? (
                                  <img
                                    src={item.thumbnailUrl}
                                    alt=""
                                    className="focus-media__thumb"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="focus-media__thumb focus-media__thumb--fallback" aria-hidden="true">
                                    <Music size={16} strokeWidth={1.9} />
                                  </span>
                                )}
                                <span className="focus-media__item-text">
                                  <span className="focus-media__item-title">{item.title}</span>
                                  <span className="focus-media__item-sub">
                                    {item.authorName} · {PROVIDER_LABELS[item.provider]}
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                className="focus-media__icon-btn focus-media__icon-btn--danger"
                                aria-label={`Xóa "${item.title}" khỏi hàng đợi`}
                                title="Xóa khỏi hàng đợi"
                                onClick={() => handleRemoveQueueItem(item.id)}
                              >
                                <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
