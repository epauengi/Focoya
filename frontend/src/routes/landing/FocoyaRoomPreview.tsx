import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AmbientPreset, Playback } from "@/features/rooms/ambientAudio";
import { RoomThumbnail } from "@/features/rooms/RoomThumbnail";
import { getUnicodeInitials } from "@/data/homeData";
import {
  PREVIEW_ROOMS,
  type LandingCopy,
  type PreviewRoomId,
  type TimerModeId,
} from "./landingContent";

interface FocoyaRoomPreviewProps {
  copy: LandingCopy["preview"];
  activeRoomId: PreviewRoomId;
  onSelectRoom: (roomId: PreviewRoomId) => void;
  audioState: Playback;
  activePreset: AmbientPreset;
  onToggleRoomAudio: (preset: AmbientPreset) => void;
  enterRoute: string;
  isAuthenticated: boolean;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function FocoyaRoomPreview({
  copy,
  activeRoomId,
  onSelectRoom,
  audioState,
  activePreset,
  onToggleRoomAudio,
  enterRoute,
  isAuthenticated,
}: FocoyaRoomPreviewProps) {
  const [timerMode, setTimerMode] = useState<TimerModeId>("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const activeRoom =
    PREVIEW_ROOMS.find((room) => room.id === activeRoomId) ?? PREVIEW_ROOMS[0];
  const roomCopy = copy.rooms[activeRoom.id];
  const activeMode =
    copy.modes.find((mode) => mode.id === timerMode) ?? copy.modes[0];
  const progressRatio =
    activeMode.seconds > 0
      ? Math.max(0, Math.min(1, secondsLeft / activeMode.seconds))
      : 0;
  const isAudioPlayingHere =
    (audioState === "playing" || audioState === "starting") &&
    activePreset === activeRoom.preset;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setAnnouncement(copy.finishedAnnouncement);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [copy.finishedAnnouncement, running]);

  const handleModeChange = (modeId: TimerModeId, seconds: number) => {
    setRunning(false);
    setTimerMode(modeId);
    setSecondsLeft(seconds);
    setAnnouncement("");
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(activeMode.seconds);
    setAnnouncement("");
  };

  const soundButtonText =
    audioState === "error"
      ? copy.soundErrorLabel
      : isAudioPlayingHere
        ? roomCopy.ambienceLabel
        : `${copy.soundOffLabel}: ${roomCopy.ambienceLabel}`;

  const soundAriaLabel =
    audioState === "error"
      ? copy.soundErrorLabel
      : isAudioPlayingHere
        ? `${copy.soundOnLabel}: ${roomCopy.ambienceLabel}`
        : `${copy.soundOffLabel}: ${roomCopy.ambienceLabel}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="nw-preview-inner">
        <div className="nw-preview-head">
          <h2 className="nw-preview-title">{copy.title}</h2>
          <div className="nw-preview-rule" aria-hidden="true" />
          <div className="nw-preview-subrow">
            <p className="nw-preview-sub">{copy.subtitle}</p>
            <Link to={enterRoute} className="nw-preview-enter-link">
              <span className="nw-circle-arrow nw-circle-arrow--brand">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h13M13 6l6 6-6 6" />
                </svg>
              </span>
              <span>
                {isAuthenticated ? copy.enterRoomAuth : copy.enterRoomGuest}
              </span>
            </Link>
          </div>
        </div>

        <div className="nw-preview-shell">
          <div
            className="nw-preview-stage"
            role="tabpanel"
            id="landing-scene"
            aria-labelledby={'landing-scene-' + activeRoom.id}
            onTouchStart={event => {
              const touch = event.touches[0];
              swipe.current = event.touches.length === 1 && !(event.target as Element).closest('a,button,input')
                ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchCancel={() => { swipe.current = null; }}
            onTouchEnd={event => {
              const start = swipe.current;
              swipe.current = null;
              if (!start || event.touches.length) return;
              const dx = event.changedTouches[0].clientX - start.x;
              const dy = event.changedTouches[0].clientY - start.y;
              if (Math.abs(dx) < 56 || Math.abs(dx) < 2 * Math.abs(dy)) return;
              const index = PREVIEW_ROOMS.indexOf(activeRoom);
              const count = PREVIEW_ROOMS.length;
              onSelectRoom(PREVIEW_ROOMS[(index + (dx < 0 ? 1 : -1) + count) % count].id);
            }}
          >
            <AnimatePresence mode="sync" initial={false}>
              <motion.img
                key={activeRoom.id}
                src={activeRoom.image}
                alt={activeRoom.name}
                width={1280}
                height={720}
                decoding="async"
                className="nw-preview-bg"
                initial={{ opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              />
            </AnimatePresence>
            <div className="nw-preview-vignette" aria-hidden="true" />

            <div className="nw-preview-focus">
              <div className="nw-preview-modes" role="group" aria-label="Pomodoro">
                {copy.modes.map((mode) => {
                  const isSelected = timerMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      className={`nw-preview-mode-btn${isSelected ? " is-active" : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => handleModeChange(mode.id, mode.seconds)}
                    >
                      {isSelected ? (
                        <motion.span
                          layoutId="nw-preview-mode-pill"
                          className="nw-preview-mode-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 34,
                          }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="nw-preview-mode-label">{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className="nw-preview-clock"
                aria-label={formatClock(secondsLeft)}
              >
                {formatClock(secondsLeft)}
              </div>

              <div className="nw-preview-progress" aria-hidden="true">
                <div
                  className="nw-preview-progress-fill"
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>

              <div className="nw-preview-controls">
                <button
                  type="button"
                  className={`nw-preview-start${running ? " is-running" : ""}`}
                  onClick={() => setRunning((prev) => !prev)}
                >
                  {running ? (
                    <Pause size={16} aria-hidden="true" />
                  ) : (
                    <Play size={16} aria-hidden="true" />
                  )}
                  <span>{running ? copy.pauseLabel : copy.startLabel}</span>
                </button>
                <button
                  type="button"
                  className="nw-preview-reset"
                  aria-label={copy.resetLabel}
                  title={copy.resetLabel}
                  onClick={handleReset}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="nw-preview-footer">
              <div className="nw-preview-caption">
                <div className="nw-preview-room-name">{activeRoom.name}</div>
                <div className="nw-preview-room-sub">{roomCopy.subtitle}</div>
              </div>

              <button
                type="button"
                className={`nw-preview-sound${isAudioPlayingHere ? " is-playing" : ""}`}
                aria-pressed={isAudioPlayingHere}
                aria-label={soundAriaLabel}
                onClick={() => onToggleRoomAudio(activeRoom.preset)}
              >
                {isAudioPlayingHere ? (
                  <>
                    <Volume2 size={16} aria-hidden="true" />
                    <span className="nw-eq" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  </>
                ) : (
                  <VolumeX size={16} aria-hidden="true" />
                )}
                <span>{soundButtonText}</span>
              </button>
            </div>
          </div>

          <aside className="nw-preview-rail">
            <div
              className="nw-preview-scenes"
              role="tablist"
              aria-label={copy.tablistAria}
            >
              {PREVIEW_ROOMS.map((room, index) => {
                const selected = room.id === activeRoom.id;
                const sceneAmbience = copy.rooms[room.id].ambienceLabel;
                return (
                  <button
                    key={room.id}
                    type="button"
                    role="tab"
                    id={'landing-scene-' + room.id}
                    aria-controls="landing-scene"
                    tabIndex={selected ? 0 : -1}
                    onKeyDown={event => {
                      const count = PREVIEW_ROOMS.length;
                      const next = ({
                        ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count,
                        ArrowUp: (index + count - 1) % count, ArrowDown: (index + 1) % count,
                        Home: 0, End: count - 1,
                      } as Record<string, number>)[event.key];
                      if (next === undefined) return;
                      event.preventDefault();
                      onSelectRoom(PREVIEW_ROOMS[next].id);
                      event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
                    }}
                    aria-selected={selected}
                    className={`nw-preview-scene-btn${selected ? " is-active" : ""}`}
                    onClick={() => onSelectRoom(room.id)}
                  >
                    <RoomThumbnail
                      src={room.image}
                      alt=""
                      width={108}
                      height={76}
                      className="nw-preview-scene-thumb"
                      aria-hidden="true"
                    />
                    <span className="nw-preview-scene-meta">
                      <span className="nw-preview-scene-name">{room.name}</span>
                      <span className="nw-preview-scene-ambience">
                        {sceneAmbience}
                      </span>
                    </span>
                    <span className="nw-preview-scene-dot" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            <div className="nw-preview-rail-divider" aria-hidden="true" />

            <div className="nw-preview-presence">
              <div className="nw-preview-presence-caption">{copy.demoBadge}</div>
              <ul className="nw-preview-seats" aria-label={copy.demoBadge}>
                {roomCopy.seats.map((seat) => (
                  <li key={seat.name} className="nw-preview-seat">
                    <span className="nw-preview-avatar" aria-hidden="true">
                      {getUnicodeInitials(seat.name)}
                    </span>
                    <span className="nw-preview-seat-name">{seat.name}</span>
                    <span className="nw-preview-seat-status">
                      <i
                        className={
                          seat.studying
                            ? "nw-seat-dot nw-seat-dot--study"
                            : "nw-seat-dot nw-seat-dot--break"
                        }
                        aria-hidden="true"
                      />
                      <span>{seat.status}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="nw-preview-privacy">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>{copy.privacyNote}</span>
            </div>
          </aside>

          <span className="nw-sr-only" aria-live="polite">
            {announcement}
          </span>
        </div>
      </div>
    </MotionConfig>
  );
}
