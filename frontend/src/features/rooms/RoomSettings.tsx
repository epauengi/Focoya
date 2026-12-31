import { RoomThumbnail } from './RoomThumbnail';
import { PersonalScenePicker, type SceneLibrary } from './PersonalScene';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  HelpCircle,
  LayoutGrid,
  Palette,
  RotateCcw,
  Settings,
  Timer,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { profileQuery } from '../profile/profileQueries';
import { PomodoroSettings } from './PomodoroSettings';
import { readAmbientVolume } from './ambientAudio';
import {
  getNotificationPermissionState,
  requestNotificationPermission,
  type NotificationPermissionState,
  type PomodoroDurations,
} from './pomodoroPreferences';
import { BUNDLED_WALLPAPERS, type WallpaperOption } from './roomPreferences';
import './settings.css';

export type SettingsTab = 'theme' | 'timer' | 'account' | 'help';

export type LocalResetResult = {
  ok?: boolean;
  preservedActive?: boolean;
} | void;

const formatNumber = new Intl.NumberFormat('vi-VN').format;

const TAB_HEADER: Record<SettingsTab, { title: string; desc: string }> = {
  theme: {
    title: 'Chủ đề & Không gian',
    desc: 'Tùy chỉnh khung cảnh, âm thanh nền và thông báo trên thiết bị này.',
  },
  timer: {
    title: 'Bộ hẹn giờ Pomodoro',
    desc: 'Chọn nhịp gợi ý hoặc tùy chỉnh thời lượng học và nghỉ theo phút.',
  },
  account: {
    title: 'Tài khoản',
    desc: 'Xem thông tin hồ sơ hiện tại hoặc quản lý phiên đăng nhập.',
  },
  help: {
    title: 'Trợ giúp',
    desc: 'Mẹo học tập ngắn gọn và giải đáp các câu hỏi thường gặp.',
  },
};

