import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { AmbientPreset, Playback } from "@/features/rooms/ambientAudio";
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

  const activeRoom =
    PREVIEW_ROOMS.find((room) => room.id === activeRoomId) ?? PREVIEW_ROOMS[0];
  const roomCopy = copy.rooms[activeRoom.id];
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
    const current =
      copy.modes.find((mode) => mode.id === timerMode) ?? copy.modes[0];
    setRunning(false);
    setSecondsLeft(current.seconds);
    setAnnouncement("");
  };

  return (
    <div className="nw-preview-inner">
      <div className="nw-preview-head">
        <div>
          <h2 className="nw-preview-title">{copy.title}</h2>
          <p className="nw-preview-sub">{copy.subtitle}</p>
        </div>

        <div
          className="nw-preview-tabs"
          role="tablist"
          aria-label={copy.tablistAria}
        >
          {PREVIEW_ROOMS.map((room) => {
            const selected = room.id === activeRoom.id;
            return (
              <button
                key={room.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`nw-preview-tab${selected ? " is-active" : ""}`}
                onClick={() => onSelectRoom(room.id)}
              >
                {room.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="nw-preview-window">
        <img
          src={activeRoom.image}
          alt={activeRoom.name}
          width={1280}
          height={720}
          loading="lazy"
          decoding="async"
          className="nw-preview-bg"
        />
        <div className="nw-preview-scrim" aria-hidden="true" />

        <div className="nw-preview-top">
          <div className="nw-preview-room-badge">
            <span className="nw-preview-room-name">{activeRoom.name}</span>
            <span className="nw-preview-room-sub">{roomCopy.subtitle}</span>
          </div>
          <span className="nw-preview-demo-pill">{copy.demoBadge}</span>
        </div>

        <div className="nw-preview-center">
          <div className="nw-preview-modes" role="group" aria-label="Pomodoro">
            {copy.modes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`nw-preview-mode-btn${timerMode === mode.id ? " is-active" : ""}`}
                aria-pressed={timerMode === mode.id}
                onClick={() => handleModeChange(mode.id, mode.seconds)}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="nw-preview-clock" aria-label={formatClock(secondsLeft)}>
            {formatClock(secondsLeft)}
          </div>

          <div className="nw-preview-controls">
            <button
              type="button"
              className="nw-preview-start"
              onClick={() => setRunning((prev) => !prev)}
            >
              {running ? copy.pauseLabel : copy.startLabel}
            </button>
            <button
              type="button"
              className="nw-preview-reset"
              onClick={handleReset}
            >
              {copy.resetLabel}
            </button>
          </div>

          <ul className="nw-preview-seats" aria-label={copy.demoBadge}>
            {roomCopy.seats.map((seat) => (
              <li key={seat.name} className="nw-preview-seat">
                <span className="nw-preview-avatar" aria-hidden="true">
                  {getUnicodeInitials(seat.name)}
                </span>
                <span className="nw-preview-seat-meta">
                  <strong>{seat.name}</strong>
                  <small>
                    <i
                      className={
                        seat.studying
                          ? "nw-seat-dot nw-seat-dot--study"
                          : "nw-seat-dot nw-seat-dot--break"
                      }
                      aria-hidden="true"
                    />
                    {seat.status}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="nw-preview-bar">
          <button
            type="button"
            className={`nw-preview-sound${isAudioPlayingHere ? " is-playing" : ""}`}
            aria-pressed={isAudioPlayingHere}
            onClick={() => onToggleRoomAudio(activeRoom.preset)}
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
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {isAudioPlayingHere ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              )}
            </svg>
            <span>
              {audioState === "error"
                ? copy.soundErrorLabel
                : isAudioPlayingHere
                  ? `${copy.soundOnLabel}: ${roomCopy.ambienceLabel}`
                  : `${copy.soundOffLabel} · ${roomCopy.ambienceLabel}`}
            </span>
          </button>

          <div className="nw-preview-bar-right">
            <span className="nw-preview-privacy">{copy.privacyNote}</span>
            <Link to={enterRoute} className="nw-preview-cta">
              <span>
                {isAuthenticated ? copy.enterRoomAuth : copy.enterRoomGuest}
              </span>
            </Link>
          </div>
        </div>

        <span className="nw-sr-only" aria-live="polite">
          {announcement}
        </span>
      </div>
    </div>
  );
}
