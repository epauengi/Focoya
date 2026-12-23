import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, DoorOpen, Gamepad2, HelpCircle, History, LayoutDashboard, LogOut, Settings, Shirt, Sparkles, Trees, Trophy, User } from "lucide-react";
import { getSession, logout, subscribeSession } from "@/auth/session";
import { FocoyaMark } from "@/components/home/FocoyaLogo";
import { retainCaroAccessForPath } from "../games/caroAccess";
import { retainGameAccessForPath } from "../games/engine/gameAccess";
import { ProfileAvatar } from "../profile/ProfileAvatar";
import { profileQuery } from "../profile/profileQueries";
import { BadgeUnlockOverlay } from "./BadgeUnlockOverlay";
import { RoomSettings, type SettingsTab } from "./RoomSettings";
import type { UnlockedBadge } from "./studySession";
import {
  readPomodoroPreferences,
  resetPomodoroPreferences,
  validateDurations,
  writePomodoroPreferences,
  type PomodoroDurations,
  type PomodoroPreferences,
} from "./pomodoroPreferences";
import {
  readRoomPreferences,
  resetRoomPreferences,
  validateWallpaper,
  writeAmbientVolumePreference,
  writeWallpaperPreference,
} from "./roomPreferences";
import { readAmbientVolume } from "./ambientAudio";
import "./rooms.css";
import { retainPrivateRoomAccessForPath } from './privateRoomAccess';

export type RoomPreferences = {
  wallpaper: string;
  setWallpaper: (src: string) => boolean;
  ambientVolume: number;
  setAmbientVolume: (volume: number) => boolean;
  displayName: string;
  notifications: boolean;
  autoStart: boolean;
  durations: PomodoroDurations;
  timerPending: boolean;
  setTimerPending: (pending: boolean) => void;
  openSettings: (tab?: SettingsTab) => void;
  notify: (message: string) => void;
  celebrateFocus: () => void;
  announceBadges: (badges: UnlockedBadge[]) => void;
  registerBeforeSignOut: (guard: (() => Promise<boolean>) | null) => void;
};

export function useRoomPreferences() {
  return useOutletContext<RoomPreferences>();
}

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, duration: 0.42 },
      { freq: 783.99, start: 0.14, duration: 0.5 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.055, now + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context restrictions.
  }
}

