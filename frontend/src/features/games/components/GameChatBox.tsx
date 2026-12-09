import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { ProfileAvatar } from '../../profile/ProfileAvatar';
import type { GameChatMessage } from '../engine/gameTypes';

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatTime(sentAt: string): string {
  const ms = Date.parse(sentAt);
  if (!Number.isFinite(ms)) return '';
  try {
    return timeFormatter.format(ms);
  } catch {
    return '';
  }
}

export function GameChatBox({
  messages,
  selfUserId,
  disabled,
  onSend,
}: {
  messages: GameChatMessage[];
  selfUserId?: string;
  disabled: boolean;
  onSend: (content: string) => boolean;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const composingRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const inputId = useId();
  const selfLower = selfUserId?.toLowerCase();

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function submit() {
    if (disabled) return;
    const trimmed = draft.trim();
    if (!trimmed) {
      setError('Nhập nội dung để gửi.');
      return;
    }
    if ([...trimmed].length > 200) {
      setError('Tin nhắn tối đa 200 ký tự.');
      return;
    }
    if (onSend(trimmed)) {
      setDraft('');
      setError('');
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (composingRef.current || event.nativeEvent.isComposing) return;
      event.preventDefault();
      submit();
    }
  }

  return (
    <section className="caro-chat" aria-label="Trò chuyện trong bàn">
      <div className="caro-chat-header">
        <h2>
          <MessageSquare size={15} aria-hidden="true" />
          <span>Trò chuyện bàn</span>
        </h2>
        <span>{messages.length} tin</span>
      </div>

      <ul className="caro-chat-list" ref={listRef} aria-live="polite">
        {messages.length === 0 ? (
          <li className="caro-chat-empty">Chưa có tin nhắn nào. Gửi lời chào tới đối thủ!</li>
        ) : (
          messages.map((msg) => {
            const isSelf = Boolean(selfLower && msg.senderId.toLowerCase() === selfLower);
            return (
              <li key={msg.id} className={`caro-chat-item${isSelf ? ' caro-chat-item--self' : ''}`}>
                <ProfileAvatar
                  className="caro-chat-avatar"
                  avatarKey={msg.senderAvatarKey}
                  displayName={msg.senderDisplayName}
                />
                <div className="caro-chat-bubble">
                  <div className="caro-chat-meta">
                    <strong>{isSelf ? 'Bạn' : msg.senderDisplayName}</strong>
                    <time dateTime={msg.sentAt}>{formatTime(msg.sentAt)}</time>
                  </div>
                  <p>{msg.content}</p>
                </div>
              </li>
            );
          })
        )}
      </ul>

      {error && (
        <p className="caro-chat-error" role="alert">{error}</p>
      )}

      <form
        className="caro-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="rooms-sr-only" htmlFor={inputId}>
          Nhập tin nhắn bàn chơi
        </label>
        <textarea
          id={inputId}
          rows={1}
          value={draft}
          disabled={disabled}
          placeholder={disabled ? 'Đang kết nối...' : 'Nhắn tin (Enter để gửi)...'}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError('');
          }}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="submit"
          className="caro-chat-send"
          disabled={disabled || !draft.trim()}
          aria-label="Gửi tin nhắn"
        >
          <Send size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
