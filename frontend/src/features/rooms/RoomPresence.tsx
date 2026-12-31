import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getAccessToken, getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { Link } from 'react-router';
import { rejectPrivateRoomAccess } from './privateRoomAccess';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { AvatarFrameOverlay } from '../profile/AvatarFrameOverlay';
import { getAvatarKey as getLegacyAvatarKey } from '../profile/profile';
import { CharacterAvatarImage } from '../character/CharacterAvatarImage';
import { decodeCharacterAvatarKey, DEFAULT_CHARACTER_APPEARANCE, makePresetAppearance, normalizeFrameCode, presetToAppearance } from '../character/characterModel';
import { applyPresetMutation, characterHubQuery, updateLoadoutMutation } from '../character/characterQueries';
import { createRoomPresence, type PresenceState, type PresenceStatus, type PresenceUser, type RoomStickerReaction } from './realtime';
import { initialChatState, type ChatState } from './roomChat';
import { projectPresence, type PresencePresentation } from './presencePresentation';
import './room-presence.css';

const TimerPresenceContext = createContext<{
  ready: boolean;
  setTimerStatus: (status: PresenceStatus | null) => void;
}>({ ready: false, setTimerStatus: () => {} });

export const useTimerPresence = () => useContext(TimerPresenceContext);

export type RoomChatContextValue = {
  chat: ChatState;
  selfUserId?: string;
  sendMessage: (content: string) => { ok: boolean; clientMessageId?: string };
  setOpen: (open: boolean) => void;
  clearError: () => void;
};

const defaultChatState = initialChatState();
const RoomChatContext = createContext<RoomChatContextValue>({
  chat: defaultChatState,
  sendMessage: () => ({ ok: false }),
  setOpen: () => {},
  clearError: () => {},
});

export const useRoomChat = () => useContext(RoomChatContext);

export type FloatingReactionItem = RoomStickerReaction & {
  lanePercent: number;
  tiltDeg: number;
};

export type RoomReactionContextValue = {
  ready: boolean;
  reactions: FloatingReactionItem[];
  sendReaction: (stickerId: string) => boolean;
};

const RoomReactionContext = createContext<RoomReactionContextValue>({
  ready: false,
  reactions: [],
  sendReaction: () => false,
});

export const useRoomReactions = () => useContext(RoomReactionContext);

const initialState: PresenceState = {
  connection: 'connecting', snapshot: null, error: '', errorCode: null,
};
const connectionLabels = {
  connecting: 'Đang vào phòng…', reconnecting: 'Đang kết nối lại…',
  connected: 'Đang kết nối', disconnected: 'Đã ngắt kết nối', error: 'Chưa kết nối',
};
const statusLabels: Record<PresenceStatus, string> = {
  STUDYING: 'Đang học', BREAK: 'Đang nghỉ', IDLE: 'Sẵn sàng',
};
const seatLimit = 3;
type Motion = {
  joining: Map<string, number>;
  leaving: { user: PresenceUser; offset: number; revision: number }[];
};
const noMotion: Motion = { joining: new Map(), leaving: [] };
const identity = (user: PresenceUser) => user.userId.toLowerCase();
function visibleSeats(users: readonly PresenceUser[], selfId: string | undefined) {
  const self = users.find((user) => identity(user) === selfId);
  return self ? [self, ...users.filter((user) => user !== self).slice(0, seatLimit - 1)] : users.slice(0, seatLimit);
}