export function RoomSettings(props: {
  library: SceneLibrary;
  initialTab: SettingsTab;
  wallpaper: string;
  onWallpaperChange: (src: string) => boolean | void;
  ambientVolume: number;
  onAmbientVolumeChange: (volume: number) => boolean | void;
  notifications: boolean;
  onNotificationsChange: (value: boolean) => boolean | void;
  autoStart: boolean;
  onAutoStartChange: (value: boolean) => boolean | void;
  durations: PomodoroDurations;
  onDurationsChange: (next: PomodoroDurations) => boolean | void;
  timerPending?: boolean;
  authenticated: boolean;
  userId?: string;
  displayName: string;
  email: string;
  avatarKey?: string | null;
  onResetLocalSettings: () => LocalResetResult;
  onClose: () => void;
  onSignOut: () => Promise<boolean> | boolean | void;
  notify: (message: string) => void;
}) {
  const {
    initialTab,
    wallpaper,
    onWallpaperChange,
    ambientVolume,
    onAmbientVolumeChange,
    notifications,
    onNotificationsChange,
    autoStart,
    onAutoStartChange,
    durations,
    onDurationsChange,
    timerPending = false,
    authenticated,
    userId,
    displayName,
    email,
    avatarKey,
    onResetLocalSettings,
    onClose,
    onSignOut,
    notify,
  } = props;

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermissionState());
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const volumeId = useId();

  const accountQuery = useQuery({
    ...profileQuery(userId),
    enabled: authenticated && Boolean(userId) && activeTab === 'account',
  });
  const profile = accountQuery.data;

  const pushStatus = (msg: string) => {
    setStatusMessage(msg);
    notify(msg);
  };

  useEffect(() => {
    const syncPermission = () => {
      setNotificationPermission(getNotificationPermissionState());
    };
    syncPermission();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncPermission();
      }
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  async function handleNotificationsToggle() {
    if (requestingPermission) return;
    const next = !notifications;
    const persisted = onNotificationsChange(next);
    const localOnlySuffix = persisted === false ? ' (chỉ áp dụng phiên này)' : '';
    if (!next) {
      pushStatus(`Đã tắt thông báo trình duyệt${localOnlySuffix}.`);
      return;
    }

    const current = getNotificationPermissionState();
    setNotificationPermission(current);
    if (current === 'default') {
      setRequestingPermission(true);
      try {
        const nextPermission = await requestNotificationPermission();
        setNotificationPermission(nextPermission);
        if (nextPermission === 'granted') {
          pushStatus(`Đã bật thông báo trình duyệt${localOnlySuffix}.`);
        } else if (nextPermission === 'denied') {
          pushStatus(`Trình duyệt đang chặn thông báo${localOnlySuffix}.`);
        } else {
          pushStatus(`Đã bật tùy chọn thông báo${localOnlySuffix}.`);
        }
      } finally {
        setRequestingPermission(false);
      }
      return;
    }

    if (current === 'denied') {
      pushStatus(`Trình duyệt đang chặn thông báo${localOnlySuffix}.`);
      return;
    }

    if (current === 'unsupported') {
      pushStatus(`Trình duyệt không hỗ trợ thông báo hệ thống${localOnlySuffix}.`);
      return;
    }

    pushStatus(`Đã bật thông báo trình duyệt${localOnlySuffix}.`);
  }

  const notificationGuidance =
    notificationPermission === 'granted'
      ? 'Đã cấp quyền thông báo.'
      : notificationPermission === 'denied'
        ? 'Đang bị chặn — bật lại trong cài đặt trình duyệt nếu cần.'
        : notificationPermission === 'default'
          ? 'Bật công tắc để trình duyệt hỏi quyền thông báo.'
          : 'Trình duyệt không hỗ trợ thông báo hệ thống.';

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => {
      setStatusMessage(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    if (!dialog.open) {
      dialog.showModal();
    }

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    dialog.addEventListener('cancel', handleCancel);

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      if (dialog.open) {
        dialog.close();
      }
      previouslyFocused?.focus();
    };
  }, [onClose]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return;

    const rect = dialog.getBoundingClientRect();
    const isInside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;

    if (!isInside) {
      onClose();
    }
  };

  const isWallpaperSelected = (opt: WallpaperOption) => {
    if (props.library.scene?.enabled) return false;
    if (!wallpaper) {
      return opt.src === '';
    }
    return wallpaper === opt.src;
  };

  function handleResetAllLocal() {
    const result = onResetLocalSettings();
    setNotificationPermission(getNotificationPermissionState());
    const preserved = Boolean(result?.preservedActive || timerPending);
    if (result && result.ok === false) {
      pushStatus(
        preserved
          ? 'Đã đặt lại giao diện cho phiên này; giữ nguyên thời lượng đang chạy.'
          : 'Đã đặt lại cài đặt cho phiên này.',
      );
      return;
    }
    if (preserved) {
      pushStatus('Đã đặt lại hình nền, âm lượng và thông báo; giữ nguyên thời lượng đang chạy.');
      return;
    }
    pushStatus('Đã khôi phục cài đặt mặc định.');
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const signedOut = await onSignOut();
      if (signedOut !== false) {
        onClose();
      }
    } finally {
      setSigningOut(false);
    }
  }

  const resolvedDisplayName = profile?.displayName ?? displayName;
  const resolvedEmail = profile?.email ?? email;
  const resolvedAvatarKey = profile ? profile.avatarKey : avatarKey;
  const tabMeta = TAB_HEADER[activeTab];

  return (
    <dialog
      ref={dialogRef}
      className="room-settings"
      onClick={handleBackdropClick}
      aria-label="Cài đặt phòng học"
    >
      <div className="room-settings-layout">
        <aside className="room-settings-sidebar" aria-label="Danh mục cài đặt">
          <div className="room-settings-sidebar-top">
            <h2 className="room-settings-sidebar-heading">
              <Settings size={16} strokeWidth={2} aria-hidden="true" />
              <span>Cài đặt</span>
            </h2>
            <button
              type="button"
              className="room-settings-close-btn room-settings-close-btn--mobile"
              onClick={onClose}
              aria-label="Đóng cài đặt"
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          <nav className="room-settings-nav" aria-label="Các mục thiết lập">
            <button
              type="button"
              aria-pressed={activeTab === 'theme'}
              className={`room-settings-tab-btn ${activeTab === 'theme' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('theme')}
            >
              <Palette size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>Chủ đề</span>
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'timer'}
              className={`room-settings-tab-btn ${activeTab === 'timer' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('timer')}
            >
              <Timer size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>Hẹn giờ</span>
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'account'}
              className={`room-settings-tab-btn ${activeTab === 'account' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('account')}
            >
              <User size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>Tài khoản</span>
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'help'}
              className={`room-settings-tab-btn ${activeTab === 'help' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('help')}
            >
              <HelpCircle size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>Trợ giúp</span>
            </button>
          </nav>
          <p className="room-settings-sidebar-foot">Lưu cục bộ trên thiết bị này</p>
        </aside>

        <div className="room-settings-main">
          <header className="room-settings-panel-bar">
            <div className="room-settings-panel-header">
              <h3 className="room-settings-title">{tabMeta.title}</h3>
              <p className="room-settings-desc">{tabMeta.desc}</p>
            </div>
            <button
              type="button"
              className="room-settings-close-btn room-settings-close-btn--desktop"
              onClick={onClose}
              aria-label="Đóng cài đặt"
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </header>

          {statusMessage && (
            <div role="status" aria-live="polite" className="room-settings-status-toast">
              <Check size={14} strokeWidth={2.5} aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          <main className="room-settings-content">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'theme' && (
                  <section aria-label="Chủ đề và giao diện">
                    <div className="room-settings-section">
                      <h4 className="room-settings-section-title">Hình nền phòng học</h4>
                      <div className="room-settings-wall-grid" aria-label="Lựa chọn hình nền">
                        {BUNDLED_WALLPAPERS.map((item) => {
                          const selected = isWallpaperSelected(item);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={selected}
                              className={`room-settings-wall-btn ${selected ? 'room-settings-wall-btn--active' : ''}`}
                              onClick={() => {
                                const persisted = onWallpaperChange(item.src);
                                pushStatus(
                                  persisted === false
                                    ? `Đã chọn hình nền ${item.name} cho phiên này.`
                                    : `Đã đổi hình nền: ${item.name}.`,
                                );
                              }}
                            >
                              {item.preview ? (
                                <RoomThumbnail
                                  src={item.preview}
                                  alt=""
                                  className="room-settings-wall-img"
                                />
                              ) : (
                                <div className="room-settings-wall-auto" aria-hidden="true">
                                  <LayoutGrid size={18} strokeWidth={1.7} />
                                </div>
                              )}
                              <span className="room-settings-wall-scrim" aria-hidden="true" />
                              {selected && (
                                <span className="room-settings-wall-check" aria-hidden="true">
                                  <Check size={12} strokeWidth={2.8} />
                                </span>
                              )}
                              <span className="room-settings-wall-label">{item.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="room-settings-section">
                      {authenticated ? <PersonalScenePicker library={props.library} /> :
                        <p>Đăng nhập để lưu hình nền cá nhân trên thiết bị này.</p>}
                    </div>
                    <div className="room-settings-section">
                      <h4 className="room-settings-section-title">Tùy chọn phiên học</h4>
                      <div className="room-settings-row-list">
                        <div className="room-settings-toggle-row">
                          <div className="room-settings-toggle-text">
                            <span className="room-settings-toggle-label">Thông báo khi hết giờ</span>
                            <span className="room-settings-toggle-hint">
                              Nhận thông báo trên trình duyệt khi hết giờ Pomodoro.
                            </span>
                            <span
                              className={`room-settings-toggle-guidance${
                                notificationPermission === 'denied' || notificationPermission === 'unsupported'
                                  ? ' room-settings-toggle-guidance--warn'
                                  : ''
                              }`}
                            >
                              {notificationGuidance}
                            </span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={notifications}
                            disabled={requestingPermission}
                            className="room-settings-switch"
                            onClick={() => {
                              void handleNotificationsToggle();
                            }}
                            aria-label="Bật hoặc tắt thông báo trình duyệt khi hết phiên"
                          >
                            <span className="room-settings-switch-thumb" />
                          </button>
                        </div>

                        <div className="room-settings-toggle-row">
                          <div className="room-settings-toggle-text">
                            <span className="room-settings-toggle-label">Tự động chuyển phiên</span>
                            <span className="room-settings-toggle-hint">
                              {timerPending
                                ? 'Kết thúc phiên hiện tại để thay đổi.'
                                : 'Tự động chạy phiên tiếp theo khi hết giờ.'}
                            </span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={autoStart}
                            disabled={timerPending}
                            className="room-settings-switch"
                            onClick={() => {
                              if (timerPending) return;
                              const next = !autoStart;
                              const persisted = onAutoStartChange(next);
                              const suffix = persisted === false ? ' cho phiên này' : '';
                              pushStatus(next ? `Đã bật tự động chuyển phiên${suffix}.` : `Đã tắt tự động chuyển phiên${suffix}.`);
                            }}
                            aria-label="Bật hoặc tắt tự động bắt đầu phiên kế tiếp"
                          >
                            <span className="room-settings-switch-thumb" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="room-settings-section">
                      <div className="room-settings-sound-section">
                        <div className="room-settings-sound-header">
                          <div className="room-settings-sound-meta">
                            <h4 className="room-settings-subheading room-settings-subheading--icon">
                              <Volume2 size={16} strokeWidth={2} aria-hidden="true" />
                              <span>Âm thanh nền</span>
                            </h4>
                            <p className="room-settings-field-hint">
                              Dùng chung với nút âm thanh trong phòng học.
                            </p>
                          </div>
                          <span className="room-settings-volume-value" aria-hidden="true">
                            {ambientVolume}%
                          </span>
                        </div>

                        <label htmlFor={volumeId} className="room-settings-sr-only">
                          Âm lượng âm thanh nền
                        </label>
                        <input
                          id={volumeId}
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={ambientVolume}
                          style={{ '--volume-pct': `${ambientVolume}%` } as CSSProperties}
                          aria-valuetext={`${ambientVolume}%`}
                          onChange={(e) => {
                            const next = readAmbientVolume(e.target.valueAsNumber);
                            const persisted = onAmbientVolumeChange(next);
                            if (persisted === false) {
                              pushStatus('Đã đổi âm lượng cho phiên này.');
                            }
                          }}
                          className="room-settings-range"
                        />
                      </div>
                    </div>

                    <div className="room-settings-reset-card">
                      <div className="room-settings-reset-text">
                        <h4 className="room-settings-subheading">Đặt lại mặc định</h4>
                        <p className="room-settings-field-hint">
                          Khôi phục hình nền, âm lượng và cài đặt Pomodoro về mặc định.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="room-settings-timer-reset"
                        onClick={handleResetAllLocal}
                      >
                        <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                        <span>Khôi phục mặc định</span>
                      </button>
                    </div>
                  </section>
                )}

                {activeTab === 'timer' && (
                  <PomodoroSettings
                    durations={durations}
                    onDurationsChange={onDurationsChange}
                    disabled={timerPending}
                    onStatus={pushStatus}
                  />
                )}

                {activeTab === 'account' && (
                  <section aria-label="Tài khoản người dùng">
                    {!authenticated ? (
                      <div className="room-settings-account-card">
                        <p className="room-settings-desc">
                          Bạn chưa đăng nhập. Cài đặt hiện tại vẫn được lưu trên trình duyệt này.
                        </p>
                        <div className="room-settings-form-actions">
                          <Link
                            to="/login"
                            className="room-settings-btn-primary room-settings-link-btn"
                            onClick={onClose}
                          >
                            Đăng nhập
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="room-settings-account-card">
                        <div className="room-settings-account-summary">
                          <ProfileAvatar
                            className="room-settings-account-avatar"
                            avatarKey={resolvedAvatarKey}
                            displayName={resolvedDisplayName}
                          />
                          <div className="room-settings-account-identity">
                            <strong className="room-settings-account-name">
                              {resolvedDisplayName || 'Chưa đặt tên'}
                            </strong>
                            <span className="room-settings-account-email">
                              {resolvedEmail || '—'}
                            </span>
                            {profile && (
                              <span className="room-settings-account-level">
                                Cấp {formatNumber(profile.level)} · {formatNumber(profile.totalXp)} XP
                              </span>
                            )}
                          </div>
                        </div>

                        {accountQuery.isPending && !profile && (
                          <p className="room-settings-field-hint" role="status">
                            Đang tải hồ sơ…
                          </p>
                        )}

                        {accountQuery.isError && (
                          <div className="room-settings-account-error" role="alert">
                            <span>
                              {accountQuery.error instanceof Error
                                ? accountQuery.error.message
                                : 'Không thể tải thông tin hồ sơ.'}
                            </span>
                            <button
                              type="button"
                              className="room-settings-timer-reset"
                              onClick={() => {
                                void accountQuery.refetch();
                              }}
                            >
                              Thử lại
                            </button>
                          </div>
                        )}

                        <dl className="room-settings-account-meta">
                          <div className="room-settings-account-row">
                            <dt>Email</dt>
                            <dd>{resolvedEmail || '—'}</dd>
                          </div>
                          <div className="room-settings-account-row">
                            <dt>Giới thiệu</dt>
                            <dd>
                              {profile
                                ? profile.bio?.trim() || 'Chưa có giới thiệu.'
                                : accountQuery.isPending
                                  ? 'Đang tải…'
                                  : 'Chưa có giới thiệu.'}
                            </dd>
                          </div>
                        </dl>

                        <div className="room-settings-form-actions">
                          <Link
                            to="/profile"
                            className="room-settings-btn-primary room-settings-link-btn"
                            onClick={onClose}
                          >
                            Mở hồ sơ
                          </Link>
                          <button
                            type="button"
                            className="room-settings-btn-danger"
                            disabled={signingOut}
                            onClick={() => {
                              void handleSignOut();
                            }}
                          >
                            {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {activeTab === 'help' && (
                  <section aria-label="Trung tâm trợ giúp">
                    <div className="room-settings-help-section">
                      <h4 className="room-settings-section-title">Mẹo học tập hiệu quả</h4>
                      <ul className="room-settings-guide-list">
                        <li>Ghi nhanh mục tiêu cần làm trong mục Công việc ở góc dưới bên trái.</li>
                        <li>Bắt đầu chu kỳ Pomodoro (25 phút tập trung, 5 phút nghỉ ngắn).</li>
                        <li>Chọn không gian và âm thanh nền giúp bạn dễ tập trung nhất.</li>
                        <li>Hoàn thành phiên học để tích lũy XP và giữ chuỗi ngày học.</li>
                      </ul>
                    </div>

                    <div className="room-settings-help-section">
                      <h4 className="room-settings-section-title">Câu hỏi thường gặp</h4>
                      <div className="room-settings-faq-list">
                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Làm sao để bắt đầu đếm giờ Pomodoro?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Chuyển sang mục Pomodoro ở giữa màn hình và nhấn Bắt đầu. Bạn có thể tùy chỉnh thời lượng trong tab Hẹn giờ.
                          </p>
                        </details>

                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Cách tính XP khi học là gì?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Mỗi phút tập trung từ 5 đến 60 phút được tính 1 XP khi bạn hoàn thành hoặc nhấn Kết thúc phiên học. Các phiên nghỉ không tính XP.
                          </p>
                        </details>

                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Vì sao không thấy camera của bạn học?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Focoya không dùng camera hay micro để giữ không gian học tập nhẹ nhàng và riêng tư. Bạn chỉ thấy trạng thái học và trò chuyện bằng chữ cùng mọi người.
                          </p>
                        </details>

                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Trạng thái của tôi trong phòng cập nhật thế nào?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Khi chạy Pomodoro, trạng thái tự động chuyển sang Đang học hoặc Đang nghỉ. Khi không chạy đồng hồ, bạn có thể tự đổi trong danh sách thành viên.
                          </p>
                        </details>

                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Làm sao bật âm thanh nền?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Nhấn biểu tượng đám mây ở thanh công cụ bên dưới rồi chọn Phát. Bạn có thể đổi loại âm thanh và điều chỉnh âm lượng tùy thích.
                          </p>
                        </details>

                        <details className="room-settings-faq-item">
                          <summary className="room-settings-faq-summary">
                            <span>Dữ liệu nào được lưu lại?</span>
                            <ChevronDown size={16} strokeWidth={2} className="room-settings-faq-chevron" aria-hidden="true" />
                          </summary>
                          <p className="room-settings-faq-answer">
                            Hồ sơ, lịch sử phiên học và XP được lưu vào tài khoản. Hình nền, âm lượng và thời lượng Pomodoro được lưu trên trình duyệt này, còn danh sách công việc chỉ lưu trong lúc bạn ở phòng.
                          </p>
                        </details>
                      </div>
                    </div>

                    <div className="room-settings-contact-box">
                      <div className="room-settings-contact-text">
                        <h5 className="room-settings-contact-title">Focoya — Không gian tự học trực tuyến</h5>
                        <p className="room-settings-contact-desc">
                          Phát triển bởi nhóm sinh viên Trường Đại học Công nghệ Thông tin (ĐHQG-HCM).
                        </p>
                      </div>
                      <button
                        type="button"
                        className="room-settings-btn-feedback"
                        onClick={() => pushStatus('Cảm ơn bạn đã góp ý cho Focoya.')}
                      >
                        Gửi phản hồi
                      </button>
                    </div>
                  </section>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </dialog>
  );
}
