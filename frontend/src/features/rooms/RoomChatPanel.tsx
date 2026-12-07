import {
  Component,
  useEffect,
  useId,
  useRef,
  useState,
  type ErrorInfo,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, MessageCircle, Send, X } from 'lucide-react';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { useRoomChat } from './RoomPresence';
import {
  countCodepoints,
  MAX_CHAT_CODEPOINTS,
  validateChatContent,
  type RoomChatMessage,
} from './roomChat';
import './room-chat.css';

class ChatErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RoomChat render failure:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <button
          type="button"
          className="focus-tool focus-chat__toggle"
          disabled
          aria-label="Trò chuyện phòng tạm thời gặp sự cố"
          title="Trò chuyện tạm thời không khả dụng"
        >
          <ChatIcon />
        </button>
      );
    }
    return this.props.children;
  }
}

function ChatIcon() {
  return <MessageCircle size={20} strokeWidth={1.85} aria-hidden="true" />;
}

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatSentTime(sentAt: string): string {
  const ms = Date.parse(sentAt);
  if (!Number.isFinite(ms)) return '';
  try {
    return timeFormatter.format(ms);
  } catch {
    return '';
  }
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= 44;
}

function RoomChatInner() {
  const { chat, selfUserId, sendMessage, setOpen, clearError } = useRoomChat();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState('');
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const panelId = useId();
  const inputId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const nearBottomRef = useRef(true);
  const composingRef = useRef(false);
  const prevLastMsgIdRef = useRef<string | null>(null);
  const pendingDraftRef = useRef<{ clientMessageId: string; rawDraft: string } | null>(null);

  const trimmedCodepoints = countCodepoints(draft.trim());
  const overLimit = trimmedCodepoints > MAX_CHAT_CODEPOINTS;
  const cooldownSeconds =
    chat.cooldownUntil > nowMs ? Math.max(1, Math.ceil((chat.cooldownUntil - nowMs) / 1000)) : 0;

  useEffect(() => {
    const current = Date.now();
    setNowMs(current);
    if (chat.cooldownUntil <= current) return;
    const id = setInterval(() => {
      const tick = Date.now();
      setNowMs(tick);
      if (tick >= chat.cooldownUntil) {
        clearInterval(id);
      }
    }, 500);
    return () => clearInterval(id);
  }, [chat.cooldownUntil]);

  // Clear draft only when our own submitted clientMessageId is confirmed and draft was unchanged.
  useEffect(() => {
    const submitted = pendingDraftRef.current;
    if (!submitted) return;
    if (chat.lastAcceptedClientMessageId === submitted.clientMessageId) {
      pendingDraftRef.current = null;
      if (draft === submitted.rawDraft) {
        setDraft('');
        setLocalError('');
      }
    }
  }, [chat.lastAcceptedClientMessageId, draft]);

  // Scroll to bottom on open and focus input.
  useEffect(() => {
    setOpen(isOpen);
    if (!isOpen) {
      setHasNewBelow(false);
      return;
    }
    nearBottomRef.current = true;
    const raf = requestAnimationFrame(() => {
      const list = listRef.current;
      if (list) {
        list.scrollTop = list.scrollHeight;
      }
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, setOpen]);

  // Auto-scroll on new messages only if near bottom or message is from self.
  useEffect(() => {
    const last: RoomChatMessage | undefined = chat.messages.at(-1);
    const lastId = last?.id ?? null;
    const changed = lastId !== null && lastId !== prevLastMsgIdRef.current;
    prevLastMsgIdRef.current = lastId;
    if (!isOpen || !changed || !last) return;

    const list = listRef.current;
    if (!list) return;
    const fromSelf =
      Boolean(selfUserId) && last.senderId.toLowerCase() === selfUserId!.toLowerCase();

    if (nearBottomRef.current || fromSelf) {
      requestAnimationFrame(() => {
        if (listRef.current) {
          listRef.current.scrollTop = listRef.current.scrollHeight;
          nearBottomRef.current = true;
          setHasNewBelow(false);
        }
      });
    } else {
      setHasNewBelow(true);
    }
  }, [chat.messages, isOpen, selfUserId]);

  function closeDrawer() {
    setIsOpen(false);
    requestAnimationFrame(() => toggleRef.current?.focus());
  }

  function handleContainerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && isOpen) {
      event.stopPropagation();
      event.preventDefault();
      closeDrawer();
    }
  }

  function handleSubmit() {
    if (chat.pending !== null || cooldownSeconds > 0 || !chat.ready) return;
    const check = validateChatContent(draft);
    if (!check.ok) {
      setLocalError(check.error);
      return;
    }
    setLocalError('');
    const result = sendMessage(draft);
    if (result.ok && result.clientMessageId) {
      pendingDraftRef.current = { clientMessageId: result.clientMessageId, rawDraft: draft };
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      !composingRef.current &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      handleSubmit();
    }
  }

  function jumpToLatest() {
    const list = listRef.current;
    if (!list) return;
    list.scrollTop = list.scrollHeight;
    nearBottomRef.current = true;
    setHasNewBelow(false);
  }

  const badgeLabel = chat.unreadCount > 99 ? '99+' : String(chat.unreadCount);
  const activeError = localError || chat.error;
  const canSend =
    chat.ready &&
    chat.pending === null &&
    cooldownSeconds === 0 &&
    trimmedCodepoints > 0 &&
    !overLimit;

  return (
    <div className="focus-chat" onKeyDown={handleContainerKeyDown}>
      <div className="focus-sr-only" aria-live="polite" aria-atomic="true">
        {chat.lastLiveMessage
          ? `${chat.lastLiveMessage.displayName}: ${chat.lastLiveMessage.content}`
          : ''}
      </div>

      <button
        ref={toggleRef}
        type="button"
        className="focus-tool focus-chat__toggle"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={
          !isOpen && chat.unreadCount > 0
            ? `Trò chuyện phòng (${chat.unreadCount} tin nhắn mới)`
            : 'Trò chuyện phòng'
        }
        title="Trò chuyện phòng"
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <ChatIcon />
        {!isOpen && chat.unreadCount > 0 && (
          <span className="focus-chat__badge" aria-hidden="true">
            {badgeLabel}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.section
            key="chat-panel"
            id={panelId}
            className="focus-chat__panel"
            aria-label="Trò chuyện trong phòng"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          >
            <header className="focus-chat__header">
              <div className="focus-chat__title-group">
                <h2 className="focus-chat__title">Trò chuyện</h2>
                {!(chat.ready && chat.historySynced) && (
                  <span className="focus-chat__status" data-ready={chat.ready}>
                    {chat.ready
                      ? 'Đang tải…'
                      : chat.historySynced
                        ? 'Tạm không khả dụng'
                        : 'Chờ kết nối'}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="focus-chat__close"
                aria-label="Đóng trò chuyện"
                onClick={closeDrawer}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </header>

            {activeError && (
              <p className="focus-chat__error" role="alert">
                {activeError}
              </p>
            )}

            <div className="focus-chat__body">
              {chat.messages.length === 0 ? (
                <p className="focus-chat__empty">
                  {chat.historySynced
                    ? chat.ready
                      ? 'Chưa có tin nhắn nào. Gửi lời chào đến mọi người nhé.'
                      : 'Trò chuyện tạm thời chưa sẵn sàng.'
                    : 'Đang tải tin nhắn…'}
                </p>
              ) : (
                <ul
                  ref={listRef}
                  className="focus-chat__list"
                  aria-label="Tin nhắn phòng"
                  onScroll={(event) => {
                    const near = isNearBottom(event.currentTarget);
                    nearBottomRef.current = near;
                    if (near) setHasNewBelow(false);
                  }}
                >
                  {chat.messages.map((msg) => {
                    const isSelf =
                      Boolean(selfUserId) &&
                      msg.senderId.toLowerCase() === selfUserId!.toLowerCase();
                    return (
                      <li key={msg.id} className="focus-chat__item" data-self={isSelf}>
                        <ProfileAvatar
                          className="focus-chat__avatar"
                          avatarKey={msg.avatarKey}
                          displayName={msg.displayName}
                        />
                        <div className="focus-chat__bubble">
                          <div className="focus-chat__meta">
                            <span className="focus-chat__author">
                              {isSelf ? 'Bạn' : msg.displayName}
                            </span>
                            <time className="focus-chat__time" dateTime={msg.sentAt}>
                              {formatSentTime(msg.sentAt)}
                            </time>
                          </div>
                          <p className="focus-chat__content">{msg.content}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {hasNewBelow && (
                <button type="button" className="focus-chat__jump" onClick={jumpToLatest}>
                  <ArrowDown size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Tin nhắn mới</span>
                </button>
              )}
            </div>

            <form
              className="focus-chat__composer"
              onSubmit={(event) => {
                event.preventDefault();
                handleSubmit();
              }}
            >
              <label htmlFor={inputId} className="focus-sr-only">
                Nội dung tin nhắn
              </label>
              <div className="focus-chat__input-row">
                <textarea
                  ref={inputRef}
                  id={inputId}
                  rows={1}
                  className="focus-chat__input"
                  placeholder={
                    chat.ready ? 'Nhắn với mọi người…' : 'Đang kết nối…'
                  }
                  value={draft}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={() => {
                    composingRef.current = false;
                  }}
                  onKeyDown={handleComposerKeyDown}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (localError) setLocalError('');
                    if (chat.error) clearError();
                  }}
                />
                <button
                  type="submit"
                  className="focus-chat__send"
                  disabled={!canSend}
                  aria-label="Gửi tin nhắn"
                >
                  {chat.pending ? (
                    '…'
                  ) : cooldownSeconds > 0 ? (
                    `${cooldownSeconds}s`
                  ) : (
                    <>
                      <Send size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Gửi</span>
                    </>
                  )}
                </button>
              </div>
              <div className="focus-chat__footer">
                <span className="focus-chat__hint">Shift+Enter xuống dòng</span>
                {trimmedCodepoints > 0 && (
                  <span className="focus-chat__counter" data-over={overLimit}>
                    {trimmedCodepoints}/{MAX_CHAT_CODEPOINTS}
                  </span>
                )}
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

export function RoomChat() {
  return (
    <ChatErrorBoundary>
      <RoomChatInner />
    </ChatErrorBoundary>
  );
}