const motionQuery = '(prefers-reduced-motion: reduce)';
const prefersReducedMotion = () => matchMedia(motionQuery).matches;
function subscribeMotion(change: () => void) {
  const media = matchMedia(motionQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

function SeatAvatar({ user }: { user: PresenceUser }) {
  const character = decodeCharacterAvatarKey(user.avatarKey);
  const legacy = getLegacyAvatarKey(user.avatarKey);
  if (character || !legacy) {
    return (
      <CharacterAvatarImage
        appearance={character ?? DEFAULT_CHARACTER_APPEARANCE}
        variant="bust"
        pose={user.status}
        size={144}
        className="focus-seat__chibi"
      />
    );
  }
  return <ProfileAvatar className="focus-seat__avatar" avatarKey={user.avatarKey} displayName={user.displayName} />;
}

function Seat({
  user,
  self,
  onSelfClick,
  quickOpen,
}: {
  user: PresenceUser;
  self: boolean;
  onSelfClick?: () => void;
  quickOpen?: boolean;
}) {
  const frameCode = normalizeFrameCode(decodeCharacterAvatarKey(user.avatarKey)?.frameCode);
  const hasFrame = frameCode !== 'f0';
  const inner = <>
    <span
      className={`focus-seat__portrait${hasFrame ? ' avatar-framed' : ''}`}
      data-self={self}
      data-status={user.status}
      data-avatar-frame={hasFrame ? frameCode : undefined}
    >
      <span className="focus-seat__portrait-inner">
        <SeatAvatar user={user} />
      </span>
      {hasFrame && <AvatarFrameOverlay frameCode={frameCode} />}
    </span>
    <span className="focus-seat__name" title={user.displayName}>{self ? 'Bạn' : user.displayName}</span>
    <span className="focus-seat__status" data-status={user.status}>{statusLabels[user.status]}</span>
  </>;
  if (self && onSelfClick) {
    return (
      <button
        type="button"
        className="focus-seat__btn"
        aria-expanded={Boolean(quickOpen)}
        aria-label="Đổi nhanh ngoại hình nhân vật"
        title="Nhấn để đổi nhanh ngoại hình"
        onClick={onSelfClick}
      >
        {inner}
      </button>
    );
  }
  return inner;
}

function SelfPresetPopover({ userId, onClose }: { userId: string; onClose: () => void }) {
  const generation = getSessionGeneration();
  const hubQuery = useQuery(characterHubQuery(userId));
  const applyMut = useMutation(applyPresetMutation(userId, generation));
  const equipPresetMut = useMutation(updateLoadoutMutation(userId, generation));
  const presets = hubQuery.data?.presets ?? [];
  const ownedCharacters = (hubQuery.data?.catalog ?? []).filter(
    (item) => item.category === 'SKIN' && item.owned,
  );
  const busy = applyMut.isPending || equipPresetMut.isPending;

  return (
    <section
      className="focus-preset-popover"
      aria-label="Đổi nhanh ngoại hình nhân vật"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="focus-preset-popover__head">
        <strong>Đổi nhanh ngoại hình</strong>
        <button type="button" onClick={onClose} aria-label="Đóng">×</button>
      </div>
      {hubQuery.isPending ? (
        <p className="focus-preset-popover__hint">Đang tải nhân vật…</p>
      ) : presets.length === 0 && ownedCharacters.length === 0 ? (
        <p className="focus-preset-popover__hint">Chưa có ngoại hình nào để đổi nhanh.</p>
      ) : (
        <ul className="focus-preset-popover__list">
          {ownedCharacters.slice(0, 6).map((charItem) => {
            const active =
              hubQuery.data?.loadout.mode === 'PRESET' &&
              hubQuery.data?.loadout.activePresetCode === charItem.code;
            return (
              <li key={charItem.code}>
                <button
                  type="button"
                  disabled={busy}
                  data-active={active || undefined}
                  onClick={() => {
                    void equipPresetMut
                      .mutateAsync({ mode: 'PRESET', activePresetCode: charItem.code })
                      .then(() => onClose());
                  }}
                >
                  <CharacterAvatarImage
                    appearance={makePresetAppearance(charItem.code)}
                    variant="head"
                    pose="IDLE"
                    size={64}
                  />
                  <span>{charItem.name}</span>
                </button>
              </li>
            );
          })}
          {presets.map((preset) => {
            const active =
              hubQuery.data?.loadout.mode === 'CUSTOM' &&
              hubQuery.data?.loadout.avatarKey === preset.avatarKey;
            return (
              <li key={preset.id}>
                <button
                  type="button"
                  disabled={busy}
                  data-active={active || undefined}
                  onClick={() => {
                    void applyMut.mutateAsync(preset.id).then(() => onClose());
                  }}
                >
                  <CharacterAvatarImage
                    appearance={presetToAppearance(preset)}
                    variant="head"
                    pose="IDLE"
                    size={64}
                  />
                  <span>{preset.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Link className="focus-preset-popover__link" to="/character" onClick={onClose}>
        Mở Tủ đồ nhân vật
      </Link>
    </section>
  );
}

export function RoomPresence({ roomId, maxSlots, initialInviteCode, children }: {
  roomId: string;
  maxSlots: number;
  initialInviteCode?: string;
  children: (details: ReactNode, seats: ReactNode) => ReactNode;
}) {
  const session = useSyncExternalStore(subscribeSession, getSession);
  const reducedMotion = useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => true);
  const [connection, setConnection] = useState<{ session: typeof session; presence: PresenceState; members: PresencePresentation | null }>({
    session, presence: initialState, members: null,
  });
  const [chatConnection, setChatConnection] = useState<{ session: typeof session; chat: ChatState }>({
    session, chat: defaultChatState,
  });
  const [reactions, setReactions] = useState<FloatingReactionItem[]>([]);
  const reactionTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const seenReactionIds = useRef<Set<string>>(new Set());
  const lastReactionSentAt = useRef<number>(0);

  const pushReaction = useCallback((reaction: RoomStickerReaction) => {
    if (seenReactionIds.current.has(reaction.id)) return;
    seenReactionIds.current.add(reaction.id);
    if (seenReactionIds.current.size > 64) {
      const oldest = seenReactionIds.current.values().next().value;
      if (oldest) seenReactionIds.current.delete(oldest);
    }
    const lanePercent = 22 + Math.floor(Math.random() * 56);
    const tiltDeg = Math.round((Math.random() * 14 - 7) * 10) / 10;
    const item: FloatingReactionItem = { ...reaction, lanePercent, tiltDeg };
    setReactions((prev) => [...prev.slice(-11), item]);
    const timerId = setTimeout(() => {
      reactionTimers.current.delete(reaction.id);
      setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 4800);
    reactionTimers.current.set(reaction.id, timerId);
  }, []);
  const [motion, setMotion] = useState(noMotion);
  const [attempt, setAttempt] = useState(0);
  const [inviteCode, setInviteCode] = useState('');
  const [submittedCode, setSubmittedCode] = useState(initialInviteCode ?? '');
  const [paused, setPaused] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const seatsRef = useRef<HTMLElement>(null);
  const controller = useRef<ReturnType<typeof createRoomPresence> | null>(null);
  const chatOpenRef = useRef(false);
  const timerIntent = useRef<PresenceStatus | null>(null);
  const [timerControlled, setTimerControlled] = useState(false);
  const setTimerStatus = useCallback((status: PresenceStatus | null) => {
    if (timerIntent.current === status) return;
    const previous = timerIntent.current;
    timerIntent.current = status;
    setTimerControlled(status !== null);
    if (status !== null || previous !== null) {
      const userId = getSession().user?.id;
      lastStatus.current = userId ? { userId, status: status ?? 'IDLE' } : null;
      controller.current?.setTimerStatus(status);
    }
  }, []);
  const panel = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const lastStatus = useRef<{ userId: string; status: PresenceStatus } | null>(null);
  const inviteId = useId();
  const statusId = useId();
  const panelId = useId();

  useEffect(() => { if (reducedMotion) setMotion(noMotion); }, [reducedMotion]);
  useEffect(() => {
    if (!presetOpen) return;
    function close(event: MouseEvent) {
      if (event.target instanceof Node && !seatsRef.current?.contains(event.target)) {
        setPresetOpen(false);
      }
    }
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [presetOpen]);

  useEffect(() => {
    if (paused || session.status !== 'authenticated') return;
    let active = true;
    let client: ReturnType<typeof createRoomPresence>;
    const timers = reactionTimers.current;
    const seen = seenReactionIds.current;
    let previous: PresencePresentation | null = null;
    const selfId = session.user?.id.toLowerCase();
    try {
      const apiBase = import.meta.env.VITE_API_BASE_URL;
      if (!apiBase) throw new Error('Missing API origin');
      const endpoint = new URL(apiBase);
      if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) throw new Error('Invalid API origin');
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
      endpoint.pathname = '/ws-room';
      endpoint.search = '';
      endpoint.hash = '';
      client = createRoomPresence({
        roomId, userId: session.user?.id, inviteCode: submittedCode || undefined, url: endpoint.href,
        getToken: getAccessToken,
        onReaction: (reaction) => {
          if (!active) return;
          pushReaction(reaction);
        },
        onChatChange: (nextChat) => {
          if (!active) return;
          setChatConnection({ session, chat: nextChat });
        },
        onChange: (next) => {
          if (!active) return;
          if (initialInviteCode && next.errorCode && ['FORBIDDEN', 'INVALID_INVITE_CODE', 'ROOM_NOT_FOUND', 'UNAUTHORIZED'].includes(next.errorCode)) rejectPrivateRoomAccess(roomId, next.errorCode);
          const before = previous;
          const current = next.connection === 'connected' && next.snapshot ? projectPresence(before, next.snapshot) : null;
          previous = current;
          const self = current?.users.find((user) => identity(user) === selfId);
          if (self) lastStatus.current = { userId: self.userId, status: self.status };
          setConnection({ session, presence: next, members: current });
          if (!before || !current || prefersReducedMotion()) {
            setMotion(noMotion);
          } else if (current.entered.length || current.exited.length) {
            const visibleIds = new Set(visibleSeats(current.users, selfId).map(identity));
            const memberIds = new Set(current.users.map(identity));
            const oldSeats = visibleSeats(before.users, selfId);
            const oldSlots = Math.min(before.users.length, seatLimit + 1);
            setMotion((motion) => {
              const joining = new Map([...motion.joining].filter(([id]) => visibleIds.has(id)));
              for (const userId of current.entered) {
                const id = userId.toLowerCase();
                if (visibleIds.has(id)) joining.set(id, current.revision);
              }
              return {
                joining,
                leaving: [
                  ...motion.leaving.filter(({ user }) => !memberIds.has(identity(user))),
                  ...oldSeats.flatMap((user, index) => memberIds.has(identity(user)) ? [] : [{
                    user, offset: index - (oldSlots - 1) / 2, revision: current.revision,
                  }]),
                ],
              };
            });
          }
        },
      });
      controller.current = client;
      client.setChatOpen(chatOpenRef.current);
      const saved = lastStatus.current;
      if (timerIntent.current !== null) client.setTimerStatus(timerIntent.current);
      else if (saved && saved.userId === session.user?.id) client.setStatus(saved.status);
      client.connect();
    } catch {
      setConnection({ session, members: null, presence: {
        connection: 'error', snapshot: null, error: 'Không thể kết nối. Kiểm tra VITE_API_BASE_URL và thử lại.', errorCode: null,
      } });
      setChatConnection({ session, chat: defaultChatState });
    }
    return () => {
      active = false;
      controller.current = null;
      client?.disconnect();
      for (const timerId of timers.values()) clearTimeout(timerId);
      timers.clear();
      seen.clear();
      setReactions([]);
    };
    // Authentication publishes a new session on token refresh; replace the old socket.
  }, [roomId, submittedCode, initialInviteCode, attempt, paused, session, pushReaction]);

  const presence = connection.session === session ? connection.presence : initialState;
  const chat = !paused && chatConnection.session === session ? chatConnection.chat : defaultChatState;
  const members = presence.connection === 'connected' && presence.snapshot ? connection.members : null;
  const users = members?.users ?? [];
  const selfId = session.user?.id.toLowerCase();
  const self = users.find((user) => identity(user) === selfId);
  const needsCode = presence.errorCode === 'FORBIDDEN' || presence.errorCode === 'INVALID_INVITE_CODE';
  const animation = reducedMotion || !members ? noMotion : motion;

  const sendMessage = useCallback((content: string) => {
    return controller.current?.sendChatMessage(content) ?? { ok: false };
  }, []);
  const setChatOpen = useCallback((open: boolean) => {
    chatOpenRef.current = open;
    controller.current?.setChatOpen(open);
  }, []);
  const clearChatError = useCallback(() => {
    controller.current?.clearChatError();
  }, []);
  const chatContextValue = useMemo<RoomChatContextValue>(() => ({
    chat,
    selfUserId: session.user?.id,
    sendMessage,
    setOpen: setChatOpen,
    clearError: clearChatError,
  }), [chat, session.user?.id, sendMessage, setChatOpen, clearChatError]);

  const sendReaction = useCallback((stickerId: string) => {
    const nowMs = Date.now();
    if (nowMs - lastReactionSentAt.current < 1000) return false;
    const clientReactionId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `r-${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const ok = controller.current?.sendReaction(stickerId, clientReactionId) ?? false;
    if (ok) {
      lastReactionSentAt.current = nowMs;
      pushReaction({
        id: clientReactionId,
        roomId,
        userId: session.user?.id ?? 'self',
        displayName: self?.displayName ?? session.user?.displayName ?? 'Bạn',
        stickerId,
        sentAt: new Date(nowMs).toISOString(),
      });
    }
    return ok;
  }, [pushReaction, roomId, self?.displayName, session.user?.displayName, session.user?.id]);

  const reactionContextValue = useMemo<RoomReactionContextValue>(() => ({
    ready: Boolean(self && members),
    reactions,
    sendReaction,
  }), [self, members, reactions, sendReaction]);

  function showMembers() {
    if (panel.current) panel.current.open = true;
    summary.current?.focus();
  }

  function reconnect() {
    setConnection({ session, presence: initialState, members: null });
    setChatConnection({ session, chat: defaultChatState });
    setMotion(noMotion);
    setPaused(false);
    setAttempt((value) => value + 1);
  }

  const details = <>
    <span className="focus-sr-only" role="status">{connectionLabels[presence.connection]}</span>
    <details ref={panel} className="focus-presence" onKeyDown={(event) => {
      if (event.key !== 'Escape' || !panel.current?.open) return;
      panel.current.open = false;
      summary.current?.focus();
      event.stopPropagation();
    }}>
      <summary ref={summary} aria-controls={panelId}>
        <span className="focus-presence__signal" data-connected={Boolean(members)} aria-hidden="true" />
        <span>{members && presence.snapshot ? `${presence.snapshot.onlineCount}/${maxSlots} người` : connectionLabels[presence.connection]}</span>
        <svg className="focus-presence__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <section id={panelId} className="focus-presence__panel" aria-label="Thành viên phòng">
        <div className="focus-presence__heading">
          <h2>Trong phòng</h2>
          {presence.connection !== 'connected' && <span>{connectionLabels[presence.connection]}</span>}
        </div>
        {presence.error && <p className="focus-presence__error" role="alert">{presence.error}</p>}
        {needsCode && <form onSubmit={(event) => {
          event.preventDefault();
          setSubmittedCode(inviteCode.trim().toUpperCase());
          reconnect();
        }}>
          <label htmlFor={inviteId}>Mã mời phòng riêng</label>
          <div className="focus-presence__invite">
            <input id={inviteId} value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} required minLength={6} maxLength={6} pattern="[A-Za-z0-9]{6}" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <button type="submit">Vào phòng</button>
          </div>
        </form>}
        {members && <>
          {self && <>
            <label htmlFor={statusId}>Trạng thái của bạn</label>
            <select id={statusId} value={self.status} disabled={timerControlled} title={timerControlled ? 'Trạng thái tự cập nhật theo Pomodoro.' : undefined} onChange={(event) => controller.current?.setStatus(event.target.value as PresenceStatus)}>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </>}
          <ul className="focus-presence__members">
            {users.map((user) => <li key={user.userId}>
              <ProfileAvatar className="focus-presence__avatar" avatarKey={user.avatarKey} displayName={user.displayName} />
              <span className="focus-presence__name">{user.displayName}{identity(user) === selfId ? ' (bạn)' : ''}</span>
              <span className="focus-presence__status">{statusLabels[user.status]}</span>
            </li>)}
          </ul>
        </>}
        <div className="focus-presence__actions">
          {presence.connection !== 'disconnected' && presence.connection !== 'error' ? <button type="button" onClick={() => {
            controller.current?.disconnect();
            setPaused(true);
          }}>Ngắt kết nối</button> : !needsCode && <button type="button" onClick={reconnect}>Kết nối lại</button>}
        </div>
      </section>
    </details>
  </>;

  const seats = members && users.length > 0 ? (
    <section ref={seatsRef} className="focus-seats" aria-label="Chỗ ngồi trong phòng">
      {presetOpen && session.user?.id && (
        <SelfPresetPopover userId={session.user.id} onClose={() => setPresetOpen(false)} />
      )}
      <ul className="focus-seats__list">
        {visibleSeats(users, selfId).map((user) => {
          const id = identity(user);
          const isSelf = id === selfId;
          const enteredAt = animation.joining.get(id);
          return <li key={user.userId} className="focus-seat" data-entering={enteredAt !== undefined || undefined} onAnimationEnd={() => {
            setMotion((current) => {
              if (current.joining.get(id) !== enteredAt || enteredAt === undefined) return current;
              const joining = new Map(current.joining);
              joining.delete(id);
              return { ...current, joining };
            });
          }}><Seat
            user={user}
            self={isSelf}
            quickOpen={presetOpen}
            onSelfClick={isSelf ? () => setPresetOpen((open) => !open) : undefined}
          /></li>;
        })}
        {users.length > seatLimit && <li className="focus-seat focus-seat--more">
          <button type="button" aria-controls={panelId} aria-label={`Xem tất cả thành viên, còn ${users.length - seatLimit} người`} onClick={showMembers}>+{users.length - seatLimit}</button>
        </li>}
      </ul>
      {animation.leaving.map(({ user, offset, revision }) => <div key={user.userId} className="focus-seat focus-seat--leaving" aria-hidden="true" style={{ '--seat-offset': offset } as CSSProperties} onAnimationEnd={() => {
        setMotion((current) => ({ ...current, leaving: current.leaving.filter((ghost) => identity(ghost.user) !== identity(user) || ghost.revision !== revision) }));
      }}><Seat user={user} self={identity(user) === selfId} /></div>)}
    </section>
  ) : null;

  return <TimerPresenceContext.Provider value={{ ready: Boolean(self && members), setTimerStatus }}>
    <RoomChatContext.Provider value={chatContextValue}>
      <RoomReactionContext.Provider value={reactionContextValue}>
        {presence.connection === 'error' && <section className="focus-admission-error" role="alert" aria-label="Chưa được vào phòng">
          <h1>Chưa thể vào phòng</h1><p>{presence.error || 'Không thể xác nhận quyền vào phòng này.'}</p>
          {!needsCode && <button type="button" onClick={reconnect}>Thử lại</button>}
          <Link to="/my-rooms">Quay về Phòng của tôi</Link>
          <Link to="/rooms">Chọn phòng khác</Link>
          {presence.errorCode === 'UNAUTHORIZED' && <Link to="/login">Đăng nhập lại</Link>}
        </section>}
        {children(details, seats)}
      </RoomReactionContext.Provider>
    </RoomChatContext.Provider>
  </TimerPresenceContext.Provider>;
}