export function RoomsLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    retainPrivateRoomAccessForPath(pathname);
    retainCaroAccessForPath(pathname);
    retainGameAccessForPath(pathname);
  }, [pathname]);
  useEffect(() => () => {
    retainPrivateRoomAccessForPath('');
    retainCaroAccessForPath('');
    retainGameAccessForPath('');
  }, []);
  const navigate = useNavigate();
  const [initialRoomPrefs] = useState(() => readRoomPreferences());
  const [wallpaper, setWallpaperState] = useState<string>(initialRoomPrefs.wallpaper);
  const [ambientVolume, setAmbientVolumeState] = useState<number>(initialRoomPrefs.ambientVolume);
  const { user } = useSyncExternalStore(subscribeSession, getSession);
  // Observe saved profile changes without adding a profile request to room routes.
  const { data: profile } = useQuery({ ...profileQuery(user?.id), enabled: false });
  const displayName = profile?.displayName ?? user?.displayName ?? "";
  const avatarKey = profile ? profile.avatarKey : user?.avatarKey;
  const [initialPrefs] = useState(() => readPomodoroPreferences());
  const [durations, setDurations] = useState<PomodoroDurations>(initialPrefs.durations);
  const [notifications, setNotifications] = useState<boolean>(initialPrefs.notifications);
  const [autoStart, setAutoStart] = useState<boolean>(initialPrefs.autoStart);
  const pomodoroRef = useRef<PomodoroPreferences>(initialPrefs);
  const [timerPending, setTimerPending] = useState(false);
  const [settings, setSettings] = useState<SettingsTab | null>(null);
  const [badgeQueue, setBadgeQueue] = useState<UnlockedBadge[]>([]);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const inFocusRoom = /^\/rooms\/[^/]+\/?$/.test(pathname) || /^\/games\/[^/]+\/[^/]+\/?$/.test(pathname);
  const authenticated = user !== null;

  const setWallpaper = useCallback((next: string) => {
    const safe = validateWallpaper(next);
    setWallpaperState(safe);
    return writeWallpaperPreference(safe);
  }, []);

  const setAmbientVolume = useCallback((next: number) => {
    const safe = readAmbientVolume(next);
    setAmbientVolumeState(safe);
    return writeAmbientVolumePreference(safe);
  }, []);

  const updateNotifications = useCallback((next: boolean) => {
    const updated = { ...pomodoroRef.current, notifications: next };
    pomodoroRef.current = updated;
    setNotifications(next);
    return writePomodoroPreferences(updated);
  }, []);

  const updateAutoStart = useCallback((next: boolean) => {
    const updated = { ...pomodoroRef.current, autoStart: next };
    pomodoroRef.current = updated;
    setAutoStart(next);
    return writePomodoroPreferences(updated);
  }, []);

  const updateDurations = useCallback((next: PomodoroDurations) => {
    const safe = validateDurations(next);
    const updated = { ...pomodoroRef.current, durations: safe };
    pomodoroRef.current = updated;
    setDurations(safe);
    return writePomodoroPreferences(updated);
  }, []);

  const resetLocalSettings = useCallback(() => {
    const roomReset = resetRoomPreferences();
    setWallpaperState(roomReset.preferences.wallpaper);
    setAmbientVolumeState(roomReset.preferences.ambientVolume);

    const pomodoroReset = resetPomodoroPreferences(undefined, {
      preserveActive: timerPending,
      current: pomodoroRef.current,
    });
    pomodoroRef.current = pomodoroReset.preferences;
    setNotifications(pomodoroReset.preferences.notifications);
    if (!timerPending) {
      setDurations(pomodoroReset.preferences.durations);
      setAutoStart(pomodoroReset.preferences.autoStart);
    }
    return { ok: roomReset.ok && pomodoroReset.ok, preservedActive: timerPending };
  }, [timerPending]);

  const notify = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }, []);

  const celebrateFocus = useCallback(() => {
    playCompletionChime();
    if (typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void import("canvas-confetti")
        .then((mod) => {
          const confetti = mod.default;
          if (typeof confetti === "function") {
            void confetti({
              particleCount: 48,
              spread: 62,
              colors: ["#5b6ef5", "#6ee7b7", "#93c5fd", "#fcd34d"],
              origin: { y: 0.62 },
              disableForReducedMotion: true,
            });
          }
        })
        .catch(() => {});
    }
  }, []);

  const announceBadges = useCallback((badges: UnlockedBadge[]) => {
    if (!badges || badges.length === 0) return;
    setBadgeQueue((prev) => {
      const existingIds = new Set(prev.map((item) => item.code));
      const fresh = badges.filter((item) => !existingIds.has(item.code));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  const dismissCurrentBadge = useCallback(() => {
    setBadgeQueue((prev) => prev.slice(1));
  }, []);

  const viewBadgesFromOverlay = useCallback(() => {
    setBadgeQueue([]);
    navigate("/dashboard#badges");
  }, [navigate]);

  useEffect(() => {
    setBadgeQueue([]);
  }, [user?.id]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    function closeMenu(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape" && menu.current?.open) {
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      } else if (event.target instanceof Node && !menu.current?.contains(event.target) && menu.current) {
        menu.current.open = false;
      }
    }
    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", closeMenu);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("keydown", closeMenu);
    };
  }, []);

  function openSettings(tab: SettingsTab = "theme") {
    if (menu.current?.open) {
      menu.current.querySelector("summary")?.focus();
      menu.current.open = false;
    }
    setSettings(tab);
  }

  const closeSettings = useCallback(() => setSettings(null), []);

  const beforeSignOut = useRef<(() => Promise<boolean>) | null>(null);
  const registerBeforeSignOut = useCallback((guard: (() => Promise<boolean>) | null) => { beforeSignOut.current = guard; }, []);
  const signingOut = useRef(false);
  async function signOut(): Promise<boolean> {
    if (signingOut.current) return false;
    signingOut.current = true;
    try {
      if (beforeSignOut.current && !await beforeSignOut.current()) return false;
      logout();
      navigate("/login", { replace: true });
      return true;
    } finally {
      signingOut.current = false;
    }
  }

  return (
    <div className={`rooms-shell${inFocusRoom ? " rooms-shell--focus" : ""}`}>
      <a className="rooms-skip" href="#room-main">Đến nội dung chính</a>
      {!inFocusRoom && (
        <div className="rooms-header-wrap">
          <header className="rooms-header">
            <Link to="/" className="rooms-brand" aria-label="Focoya — Trang chủ">
              <FocoyaMark size={28} className="rooms-brand-mark" />
              <span>Focoya</span>
            </Link>
            <nav className="rooms-nav" aria-label="Điều hướng phòng học">
              <Link to="/" className="rooms-nav-link">
                <span>Trang chủ</span>
              </Link>
              <NavLink to="/dashboard" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Dashboard</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/rooms" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Khám phá</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/my-rooms" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Phòng của tôi</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/history" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Lịch sử</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/games" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Giải trí</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/character" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Nhân vật</span>
                  </>
                )}
              </NavLink>
              <NavLink to="/wishing-tree" className="rooms-nav-link">
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="rooms-nav-pill"
                        className="rooms-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="rooms-nav-label" data-active={isActive}>Điều ước</span>
                  </>
                )}
              </NavLink>
            </nav>
            <div className="rooms-account-wrap">
              {!authenticated && <Link className="rooms-login" to="/login">Đăng nhập</Link>}
              <details className="rooms-account" ref={menu}>
                <summary aria-label="Mở tài khoản và cài đặt">
                  <ProfileAvatar className="rooms-avatar" avatarKey={avatarKey} displayName={displayName} />
                  <b>{displayName}</b>
                  <ChevronDown size={14} strokeWidth={2.2} className="rooms-account-chevron" aria-hidden="true" />
                </summary>
                <div className="rooms-account-menu">
                  <strong>{displayName}</strong>
                  <small>{user?.email}</small>
                  <Link to="/profile" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <User size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Hồ sơ</span>
                  </Link>
                  <Link to="/character" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <Shirt size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Tủ đồ nhân vật</span>
                  </Link>
                  <Link to="/dashboard" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <LayoutDashboard size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Dashboard</span>
                  </Link>
                  <Link to="/leaderboard" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <Trophy size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Bảng xếp hạng</span>
                  </Link>
                  <Link to="/my-rooms" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <DoorOpen size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Phòng của tôi</span>
                  </Link>
                  <Link to="/history" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <History size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Lịch sử học</span>
                  </Link>
                  <Link to="/games" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <Gamepad2 size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Giải trí</span>
                  </Link>
                  <Link to="/wishing-tree" onClick={() => { if (menu.current) menu.current.open = false; }}>
                    <Trees size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Cây điều ước</span>
                  </Link>
                  <button onClick={() => openSettings("theme")}>
                    <Settings size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Cài đặt</span>
                  </button>
                  <button onClick={() => openSettings("help")}>
                    <HelpCircle size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span>Trợ giúp</span>
                  </button>
                  <div className="rooms-account-divider" aria-hidden="true" />
                  {authenticated ? (
                    <button className="rooms-danger" onClick={() => { void signOut(); }}>
                      <LogOut size={15} strokeWidth={1.9} aria-hidden="true" />
                      <span>Đăng xuất</span>
                    </button>
                  ) : (
                    <Link to="/login">Đăng nhập</Link>
                  )}
                </div>
              </details>
            </div>
          </header>
        </div>
      )}
      <Outlet context={{ wallpaper, setWallpaper, ambientVolume, setAmbientVolume, displayName, notifications, autoStart, durations, timerPending, setTimerPending, openSettings, notify, celebrateFocus, announceBadges, registerBeforeSignOut } satisfies RoomPreferences} />
      {badgeQueue.length > 0 && (
        <BadgeUnlockOverlay
          badge={badgeQueue[0]}
          remainingCount={badgeQueue.length - 1}
          unlockedTotal={profile?.badgesCount ?? null}
          catalogTotal={6}
          onDismiss={dismissCurrentBadge}
          onViewBadges={viewBadgesFromOverlay}
        />
      )}
      {settings !== null && <RoomSettings
        initialTab={settings}
        wallpaper={wallpaper}
        onWallpaperChange={setWallpaper}
        ambientVolume={ambientVolume}
        onAmbientVolumeChange={setAmbientVolume}
        notifications={notifications}
        onNotificationsChange={updateNotifications}
        autoStart={autoStart}
        onAutoStartChange={updateAutoStart}
        durations={durations}
        onDurationsChange={updateDurations}
        timerPending={timerPending}
        authenticated={authenticated}
        userId={user?.id}
        displayName={displayName}
        email={user?.email ?? ""}
        avatarKey={avatarKey}
        onResetLocalSettings={resetLocalSettings}
        onClose={closeSettings}
        onSignOut={signOut}
        notify={notify}
      />}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="rooms-toast"
            className="rooms-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <Sparkles size={15} strokeWidth={2} className="rooms-toast-icon" aria-hidden="true" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
