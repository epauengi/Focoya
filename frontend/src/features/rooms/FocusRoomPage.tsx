import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import type { ReactNode } from 'react';
import { Check, Eye, EyeOff, Image as ImageIcon } from 'lucide-react';
import { type Room, type RoomTheme } from './rooms';
import { usePomodoro } from './usePomodoro';
import { dashboardKeys } from '../dashboard/dashboardQueries';
import { profileQuery } from '../profile/profileQueries';
import { characterKey } from '../character/characterQueries';
import { getSession } from '../../auth/session';
import { useRoomPreferences } from './RoomsLayout';
import {
  TIMER_MODES,
  formatCountdown,
} from './rooms';
import './focus-room.css';
import { useQueryClient } from '@tanstack/react-query';
import { useAccessibleRoom } from './useAccessibleRoom';
import { PrivateRoomGate } from './PrivateRoomGate';
import { ApiError } from '../../auth/session';
import { RoomQueryState } from './RoomQueryState';
import { RoomPresence, useTimerPresence } from './RoomPresence';
import { RoomChat } from './RoomChatPanel';
import { RoomScene } from './RoomSceneLayer';
import { RoomThumbnail } from './RoomThumbnail';
import { AmbientAudioControls } from './AmbientAudioControls';
import { RoomMediaControls } from './RoomMediaControls';
import { RoomStickerControls, RoomStickerStage } from './RoomStickerControls';
import { RoomPinnedWishNote, RoomWishControls } from './RoomWishControls';
import { resolveRoomScene } from './roomScene';
import { BUNDLED_WALLPAPERS } from './roomPreferences';

const THEME_LABELS: Record<RoomTheme, string> = {
  'All Rooms': 'Tất cả',
  Study: 'Học tập',
  'Café': 'Quán cà phê',
  Nature: 'Thiên nhiên',
  Gaming: 'Giải trí',
  Chill: 'Thư giãn',
};

function translateTheme(theme: string): string {
  return (THEME_LABELS as Record<string, string>)[theme] ?? theme;
}

type TimerModeKey = keyof typeof TIMER_MODES;

type TaskItem = {
  id: string;
  text: string;
  completed: boolean;
};

export function FocusRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { auth, guest, rejection, result, room } = useAccessibleRoom(roomId);
  if (rejection) return <main className="rooms-container" id="room-main" tabIndex={-1}><PrivateRoomGate roomId={roomId} errorCode={rejection.code} /></main>;
  if (!guest && result.error instanceof ApiError && result.error.status === 403) return <main className="rooms-container" id="room-main" tabIndex={-1}><PrivateRoomGate roomId={roomId} /></main>;
  if (!guest && (result.isPending || result.isError)) return <main className="rooms-container" id="room-main" tabIndex={-1}><RoomQueryState pending={result.isPending} error={result.error} retry={() => { void result.refetch(); }} /></main>;
  if (!room) {
    return (
      <main className="focus-room focus-room--not-found" id="room-main">
        <div className="focus-room__card-nf">
          <h1>Phòng không tồn tại</h1>
          <p>Phòng bạn tìm có thể đã đóng hoặc đường dẫn chưa đúng.</p>
          <Link to="/rooms" className="focus-room__back-link">Khám phá phòng khác</Link>
        </div>
      </main>
    );
  }
  return <RoomPresence key={`${room.id}:${auth.user?.id ?? ''}`} roomId={room.id} maxSlots={room.maxSlots} initialInviteCode={guest?.inviteCode}>{(presence, seats) => (
    <FocusRoomExperience key={room.id} room={room} presence={presence} seats={seats} />
  )}</RoomPresence>;
}

