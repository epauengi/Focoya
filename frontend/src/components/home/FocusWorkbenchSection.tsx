import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { getSession, subscribeSession } from "@/auth/session";
import type { Playback } from "@/features/rooms/ambientAudio";
import {
  DEFAULT_WORKBENCH_TASKS,
  ROOM_SHOWCASE_ITEMS,
  getUnicodeInitials,
  type WorkbenchStarterTask,
} from "@/data/homeData";
import { MagneticButton } from "./MagneticButton";

type TimerMode = "focus" | "short" | "long";

const MODE_OPTIONS: { id: TimerMode; label: string; seconds: number }[] = [
  { id: "focus", label: "Học 25p", seconds: 25 * 60 },
  { id: "short", label: "Nghỉ 5p", seconds: 5 * 60 },
  { id: "long", label: "Nghỉ 15p", seconds: 15 * 60 },
];

const MODE_SECONDS: Record<TimerMode, number> = {
  focus: 25 * 60,
  short: 5 * 60,
  long: 15 * 60,
};

const MAX_TASKS = 4;
const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface FocusWorkbenchSectionProps {
  activeRoomId: string;
  onSelectRoom: (roomId: string) => void;
  audioState: Playback;
  onToggleAudio: (roomId: string) => void;
}

function formatSeconds(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function FocusWorkbenchSection({
  activeRoomId,
  onSelectRoom,
  audioState,
  onToggleAudio,
}: FocusWorkbenchSectionProps) {
  const [timerMode, setTimerMode] = useState<TimerMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(MODE_SECONDS.focus);
  const [timerRunning, setTimerRunning] = useState(false);
  const [tasks, setTasks] = useState<WorkbenchStarterTask[]>(DEFAULT_WORKBENCH_TASKS);
  const [newTaskText, setNewTaskText] = useState("");
  const [announcement, setAnnouncement] = useState("");

  const taskInputId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const session = useSyncExternalStore(subscribeSession, getSession);
  const isAuthenticated = session.status === "authenticated";
  const enterRoomTo = isAuthenticated ? "/rooms" : "/register";

  const activeRoom =
    ROOM_SHOWCASE_ITEMS.find((room) => room.id === activeRoomId) ?? ROOM_SHOWCASE_ITEMS[0];
  const totalModeSeconds = MODE_SECONDS[timerMode];
  const elapsedRatio = Math.min(
    1,
    Math.max(0, (totalModeSeconds - secondsLeft) / totalModeSeconds),
  );
  const dashOffset = RING_CIRCUMFERENCE * (1 - elapsedRatio);
  const atTaskLimit = tasks.length >= MAX_TASKS;

  useEffect(() => {
    if (!timerRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((current) => {
        if (current <= 1) {
          setTimerRunning(false);
          setAnnouncement("Đã hết giờ phiên dùng thử.");
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = ROOM_SHOWCASE_ITEMS.length;
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % count;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + count) % count;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = count - 1;

    if (nextIndex >= 0) {
      event.preventDefault();
      const target = ROOM_SHOWCASE_ITEMS[nextIndex];
      onSelectRoom(target.id);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  function switchTimerMode(mode: TimerMode) {
    setTimerMode(mode);
    setTimerRunning(false);
    setSecondsLeft(MODE_SECONDS[mode]);
    const modeLabel = MODE_OPTIONS.find((item) => item.id === mode)?.label ?? "";
    setAnnouncement(`Đã chuyển đồng hồ sang ${modeLabel}.`);
  }

  function handleToggleTimer() {
    if (timerRunning) {
      setTimerRunning(false);
      setAnnouncement("Đã tạm dừng đồng hồ.");
      return;
    }
    if (secondsLeft === 0) {
      setSecondsLeft(MODE_SECONDS[timerMode]);
      setAnnouncement("Đã chạy lại đồng hồ từ đầu.");
    } else {
      setAnnouncement("Đã bắt đầu đếm ngược đồng hồ.");
    }
    setTimerRunning(true);
  }

  function resetTimer() {
    setTimerRunning(false);
    setSecondsLeft(MODE_SECONDS[timerMode]);
    setAnnouncement("Đã đặt lại đồng hồ.");
  }

  function toggleTask(taskId: string) {
    setTasks((current) =>
      current.map((task) => {
        if (task.id !== taskId) return task;
        const nextDone = !task.done;
        setAnnouncement(nextDone ? `Đã hoàn thành: ${task.text}` : `Đã bỏ đánh dấu: ${task.text}`);
        return { ...task, done: nextDone };
      }),
    );
  }

  function deleteTask(taskId: string) {
    setTasks((current) => {
      const removed = current.find((item) => item.id === taskId);
      if (removed) setAnnouncement(`Đã xóa việc: ${removed.text}`);
      return current.filter((item) => item.id !== taskId);
    });
  }

  function addTask(event: FormEvent) {
    event.preventDefault();
    if (tasks.length >= MAX_TASKS) return;
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    setTasks((current) => {
      if (current.length >= MAX_TASKS) return current;
      return [...current, { id: `task-${Date.now()}`, text: trimmed, done: false }];
    });
    setNewTaskText("");
    setAnnouncement(`Đã thêm việc: ${trimmed}`);
  }

  const audioPlaying = audioState === "playing" || audioState === "starting";
  const audioButtonText =
    audioState === "error"
      ? "Không thể phát âm thanh trên trình duyệt này"
      : audioState === "starting"
        ? `Đang mở ${activeRoom.ambienceLabel.toLowerCase()}...`
        : audioState === "playing"
          ? `Đang phát: ${activeRoom.ambienceLabel}`
          : `Nghe thử ${activeRoom.ambienceLabel.toLowerCase()}`;

  return (
    <section className="landing-section" id="workbench">
      <div className="landing-shell">
        <div className="landing-showcase-top">
          <div>
            <h2 className="landing-section-heading">Thử bàn học trực tiếp ngay tại đây</h2>
            <p className="landing-section-lead">
              Đổi không gian phòng, bật âm thanh nền, chạy thử nhịp Pomodoro (25 phút tập trung, 5 phút nghỉ) và ghi nhanh đầu việc trong phiên.
            </p>
          </div>

          <div className="landing-room-tablist" role="tablist" aria-label="Chọn phòng học trên bàn thử">
            {ROOM_SHOWCASE_ITEMS.map((room, index) => {
              const selected = room.id === activeRoom.id;
              return (
                <button
                  key={room.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`workbench-tab-${room.id}`}
                  aria-selected={selected}
                  aria-controls="workbench-console-panel"
                  tabIndex={selected ? 0 : -1}
                  className="landing-room-tab"
                  onClick={() => onSelectRoom(room.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                >
                  {room.name}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id="workbench-console-panel"
          role="tabpanel"
          aria-labelledby={`workbench-tab-${activeRoom.id}`}
          className="fl-console"
        >
          <div className="landing-stage-bg" aria-hidden="true">
            {ROOM_SHOWCASE_ITEMS.map((room) => (
              <img
                key={room.id}
                src={room.image}
                alt=""
                width={1280}
                height={720}
                loading={room.id === activeRoom.id ? "eager" : "lazy"}
                className={`landing-stage-img${room.id === activeRoom.id ? " landing-stage-img--active" : ""}`}
                decoding="async"
              />
            ))}
            <div className={`landing-stage-atmosphere landing-stage-atmosphere--${activeRoom.preset}`} />
            <div className="fl-console-scrim" />
          </div>

          <div className="landing-stage-bar">
            <h3 className="landing-stage-room-title">{activeRoom.name}</h3>
            <button
              type="button"
              className="landing-audio-btn"
              aria-pressed={audioPlaying}
              onClick={() => onToggleAudio(activeRoom.id)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {audioPlaying ? (
                  <>
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </>
                ) : (
                  <>
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="22" y1="9" x2="16" y2="15" />
                    <line x1="16" y1="9" x2="22" y2="15" />
                  </>
                )}
              </svg>
              <span>{audioButtonText}</span>
            </button>
          </div>

          <div className="fl-console-body">
            <div className="fl-console-timer-col">
              <div className="landing-pomo-modes" role="group" aria-label="Chế độ đồng hồ dùng thử">
                {MODE_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className="landing-pomo-mode-btn"
                    aria-pressed={timerMode === option.id}
                    onClick={() => switchTimerMode(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="fl-ring-clock">
                <svg className="fl-ring-svg" viewBox="0 0 200 200" aria-hidden="true">
                  <circle
                    cx="100"
                    cy="100"
                    r={RING_RADIUS}
                    className="fl-ring-track"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={RING_RADIUS}
                    className="fl-ring-progress"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <p className="fl-ring-time" aria-live="off">
                  {formatSeconds(secondsLeft)}
                </p>
              </div>

              <div className="landing-pomo-controls">
                <MagneticButton
                  type="button"
                  className="landing-pomo-start"
                  strength={0.22}
                  onClick={handleToggleTimer}
                >
                  {timerRunning ? "Tạm dừng" : secondsLeft === 0 ? "Chạy lại" : "Bắt đầu thử"}
                </MagneticButton>
                <button type="button" className="landing-pomo-reset" onClick={resetTimer}>
                  Đặt lại
                </button>
              </div>
            </div>

            <div className="fl-console-side-col">
              <div className="fl-console-tasks">
                <div className="fl-console-tasks-head">
                  <h4 className="fl-console-side-title">Việc cần xong trong phiên</h4>
                  <span className="fl-task-count">{tasks.length}/{MAX_TASKS} việc</span>
                </div>

                {tasks.length === 0 ? (
                  <p className="fl-task-empty">Chưa có đầu việc nào. Thêm việc bên dưới để thử theo dõi phiên học.</p>
                ) : (
                  <ul className="fl-task-list">
                    {tasks.map((task) => (
                      <li key={task.id} className="fl-task-item">
                        <label className="fl-task-label">
                          <input
                            type="checkbox"
                            checked={task.done}
                            onChange={() => toggleTask(task.id)}
                            className="landing-stage-goal-check"
                          />
                          <span className={task.done ? "fl-task-text fl-task-text--done" : "fl-task-text"}>
                            {task.text}
                          </span>
                        </label>
                        <button
                          type="button"
                          className="fl-task-del-btn"
                          aria-label={`Xóa việc ${task.text}`}
                          onClick={() => deleteTask(task.id)}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form className="fl-task-form" onSubmit={addTask}>
                  <label htmlFor={taskInputId} className="landing-sr-only">
                    Thêm việc mới cho phiên dùng thử
                  </label>
                  <input
                    id={taskInputId}
                    type="text"
                    value={newTaskText}
                    disabled={atTaskLimit}
                    onChange={(event) => setNewTaskText(event.target.value)}
                    placeholder={atTaskLimit ? "Đã đạt giới hạn 4 việc thử" : "Thêm một đầu việc mới..."}
                    maxLength={72}
                    className="fl-task-input"
                  />
                  <button
                    type="submit"
                    disabled={atTaskLimit || newTaskText.trim().length === 0}
                    className="fl-task-add-btn"
                  >
                    Thêm
                  </button>
                </form>

                {atTaskLimit ? (
                  <p className="fl-task-limit-note">
                    Bản dùng thử lưu tối đa 4 việc. Xóa bớt một việc nếu bạn muốn thêm mới.
                  </p>
                ) : null}
              </div>

              <div className="fl-console-divider" />

              <div className="fl-console-mates">
                <div className="fl-console-mates-head">
                  <span className="fl-sample-tag">Bạn học minh họa</span>
                </div>
                <ul className="landing-seat-list" aria-label="Ghế mẫu minh họa trong phòng">
                  {activeRoom.seats.map((seat) => (
                    <li className="landing-seat-item" key={seat.name}>
                      <span className="landing-seat-avatar" aria-hidden="true">
                        {getUnicodeInitials(seat.name)}
                      </span>
                      <div className="landing-seat-meta">
                        <span className="landing-seat-name">{seat.name}</span>
                        <span
                          className={`landing-seat-status${seat.status === "Nghỉ ngắn" ? " landing-seat-status--break" : ""}`}
                        >
                          {seat.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="fl-console-footnote">
            <p className="landing-pomo-caption">
              Bản dùng thử tại chỗ. Phiên học thật trong phòng được lưu thời lượng và điểm kinh nghiệm vào hồ sơ.
            </p>
            <Link to={enterRoomTo} className="fl-console-enter-link">
              {isAuthenticated ? `Vào phòng ${activeRoom.name} thật` : `Mở phòng ${activeRoom.name} miễn phí`}
            </Link>
          </div>
        </div>
      </div>

      <div className="landing-sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </section>
  );
}
