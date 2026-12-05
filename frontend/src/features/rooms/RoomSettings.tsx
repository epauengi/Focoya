import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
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

export function RoomSettings(props: {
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
    const localOnlySuffix = persisted === false ? ' (chỉ áp dụng phiên hiện tại — không thể lưu cục bộ)' : '';
    if (!next) {
      pushStatus(
        persisted === false
          ? 'Đã tắt thông báo trình duyệt cho phiên hiện tại — không thể lưu cục bộ; kết quả phiên học trong phòng vẫn hiển thị'
          : 'Đã tắt thông báo trình duyệt; kết quả phiên học trong phòng vẫn hiển thị',
      );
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
          pushStatus(`Đã bật thông báo trình duyệt và giữ phản hồi trong phòng${localOnlySuffix}`);
        } else if (nextPermission === 'denied') {
          pushStatus(`Quyền thông báo trình duyệt bị chặn; chỉ hiển thị phản hồi trong phòng${localOnlySuffix}`);
        } else {
          pushStatus(`Đã bật tùy chọn thông báo trình duyệt (chưa cấp quyền hệ thống)${localOnlySuffix}`);
        }
      } finally {
        setRequestingPermission(false);
      }
      return;
    }

    if (current === 'denied') {
      pushStatus(`Quyền thông báo trình duyệt đang bị chặn; chỉ hiển thị phản hồi trong phòng${localOnlySuffix}`);
      return;
    }

    if (current === 'unsupported') {
      pushStatus(`Trình duyệt không hỗ trợ thông báo hệ thống; phản hồi trong phòng vẫn hoạt động${localOnlySuffix}`);
      return;
    }

    pushStatus(`Đã bật thông báo trình duyệt${localOnlySuffix}`);
  }

  const notificationGuidance =
    notificationPermission === 'granted'
      ? 'Trình duyệt đã cấp quyền thông báo hệ thống.'
      : notificationPermission === 'denied'
        ? 'Quyền thông báo trình duyệt đang bị chặn. Hãy bật lại trong cài đặt trang web; phản hồi kết quả phiên học trong phòng vẫn luôn hiển thị.'
        : notificationPermission === 'default'
          ? 'Chưa cấp quyền thông báo trình duyệt. Bật công tắc để trình duyệt hỏi quyền.'
          : 'Trình duyệt không hỗ trợ thông báo hệ thống; phản hồi kết quả phiên học trong phòng vẫn hoạt động.';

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
          ? 'Đã đặt lại cài đặt cho phiên hiện tại (trình duyệt chặn lưu cục bộ); giữ thời lượng và tự động chuyển phiên vì phiên hẹn giờ đang hoạt động'
          : 'Đã đặt lại cài đặt cho phiên hiện tại — trình duyệt chặn lưu bộ nhớ cục bộ',
      );
      return;
    }
    if (preserved) {
      pushStatus('Đã đặt lại hình nền, âm lượng và thông báo; giữ thời lượng và tự động chuyển phiên vì phiên hẹn giờ đang hoạt động');
      return;
    }
    pushStatus('Đã đặt lại toàn bộ tùy chọn cục bộ trên trình duyệt về mặc định');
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

  return (
    <dialog
      ref={dialogRef}
      className="room-settings"
      onClick={handleBackdropClick}
      aria-label="Cài đặt phòng học"
    >
      <div className="room-settings-layout">
        <button
          type="button"
          className="room-settings-close-btn"
          onClick={onClose}
          aria-label="Đóng cài đặt"
        >
          <span aria-hidden="true">&times;</span>
        </button>

        {statusMessage && (
          <div role="status" aria-live="polite" className="room-settings-status-toast">
            {statusMessage}
          </div>
        )}

        <aside className="room-settings-sidebar" aria-label="Danh mục cài đặt">
          <h2 className="room-settings-sidebar-heading">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Cài đặt</span>
          </h2>
          <nav className="room-settings-nav" aria-label="Các mục thiết lập">
            <button
              type="button"
              aria-pressed={activeTab === 'theme'}
              className={`room-settings-tab-btn ${activeTab === 'theme' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('theme')}
            >
              Chủ đề
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'timer'}
              className={`room-settings-tab-btn ${activeTab === 'timer' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('timer')}
            >
              Hẹn giờ
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'account'}
              className={`room-settings-tab-btn ${activeTab === 'account' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('account')}
            >
              Tài khoản
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'help'}
              className={`room-settings-tab-btn ${activeTab === 'help' ? 'room-settings-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('help')}
            >
              Trợ giúp
            </button>
          </nav>
        </aside>

        <main className="room-settings-content">
          {activeTab === 'theme' && (
            <section aria-label="Chủ đề và giao diện">
              <div className="room-settings-panel-header">
                <h3 className="room-settings-title">Chủ đề &amp; Không gian</h3>
                <p className="room-settings-desc">
                  Tùy chỉnh hình nền, âm lượng âm thanh nền và thông báo trình duyệt trên thiết bị này.
                </p>
              </div>

              <hr className="room-settings-divider" />

              <h4 className="room-settings-section-title">Bộ hình nền không gian</h4>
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
                        if (persisted === false) {
                          pushStatus(`Đã chọn hình nền (${item.name}) cho phiên hiện tại — không thể lưu cục bộ`);
                        } else {
                          pushStatus(`Đã chuyển hình nền: ${item.name}`);
                        }
                      }}
                    >
                      {item.preview ? (
                        <img
                          src={item.preview}
                          alt=""
                          className="room-settings-wall-img"
                          loading="lazy"
                        />
                      ) : (
                        <div className="room-settings-wall-fallback" />
                      )}
                      <span className="room-settings-wall-label">{item.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="room-settings-toggle-group">
                <div className="room-settings-toggle-row">
                  <div className="room-settings-toggle-text">
                    <span className="room-settings-toggle-label">Thông báo trình duyệt khi hết phiên</span>
                    <span className="room-settings-toggle-hint">
                      Gửi thông báo hệ thống của trình duyệt khi Pomodoro kết thúc. Kết quả phiên học, XP và lỗi trong phòng vẫn luôn hiển thị để bạn theo dõi trạng thái.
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
                    <span className="room-settings-toggle-label">Bộ hẹn giờ tự động</span>
                    <span className="room-settings-toggle-hint">
                      {timerPending
                        ? 'Đang tạm khóa khi phiên hẹn giờ đang hoạt động hoặc chưa kết thúc.'
                        : 'Tự động bắt đầu phiên tiếp theo khi kết thúc phân đoạn'}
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
                      if (persisted === false) {
                        pushStatus(
                          next
                            ? 'Đã bật tự động chuyển phiên cho phiên hiện tại — không thể lưu cục bộ'
                            : 'Đã tắt tự động chuyển phiên cho phiên hiện tại — không thể lưu cục bộ',
                        );
                      } else {
                        pushStatus(next ? 'Đã bật tự động chuyển phiên' : 'Đã tắt tự động chuyển phiên');
                      }
                    }}
                    aria-label="Bật hoặc tắt tự động bắt đầu phiên kế tiếp"
                  >
                    <span className="room-settings-switch-thumb" />
                  </button>
                </div>
              </div>

              <div className="room-settings-sound-section">
                <div className="room-settings-sound-header">
                  <h4 className="room-settings-subheading">Âm thanh nền (Ambient)</h4>
                  <span className="room-settings-volume-value" aria-hidden="true">
                    {ambientVolume}%
                  </span>
                </div>
                <p className="room-settings-desc">
                  Đồng bộ trực tiếp với nút hình mây trong phòng học. Chỉ phát khi bạn bấm Phát.
                </p>

                <div className="room-settings-field">
                  <label htmlFor={volumeId} className="room-settings-field-label">
                    Âm lượng âm thanh nền
                  </label>
                  <input
                    id={volumeId}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={ambientVolume}
                    aria-valuetext={`${ambientVolume}%`}
                    onChange={(e) => {
                      const next = readAmbientVolume(e.target.valueAsNumber);
                      const persisted = onAmbientVolumeChange(next);
                      if (persisted === false) {
                        pushStatus('Đã đổi âm lượng cho phiên hiện tại — không thể lưu cục bộ');
                      }
                    }}
                    className="room-settings-range"
                  />
                </div>

                <p className="room-settings-field-hint">
                  Chuông báo riêng khi hết giờ Pomodoro hiện chưa hỗ trợ; sử dụng thông báo trình duyệt và phản hồi trong phòng.
                </p>
              </div>

              <hr className="room-settings-divider" />

              <div className="room-settings-reset-card">
                <div className="room-settings-reset-text">
                  <h4 className="room-settings-subheading">Đặt lại tùy chọn trình duyệt</h4>
                  <p className="room-settings-field-hint">
                    Khôi phục hình nền (Theo phòng), âm lượng nền (35%), thông báo trình duyệt và cài đặt Pomodoro mặc định trên trình duyệt này. Khi đang có phiên học chưa kết thúc, thời lượng và tự động chuyển phiên được giữ nguyên để không làm gián đoạn phiên.
                  </p>
                </div>
                <button
                  type="button"
                  className="room-settings-timer-reset"
                  onClick={handleResetAllLocal}
                >
                  Khôi phục mặc định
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
              <div className="room-settings-panel-header">
                <h3 className="room-settings-title">Tài khoản người dùng</h3>
                <p className="room-settings-desc">
                  Thông tin chỉ đọc từ hồ sơ của bạn. Chỉnh sửa tên hiển thị, giới thiệu và ảnh đại diện tại trang Hồ sơ.
                </p>
              </div>

              {!authenticated ? (
                <div className="room-settings-account-card">
                  <p className="room-settings-desc">
                    Bạn chưa đăng nhập. Tùy chọn giao diện và bộ hẹn giờ vẫn được lưu cục bộ trên trình duyệt này.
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
                      Đang tải chi tiết hồ sơ…
                    </p>
                  )}

                  {accountQuery.isError && (
                    <div className="room-settings-account-error" role="alert">
                      <span>
                        {accountQuery.error instanceof Error
                          ? accountQuery.error.message
                          : 'Không thể tải đầy đủ thông tin hồ sơ.'}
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
                            : 'Chưa có dữ liệu giới thiệu.'}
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
                      {signingOut ? 'Đang xử lý…' : 'Đăng xuất'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'help' && (
            <section aria-label="Trung tâm trợ giúp">
              <div className="room-settings-panel-header">
                <h3 className="room-settings-title">Trung tâm trợ giúp</h3>
                <p className="room-settings-desc">
                  Hướng dẫn sử dụng và câu hỏi thường gặp về Focoya
                </p>
              </div>

              <div className="room-settings-help-container">
                <details className="room-settings-accordion">
                  <summary className="room-settings-accordion-summary">
                    <span className="room-settings-accordion-icon" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
                        <path d="M6 6h10" />
                        <path d="M6 10h10" />
                      </svg>
                    </span>
                    <span>Hướng dẫn học tập hiệu quả</span>
                  </summary>
                  <div className="room-settings-accordion-body">
                    <ul className="room-settings-guide-list">
                      <li>Lập kế hoạch các công việc cần hoàn thành trong danh sách Công việc.</li>
                      <li>Khởi động chu kỳ Pomodoro chuẩn (25 phút tập trung, 5 phút giải lao).</li>
                      <li>Lựa chọn không gian và hình nền làm việc phù hợp với tâm trạng.</li>
                      <li>Theo dõi tiến độ hoàn thành các phân đoạn tập trung trong phiên.</li>
                    </ul>
                  </div>
                </details>

                <details className="room-settings-accordion" open>
                  <summary className="room-settings-accordion-summary">
                    <span className="room-settings-accordion-icon" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                      </svg>
                    </span>
                    <span>Câu hỏi thường gặp (FAQ)</span>
                  </summary>
                  <div className="room-settings-accordion-body">
                    <div className="room-settings-faq-list">
                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">1</span> Tại sao đồng hồ đếm ngược không chạy?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Hãy nhấn nút &quot;Bắt đầu&quot; (Play) trên thanh điều khiển Pomodoro. Bộ đếm thời gian được thực thi trực tiếp trên trình duyệt của bạn.
                        </p>
                      </details>

                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">2</span> Hoàn thành phiên nhưng không nhận được XP?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Máy chủ chỉ cấp XP cho phiên Focus ghi nhận từ 5 phút, tối đa 60 phút; mỗi phút được ghi nhận tương ứng 1 XP. Break không có XP. Tạm dừng đồng hồ không dừng thời gian máy chủ. Kết quả chưa xác nhận không được coi là đã lưu; xem thông báo của Pomodoro và hồ sơ sau khi kết thúc.
                        </p>
                      </details>

                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">3</span> Tại sao chưa thấy camera của thành viên khác?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Phiên bản hiện tại tập trung vào phòng học tĩnh, đồng bộ hiện diện và StudySession; chưa tích hợp WebRTC để truyền phát luồng video giữa các thành viên.
                        </p>
                      </details>

                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">4</span> Trạng thái STUDYING / BREAK nghĩa là gì?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Pomodoro điều khiển trạng thái khi có phiên: Focus đang chạy là STUDYING, nghỉ là BREAK, tạm dừng hoặc kết thúc là IDLE. Ngoài phiên bạn có thể chọn thủ công trong bảng thành viên. Avatar chỉ hiển thị snapshot đã được máy chủ xác nhận; trạng thái dùng chung giữa các tab của cùng tài khoản.
                        </p>
                      </details>

                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">5</span> Cách bật âm thanh nền thiên nhiên (Ambient)?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Trong phòng học, mở nút hình mây rồi chọn Phát. Bạn có thể đổi âm thanh, chỉnh âm lượng (dùng chung với Cài đặt) hoặc tắt tiếng; rời phòng sẽ dừng âm thanh và không tự phát lại khi tải trang.
                        </p>
                      </details>

                      <details className="room-settings-faq-item">
                        <summary className="room-settings-faq-summary">
                          <span className="room-settings-faq-badge">6</span> Dữ liệu nào được lưu sau khi tải lại trang?
                        </summary>
                        <p className="room-settings-faq-answer">
                          Danh sách công việc trong phòng chỉ lưu tạm theo phiên làm việc. Hình nền, âm lượng nền và cài đặt Pomodoro được lưu cục bộ trên trình duyệt. Hồ sơ, StudySession và XP được lưu trên máy chủ.
                        </p>
                      </details>
                    </div>
                  </div>
                </details>

                <div className="room-settings-contact-box">
                  <div className="room-settings-contact-text">
                    <h5 className="room-settings-contact-title">Đồ án môn học SE347 - UIT</h5>
                    <p className="room-settings-contact-desc">
                      Không gian tự học trực tuyến Focoya — Phát triển bởi nhóm sinh viên Trường Đại học Công nghệ Thông tin (ĐHQG-HCM).
                    </p>
                  </div>
                  <button
                    type="button"
                    className="room-settings-btn-feedback"
                    onClick={() => pushStatus('Cảm ơn bạn đã trải nghiệm bản thử nghiệm đồ án SE347!')}
                  >
                    Gửi phản hồi nhanh
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>
    </dialog>
  );
}
