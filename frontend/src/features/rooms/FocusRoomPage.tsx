import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import type { ReactNode } from 'react';
import type { Room } from './rooms';
import { usePomodoro } from './usePomodoro';
import { profileQuery } from '../profile/profileQueries';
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
import { AmbientAudioControls } from './AmbientAudioControls';
import { resolveRoomScene } from './roomScene';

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
  if (!room) return <main id="room-main"><h1>Phòng không tồn tại</h1><Link to="/rooms">Khám phá phòng khác</Link></main>;
  return <RoomPresence key={`${room.id}:${auth.user?.id ?? ''}`} roomId={room.id} maxSlots={room.maxSlots} initialInviteCode={guest?.inviteCode}>{(presence, seats) => (
    <FocusRoomExperience key={room.id} room={room} presence={presence} seats={seats} />
  )}</RoomPresence>;
}

function FocusRoomExperience({ room, presence, seats }: { room: Room; presence: ReactNode; seats: ReactNode }) {
  const { wallpaper, displayName, notifications, autoStart, durations, setTimerPending, openSettings, notify, registerBeforeSignOut } = useRoomPreferences();
  const { ready: presenceReady, setTimerStatus } = useTimerPresence();
  const queryClient = useQueryClient();
  const onProfileRefresh = useCallback((userId: string) => {
    void queryClient.invalidateQueries({ queryKey: profileQuery(userId).queryKey, exact: true, refetchType: 'active' });
  }, [queryClient]);
  const timer = usePomodoro({ roomId: room.id, durations, autoStart, notifications, notify, onProfileRefresh, presenceReady: presenceReady });
  const { mode: timerMode, remaining: timerRemaining, message: completionNotice } = timer.state;
  const isRunning = timer.state.phase === 'running';
  useEffect(() => { setTimerStatus(timer.intent); }, [setTimerStatus, timer.intent]);
  useEffect(() => { setTimerPending(timer.busy || timer.hasUnfinished); return () => setTimerPending(false); }, [setTimerPending, timer.busy, timer.hasUnfinished]);
  const blocker = useBlocker(() => timer.hasUnfinished && getSession().status === 'authenticated');
  useEffect(() => {
    registerBeforeSignOut(async () => {
      if (!timer.hasUnfinished) return true;
      if (timer.busy || !window.confirm('Kết thúc phiên học trước khi đăng xuất?')) return false;
      if (timer.state.phase === 'uncertain') {
        if (!window.confirm('Kết quả máy chủ chưa rõ; đăng xuất không đảm bảo phiên đã đóng. Vẫn đăng xuất?')) return false;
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
  const confirmEnd = () => !timer.hasUnfinished || window.confirm('Kết thúc phiên học trước khi thay đổi? Máy chủ sẽ chốt thời gian và XP thực tế.');
  const handleStartTimer = () => { void timer.start(); };
  const handlePauseTimer = () => timer.pause();
  const handleResetTimer = () => { if (confirmEnd()) void timer.reset(); };
  const handleSelectMode = (mode: TimerModeKey) => { if (mode !== timerMode && confirmEnd()) void timer.selectMode(mode); };

  const [activeView, setActiveView] = useState<'live' | 'timer'>('live');
  const [liveTimeString, setLiveTimeString] = useState('');
  const [greetingText, setGreetingText] = useState('');
  const [greetingSubtext, setGreetingSubtext] = useState('');

  // Task list state
  const [tasks, setTasks] = useState<TaskItem[]>([
    { id: 'task-1', text: 'SE347 UI/UX', completed: false },
  ]);
  const nextTaskId = useRef(1);
  const [isTasksOpen, setIsTasksOpen] = useState<boolean>(false);
  const [taskInput, setTaskInput] = useState<string>('');
  const [taskError, setTaskError] = useState<string>('');
  const taskInputId = useId();

  // Live time ticker
  useEffect(() => {
    function updateClock() {
      const now = new Date();
      const hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setLiveTimeString(`${hours}:${minutes}`);

      if (hours < 11) {
        setGreetingText(`Chào buổi sáng, ${displayName}!`);
        setGreetingSubtext('Bắt đầu ngày mới thật năng suất!');
      } else if (hours < 14) {
        setGreetingText(`Chào buổi trưa, ${displayName}!`);
        setGreetingSubtext('Nạp năng lượng cho buổi chiều nào!');
      } else if (hours < 18) {
        setGreetingText(`Chào buổi chiều, ${displayName}!`);
        setGreetingSubtext('Cùng tập trung học tập nào!');
      } else {
        setGreetingText(`Chào buổi tối, ${displayName}!`);
        setGreetingSubtext('Thư giãn và tập trung nhé!');
      }
    }

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, [displayName]);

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

  // Tool actions
  const handleTipsClick = () => {
    notify('Mẹo: Dành 25 phút tập trung sâu, sau đó đứng dậy vận động nhẹ 5 phút.');
  };

  const handleFullscreenClick = () => {
    const notifyFail = () =>
      notify('Trình duyệt không cho phép toàn màn hình hoặc cần tương tác người dùng.');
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

  return (
    <main className="focus-room" id="room-main">
      <RoomScene {...scene} />
      <div className="focus-room__overlay" aria-hidden="true" />

      {/* Screen reader only announcement for Pomodoro completion */}
      <div className="focus-sr-only" aria-live="polite" role="status">
        {completionNotice}
      </div>

      {/* Top Bar */}
      <header className="focus-room__top">
        <Link to="/rooms" className="focus-room__logo" aria-label="Focoya — Về danh sách phòng">
          Focoya
        </Link>
        <div className="focus-room__meta">
          <div className="focus-room__badge">
            {/* Presence indicator belongs to the confirmed WebSocket connection below. */}
            <span>{room.name}</span>
            <span aria-hidden="true">·</span>
            <span>{room.theme}</span>
          </div>
          {presence}
        </div>
      </header>

      {/* Center Display */}
      <section className="focus-room__center">
        {activeView === 'live' ? (
          <div className="focus-live">
            <h1 className="focus-live__greet">{greetingText}</h1>
            <p className="focus-live__subtext">{greetingSubtext}</p>
            <div className="focus-live__digits" aria-label={`Giờ hiện tại: ${liveTimeString}`}>
              {liveTimeString}
            </div>
            <button
              type="button"
              className="focus-toggle-btn"
              onClick={() => setActiveView('timer')}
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
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Hẹn giờ Pomodoro</span>
            </button>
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

            <p className="focus-timer__state" role="status">{({ idle: 'Sẵn sàng', starting: 'Đang mở phiên học…', running: 'Đang chạy', paused: 'Tạm dừng', finishing: 'Đang chốt phiên học…', completed: 'Đã kết thúc', error: 'Chưa thể tiếp tục', uncertain: 'Chưa xác định kết quả' })[timer.state.phase]} · {durations[timerMode]} phút cấu hình</p>
            <div className="focus-timer__card" aria-busy={timer.busy}>
              <div
                className="focus-timer__digits"
                aria-label={`Thời gian còn lại: ${formatCountdown(timerRemaining)}`}
              >
                {formatCountdown(timerRemaining)}
              </div>
              <div className="focus-timer__controls">
                {isRunning ? (
                  <button
                    type="button"
                    className="focus-timer__ctrl-btn focus-timer__ctrl-btn--primary"
                    aria-label="Tạm dừng hẹn giờ"
                    onClick={handlePauseTimer}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="focus-timer__ctrl-btn focus-timer__ctrl-btn--primary"
                    aria-label={timer.state.phase === 'paused' ? 'Tiếp tục hẹn giờ' : 'Bắt đầu hẹn giờ'}
                    disabled={timer.busy || timer.state.phase === 'uncertain' || (timerMode === 'focus' && !timer.state.session && !presenceReady)}
                    title={timerMode === 'focus' && !presenceReady ? 'Cần xác nhận kết nối phòng trước khi mở phiên học.' : undefined}
                    onClick={handleStartTimer}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="focus-timer__ctrl-btn"
                  aria-label="Đặt lại thời gian"
                  disabled={timer.busy || timer.state.phase === 'uncertain'}
                  onClick={handleResetTimer}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="focus-timer__actions">
              {timer.state.session && <button type="button" className="focus-toggle-btn" disabled={timer.busy || timer.state.phase === 'uncertain'} onClick={() => { void timer.end(); }}>Kết thúc phiên học</button>}
              <button type="button" className="focus-toggle-btn" disabled={timer.busy} onClick={() => openSettings('timer')}>Thời lượng & tự động bắt đầu</button>
            </div>
            <p className="focus-timer__help">{timerMode === 'focus' ? 'Tạm dừng chỉ dừng đồng hồ. Máy chủ vẫn tính thời gian đến khi bạn kết thúc phiên; tối đa 60 phút.' : 'Đồng hồ nghỉ chạy trên trình duyệt, không ghi phiên học và không cấp XP.'}</p>
            <button
              type="button"
              className="focus-toggle-btn"
              onClick={() => setActiveView('live')}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <span>Xem giờ thực tế</span>
            </button>
          </div>
        )}
        {completionNotice && <p className="focus-timer__notice" role={timer.state.phase === 'uncertain' ? 'alert' : undefined}>{completionNotice}</p>}
        {!presenceReady && timer.hasUnfinished && <p className="focus-timer__notice" role="status">Kết nối hiện diện gián đoạn. Đồng hồ và phiên học vẫn tiếp tục; trạng thái sẽ đồng bộ sau khi vào lại phòng.</p>}
        <p className="focus-timer__help">Tải lại hoặc đóng tab không đảm bảo kết thúc phiên. Bắt đầu phiên mới có thể chốt phiên cũ trên máy chủ.</p>
        {blocker.state === 'blocked' && <section className="focus-timer__leave" aria-label="Rời phiên học" role="alert">
          <p>Phiên học chưa kết thúc. Kết thúc trước khi rời phòng?</p>
          <button type="button" className="focus-toggle-btn" disabled={timer.busy || timer.state.phase === 'uncertain'} onClick={async () => { if (await timer.end()) blocker.proceed(); }}>Kết thúc rồi rời phòng</button>
          <button type="button" className="focus-toggle-btn" onClick={() => blocker.reset()}>Ở lại</button>
          {timer.state.phase === 'uncertain' && <button type="button" className="focus-toggle-btn" onClick={() => {
            if (window.confirm('Kết quả máy chủ chưa rõ. Rời đi không đảm bảo phiên đã đóng. Không tự thử lại; phiên sau có thể chốt phiên cũ. Vẫn rời phòng?')) { timer.abandon(); blocker.proceed(); }
          }}>Rời phòng dù chưa rõ kết quả</button>}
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
            aria-label="Danh sách công việc"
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
            >
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <line x1="3" y1="6" x2="3.01" y2="6" />
              <line x1="3" y1="12" x2="3.01" y2="12" />
              <line x1="3" y1="18" x2="3.01" y2="18" />
            </svg>
            <span>Công việc</span>
          </button>

          {isTasksOpen && (
            <div id="focus-tasks-panel" className="focus-tasks__panel">
              <div className="focus-tasks__header">
                <h2 className="focus-tasks__title">Công việc hôm nay</h2>
                <small className="focus-tasks__sub">Tạm thời · mất khi rời phòng</small>
              </div>

              {tasks.length === 0 ? (
                <p className="focus-tasks__empty">Chưa có công việc nào.</p>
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
            <RoomChat key={`chat-${room.id}`} />
            <Link
              to="/rooms"
              className="focus-tool"
              aria-label="Khám phá phòng khác"
              title="Khám phá phòng"
            >
              <img src="/room-assets/home.svg" alt="" width="20" height="20" />
            </Link>
            <button
              type="button"
              className="focus-tool"
              aria-label="Mẹo học tập"
              title="Mẹo học tập"
              onClick={handleTipsClick}
            >
              <img src="/room-assets/bulb.svg" alt="" width="20" height="20" />
            </button>
          </div>

          <button
            type="button"
            className="focus-tool focus-tool--standalone"
            aria-label="Cài đặt phòng"
            title="Cài đặt"
            onClick={() => openSettings('theme')}
          >
            <img src="/room-assets/settings.svg" alt="" width="20" height="20" />
          </button>

          <button
            type="button"
            className="focus-tool focus-tool--standalone"
            aria-label="Toàn màn hình"
            title="Toàn màn hình"
            onClick={handleFullscreenClick}
          >
            <img src="/room-assets/fullscreen.svg" alt="" width="20" height="20" />
          </button>
        </div>
      </footer>
    </main>
  );
}