function FocusRoomExperience({ room, presence, seats }: { room: Room; presence: ReactNode; seats: ReactNode }) {
  const { personalScene, wallpaper, setWallpaper, displayName, notifications, autoStart, durations, setTimerPending, openSettings, notify, celebrateFocus, announceBadges, registerBeforeSignOut } = useRoomPreferences();
  const [stageMood, setStageMood] = useState<'vivid' | 'calm'>('vivid');
  const [isZenHud, setIsZenHud] = useState(false);
  const [isScenePickerOpen, setIsScenePickerOpen] = useState(false);
  const scenePickerRef = useRef<HTMLDivElement>(null);
  const scenePickerBtnRef = useRef<HTMLButtonElement>(null);
  const scenePickerId = useId();
  const { ready: presenceReady, setTimerStatus } = useTimerPresence();
  const queryClient = useQueryClient();
  const onProfileRefresh = useCallback((userId: string) => {
    void queryClient.invalidateQueries({ queryKey: profileQuery(userId).queryKey, exact: true, refetchType: 'active' });
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.myBadges });
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    void queryClient.invalidateQueries({ queryKey: characterKey(userId) });
  }, [queryClient]);
  const timer = usePomodoro({
    roomId: room.id,
    durations,
    autoStart,
    notifications,
    notify,
    onProfileRefresh,
    onBadgesUnlocked: announceBadges,
    presenceReady: presenceReady,
  });
  const { mode: timerMode, remaining: timerRemaining, message: completionNotice } = timer.state;
  const isRunning = timer.state.phase === 'running';
  const lastCelebratedSessionId = useRef<string | null>(null);
  useEffect(() => {
    const completed = timer.state.result;
    if (completed && completed.status === 'COMPLETED' && lastCelebratedSessionId.current !== completed.id) {
      lastCelebratedSessionId.current = completed.id;
      celebrateFocus?.();
    }
  }, [celebrateFocus, timer.state.result]);
  useEffect(() => { setTimerStatus(timer.intent); }, [setTimerStatus, timer.intent]);
  useEffect(() => { setTimerPending(timer.busy || timer.hasUnfinished); return () => setTimerPending(false); }, [setTimerPending, timer.busy, timer.hasUnfinished]);
  const blocker = useBlocker(() => timer.hasUnfinished && getSession().status === 'authenticated');
  useEffect(() => {
    registerBeforeSignOut(async () => {
      if (!timer.hasUnfinished) return true;
      if (timer.busy || !window.confirm('Kết thúc phiên học trước khi đăng xuất?')) return false;
      if (timer.state.phase === 'uncertain') {
        if (!window.confirm('Chưa lưu được phiên học. Vẫn đăng xuất?')) return false;
        timer.abandon();
        return true;
      }
      return timer.end();
    });
    return () => registerBeforeSignOut(null);
  }, [registerBeforeSignOut, timer]);
  useEffect(() => {
    if (!timer.hasUnfinished) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [timer.hasUnfinished]);
  const confirmEnd = () => !timer.hasUnfinished || window.confirm('Kết thúc phiên học hiện tại trước khi chuyển chế độ?');
  const handleStartTimer = () => { void timer.start(); };
  const handlePauseTimer = () => timer.pause();
  const handleResetTimer = () => { if (confirmEnd()) void timer.reset(); };
  const handleSelectMode = (mode: TimerModeKey) => { if (mode !== timerMode && confirmEnd()) void timer.selectMode(mode); };

  const [activeView, setActiveView] = useState<'live' | 'timer'>('live');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));
  const [liveTimeString, setLiveTimeString] = useState('');
  const [greetingText, setGreetingText] = useState('');
  const [greetingSubtext, setGreetingSubtext] = useState('');

  // Task list state
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const nextTaskId = useRef(1);
  const [isTasksOpen, setIsTasksOpen] = useState<boolean>(false);
  const [taskInput, setTaskInput] = useState<string>('');
  const [taskError, setTaskError] = useState<string>('');
  const taskInputId = useId();

  // The clock displays minutes. Pomodoro owns its own deadline and stays independent.
  useEffect(() => {
    if (activeView !== 'live') return;
    const trimmedName = displayName.trim();
    const nameSuffix = trimmedName ? `, ${trimmedName}` : '';
    let wakeUp: number | undefined;

    function updateClock() {
      window.clearTimeout(wakeUp);
      if (document.hidden) return;
      const now = new Date();
      const hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setLiveTimeString(`${hours}:${minutes}`);

      if (hours < 11) {
        setGreetingText(`Chào buổi sáng${nameSuffix}`);
        setGreetingSubtext('Bắt đầu ngày mới thật tập trung.');
      } else if (hours < 14) {
        setGreetingText(`Chào buổi trưa${nameSuffix}`);
        setGreetingSubtext('Giữ nhịp nhẹ nhàng cho buổi chiều.');
      } else if (hours < 18) {
        setGreetingText(`Chào buổi chiều${nameSuffix}`);
        setGreetingSubtext('Cùng tập trung vào mục tiêu hôm nay.');
      } else {
        setGreetingText(`Chào buổi tối${nameSuffix}`);
        setGreetingSubtext('Không gian yên tĩnh đã sẵn sàng.');
      }
      wakeUp = window.setTimeout(updateClock, 60_000 - now.getTime() % 60_000);
    }

    updateClock();
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearTimeout(wakeUp);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, [activeView, displayName]);

  // Tasks actions
  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = taskInput.trim();
    if (!trimmed) {
      setTaskError('Vui lòng nhập nội dung công việc.');
      return;
    }
    if (trimmed.length > 240) {
      setTaskError('Tối đa 240 ký tự.');
      return;
    }
    const task = { id: `local-task-${nextTaskId.current++}`, text: trimmed, completed: false };
    setTasks((prev) => [...prev, task]);
    setTaskInput('');
    setTaskError('');
  };

  const handleToggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isScenePickerOpen && !isZenHud) return;
    function onPointerDown(event: MouseEvent) {
      if (isScenePickerOpen && event.target instanceof Node && !scenePickerRef.current?.contains(event.target)) {
        setIsScenePickerOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (isScenePickerOpen) {
        setIsScenePickerOpen(false);
        scenePickerBtnRef.current?.focus();
      } else if (isZenHud) {
        setIsZenHud(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isScenePickerOpen, isZenHud]);

  // Tool actions
  const handleTipsClick = () => {
    notify('Mẹo: Tập trung 25 phút, sau đó nghỉ ngắn 5 phút để giữ tinh thần thoải mái.');
  };

  const handleFullscreenClick = () => {
    const notifyFail = () =>
      notify('Không thể bật toàn màn hình trên trình duyệt này.');
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(notifyFail);
      } else if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(notifyFail);
      } else {
        notifyFail();
      }
    } catch {
      notifyFail();
    }
  };

  const scene = resolveRoomScene(room, wallpaper);
  const incompleteCount = tasks.filter((t) => !t.completed).length;
  const totalModeSeconds = Math.max(1, durations[timerMode] * 60);
  const progressPercent = Math.min(100, Math.max(0, ((totalModeSeconds - timerRemaining) / totalModeSeconds) * 100));
  const phaseLabel = ({
    idle: 'Sẵn sàng',
    starting: 'Đang bắt đầu…',
    running: timerMode === 'focus' ? 'Đang tập trung' : 'Đang nghỉ',
    paused: 'Tạm dừng',
    finishing: 'Đang lưu…',
    completed: 'Hoàn thành',
    uncertain: 'Chưa lưu được',
  } as const)[timer.state.phase];

  const primaryBtnLabel = isRunning
    ? 'Tạm dừng'
    : timer.state.phase === 'paused'
      ? 'Tiếp tục'
      : 'Bắt đầu';

  return (
    <main
      className="focus-room"
      id="room-main"
      tabIndex={-1}
      data-scene={scene.effect ?? 'default'}
      data-stage-mood={stageMood}
      data-zen={isZenHud ? 'true' : undefined}
      data-focusing={isRunning && timerMode === 'focus' ? 'true' : undefined}
    >
      <RoomScene {...scene} custom={personalScene?.enabled ? personalScene.file : undefined} />
      <div className="focus-room__overlay" aria-hidden="true" />
      <RoomStickerStage hidden={isZenHud} />
      <RoomPinnedWishNote hidden={isZenHud} />

      {isZenHud && (
        <button
          type="button"
          className="focus-zen-restore"
          aria-label="Hiện lại thanh công cụ"
          onClick={() => setIsZenHud(false)}
        >
          <Eye size={16} strokeWidth={1.9} aria-hidden="true" />
          <span>Hiện giao diện</span>
        </button>
      )}

      {/* Screen reader only announcement for Pomodoro completion */}
      <div className="focus-sr-only" aria-live="polite" role="status">
        {completionNotice}
      </div>

      {/* Top Bar */}
      <header className="focus-room__top">
        <div className="focus-room__left">
          <Link to="/rooms" className="focus-room__logo" aria-label="Focoya — Về danh sách phòng">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span>Focoya</span>
          </Link>
          <span className="focus-room__sep" aria-hidden="true" />
          <div className="focus-room__identity">
            <span className="focus-room__name">{room.name}</span>
            <span className="focus-room__theme">{translateTheme(room.theme)}</span>
          </div>
        </div>
        <div className="focus-room__meta">
          {presence}
        </div>
      </header>

      {/* Center Display */}
      <section className="focus-room__center">
        <div className="focus-view-switch" role="group" aria-label="Chế độ hiển thị">
          <button
            type="button"
            className={`focus-view-switch__btn${activeView === 'live' ? ' focus-view-switch__btn--active' : ''}`}
            aria-pressed={activeView === 'live'}
            onClick={() => setActiveView('live')}
          >
            Đồng hồ
          </button>
          <button
            type="button"
            className={`focus-view-switch__btn${activeView === 'timer' ? ' focus-view-switch__btn--active' : ''}`}
            aria-pressed={activeView === 'timer'}
            onClick={() => setActiveView('timer')}
          >
            Pomodoro
          </button>
        </div>

        {activeView === 'live' ? (
          <div className="focus-live">
            <h1 className="focus-live__greet">{greetingText}</h1>
            <p className="focus-live__subtext">{greetingSubtext}</p>
            <div className="focus-live__digits" aria-label={`Giờ hiện tại: ${liveTimeString}`}>
              {liveTimeString}
            </div>
          </div>
        ) : (
          <div className="focus-timer">
            <div className="focus-timer__modes" role="group" aria-label="Chế độ hẹn giờ">
              {(Object.keys(TIMER_MODES) as TimerModeKey[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={timerMode === mode}
                  className={`focus-timer__mode-btn ${
                    timerMode === mode ? 'focus-timer__mode-btn--active' : ''
                  }`}
                  disabled={timer.busy || timer.state.phase === 'uncertain'}
                  onClick={() => handleSelectMode(mode)}
                >
                  {TIMER_MODES[mode].name}
                </button>
              ))}
            </div>

            <div className="focus-timer__stage" aria-busy={timer.busy}>
              <div className="focus-timer__halo" data-running={isRunning ? 'true' : undefined} aria-hidden="true" />
              <div
                className="focus-timer__digits"
                aria-label={`Thời gian còn lại: ${formatCountdown(timerRemaining)}`}
              >
                {formatCountdown(timerRemaining)}
              </div>
              <div className="focus-timer__progress" aria-hidden="true">
                <div className="focus-timer__progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <p className="focus-timer__state" role="status">{phaseLabel}</p>
            </div>

            <div className="focus-timer__controls">
              {isRunning ? (
                <button
                  type="button"
                  className="focus-timer__ctrl-btn focus-timer__ctrl-btn--primary"
                  aria-label="Tạm dừng hẹn giờ"
                  onClick={handlePauseTimer}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                  </svg>
                  <span>{primaryBtnLabel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="focus-timer__ctrl-btn focus-timer__ctrl-btn--primary"
                  aria-label={timer.state.phase === 'paused' ? 'Tiếp tục hẹn giờ' : 'Bắt đầu hẹn giờ'}
                  disabled={timer.busy || timer.state.phase === 'uncertain' || (timerMode === 'focus' && !timer.state.session && !presenceReady)}
                  title={timerMode === 'focus' && !presenceReady ? 'Đang kết nối vào phòng…' : undefined}
                  onClick={handleStartTimer}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  <span>{primaryBtnLabel}</span>
                </button>
              )}

              <button
                type="button"
                className="focus-timer__ctrl-btn"
                aria-label="Đặt lại"
                title="Đặt lại"
                disabled={timer.busy || timer.state.phase === 'uncertain'}
                onClick={handleResetTimer}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              {timer.state.session && (
                <button
                  type="button"
                  className="focus-timer__ctrl-btn focus-timer__ctrl-btn--end"
                  aria-label="Kết thúc phiên học"
                  disabled={timer.busy || timer.state.phase === 'uncertain'}
                  onClick={() => { void timer.end(); }}
                >
                  Kết thúc
                </button>
              )}

              <button
                type="button"
                className="focus-timer__ctrl-btn"
                aria-label="Tùy chỉnh thời lượng"
                title="Tùy chỉnh thời lượng"
                disabled={timer.busy}
                onClick={() => openSettings('timer')}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="1" y1="14" x2="7" y2="14" />
                  <line x1="9" y1="8" x2="15" y2="8" />
                  <line x1="17" y1="16" x2="23" y2="16" />
                </svg>
              </button>
            </div>

            {timer.state.phase === 'paused' && timerMode === 'focus' && timer.state.session && (
              <p className="focus-timer__help">Đồng hồ đang tạm dừng — nhấn Kết thúc khi xong buổi học.</p>
            )}
          </div>
        )}
        {completionNotice && <p className="focus-timer__notice" role={timer.state.phase === 'uncertain' ? 'alert' : undefined}>{completionNotice}</p>}
        {!presenceReady && timer.hasUnfinished && <p className="focus-timer__notice" role="status">Mất kết nối tạm thời. Phiên học vẫn tiếp tục và sẽ đồng bộ khi có mạng lại.</p>}
        {blocker.state === 'blocked' && <section className="focus-timer__leave" aria-label="Rời phiên học" role="alert">
          <p>Bạn đang trong phiên học. Lưu kết quả trước khi rời phòng?</p>
          <div className="focus-timer__leave-actions">
            <button type="button" className="focus-toggle-btn focus-toggle-btn--primary" disabled={timer.busy || timer.state.phase === 'uncertain'} onClick={async () => { if (await timer.end()) blocker.proceed(); }}>Lưu và rời phòng</button>
            <button type="button" className="focus-toggle-btn" onClick={() => blocker.reset()}>Ở lại</button>
            {timer.state.phase === 'uncertain' && <button type="button" className="focus-toggle-btn" onClick={() => {
              if (window.confirm('Phiên học chưa được lưu. Bạn vẫn muốn rời phòng?')) { timer.abandon(); blocker.proceed(); }
            }}>Vẫn rời phòng</button>}
          </div>
        </section>}
        {seats}
      </section>

      {/* Bottom Bar: Tasks & Dock */}
      <footer className="focus-room__bottom">
        {/* Tasks Corner */}
        <div className="focus-tasks">
          <button
            type="button"
            className="focus-tasks__toggle"
            aria-expanded={isTasksOpen}
            aria-controls="focus-tasks-panel"
            aria-label={incompleteCount > 0 ? `Công việc (${incompleteCount} việc chưa xong)` : 'Danh sách công việc'}
            onClick={() => setIsTasksOpen((v) => !v)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
            <span>Công việc</span>
            {incompleteCount > 0 && (
              <span className="focus-tasks__badge" aria-hidden="true">{incompleteCount}</span>
            )}
          </button>

          {isTasksOpen && (
            <div id="focus-tasks-panel" className="focus-tasks__panel">
              <div className="focus-tasks__header">
                <h2 className="focus-tasks__title">Công việc hôm nay</h2>
                <small className="focus-tasks__sub">Lưu trong phiên này</small>
              </div>

              {tasks.length === 0 ? (
                <p className="focus-tasks__empty">Chưa có việc nào. Thêm mục tiêu cho buổi học này.</p>
              ) : (
                <ul className="focus-tasks__list">
                  {tasks.map((task) => (
                    <li key={task.id} className="focus-tasks__item">
                      <label className="focus-tasks__label">
                        <input
                          type="checkbox"
                          className="focus-tasks__checkbox"
                          checked={task.completed}
                          onChange={() => handleToggleTask(task.id)}
                        />
                        <span
                          className={`focus-tasks__text ${
                            task.completed ? 'focus-tasks__text--completed' : ''
                          }`}
                        >
                          {task.text}
                        </span>
                      </label>
                      <button
                        type="button"
                        className="focus-tasks__del-btn"
                        aria-label={`Xóa công việc "${task.text}"`}
                        onClick={() => handleDeleteTask(task.id)}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form className="focus-tasks__form" onSubmit={handleAddTask}>
                <div className="focus-tasks__input-row">
                  <input
                    id={taskInputId}
                    type="text"
                    maxLength={240}
                    className="focus-tasks__input"
                    placeholder="Thêm việc cần làm..."
                    aria-label="Thêm việc cần làm"
                    value={taskInput}
                    onChange={(e) => {
                      setTaskInput(e.target.value);
                      if (taskError) setTaskError('');
                    }}
                  />
                  <button
                    type="submit"
                    className="focus-tasks__add-btn"
                    aria-label="Thêm công việc"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  </button>
                </div>
                {taskError && <p className="focus-tasks__error">{taskError}</p>}
                {taskInput.length > 200 && (
                  <p className="focus-tasks__count">{taskInput.length}/240 ký tự</p>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Tools Dock Corner */}
        <div className="focus-tools">
          <div className="focus-tools__dock">
            <AmbientAudioControls key={room.id} defaultPreset={scene.preset} />
            <RoomMediaControls key={`media-${room.id}`} />
            <RoomStickerControls key={`stickers-${room.id}`} />
            <RoomWishControls key={`wish-${room.id}`} />
            <RoomChat key={`chat-${room.id}`} />
            <Link
              to="/rooms"
              className="focus-tool focus-tool--explore"
              aria-label="Khám phá phòng khác"
              title="Khám phá phòng"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
                <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              </svg>
            </Link>
            <button
              type="button"
              className="focus-tool"
              aria-label="Mẹo học tập"
              title="Mẹo học tập"
              onClick={handleTipsClick}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                <path d="M9 18h6" />
                <path d="M10 22h4" />
              </svg>
            </button>
            <div className="focus-scene-picker" ref={scenePickerRef}>
              <button
                ref={scenePickerBtnRef}
                type="button"
                className="focus-tool"
                aria-expanded={isScenePickerOpen}
                aria-controls={scenePickerId}
                aria-label="Đổi nhanh không gian"
                title="Đổi nhanh không gian"
                onClick={() => setIsScenePickerOpen((open) => !open)}
              >
                <ImageIcon size={19} strokeWidth={1.85} aria-hidden="true" />
              </button>
              {isScenePickerOpen && (
                <section id={scenePickerId} className="focus-scene-picker__panel" aria-label="Chọn nhanh không gian nền">
                  <div className="focus-scene-picker__head">
                    <h2>Không gian</h2>
                    <div className="focus-scene-picker__mood" role="group" aria-label="Độ sáng khung cảnh">
                      <button
                        type="button"
                        aria-pressed={stageMood === 'vivid'}
                        onClick={() => setStageMood('vivid')}
                      >
                        Cảnh rõ
                      </button>
                      <button
                        type="button"
                        aria-pressed={stageMood === 'calm'}
                        onClick={() => setStageMood('calm')}
                      >
                        Dịu mắt
                      </button>
                    </div>
                  </div>
                  <div className="focus-scene-picker__grid">
                    {BUNDLED_WALLPAPERS.map((option) => {
                      const active = !personalScene?.enabled && wallpaper === option.src;
                      const previewSrc = option.preview || room.image;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={active}
                          className={`focus-scene-picker__item${active ? ' is-active' : ''}`}
                          onClick={() => {
                            setWallpaper(option.src);
                            notify(`Đã chuyển không gian: ${option.name}`);
                          }}
                        >
                          <RoomThumbnail src={previewSrc} alt="" />
                          <span className="focus-scene-picker__label">{option.name}</span>
                          {active && (
                            <span className="focus-scene-picker__check" aria-hidden="true">
                              <Check size={12} strokeWidth={2.8} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" className="focus-scene-picker__custom" onClick={() => {
                    setIsScenePickerOpen(false);
                    openSettings('theme');
                  }}>{personalScene?.enabled ? 'Đang dùng nền cá nhân' : 'Chọn ảnh hoặc video từ máy'}</button>
                </section>
              )}
            </div>
            <span className="focus-tools__divider" aria-hidden="true" />
            <button
              type="button"
              className="focus-tool"
              aria-pressed={isZenHud}
              aria-label={isZenHud ? 'Hiện lại thanh công cụ' : 'Ẩn thanh công cụ'}
              title={isZenHud ? 'Hiện thanh công cụ' : 'Ẩn thanh công cụ'}
              onClick={() => {
                setIsScenePickerOpen(false);
                setIsTasksOpen(false);
                setIsZenHud((v) => !v);
              }}
            >
              {isZenHud ? <Eye size={19} strokeWidth={1.85} aria-hidden="true" /> : <EyeOff size={19} strokeWidth={1.85} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="focus-tool"
              aria-label="Cài đặt phòng"
              title="Cài đặt"
              onClick={() => openSettings('theme')}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
            <button
              type="button"
              className="focus-tool"
              aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
              onClick={handleFullscreenClick}
            >
              {isFullscreen ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                  <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                  <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                  <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                  <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
