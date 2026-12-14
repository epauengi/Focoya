package com.lofi.studyroombackend.realtime;

import java.util.List;
import java.util.UUID;

public sealed interface ChatEvent permits ChatEvent.ChatMessageEvent, ChatEvent.ChatHistoryEvent, ChatEvent.ChatErrorEvent {
    String TYPE_MESSAGE = "CHAT_MESSAGE";
    String TYPE_HISTORY = "CHAT_HISTORY";
    String TYPE_ERROR = "CHAT_ERROR";

    enum ErrorCode {
        CHAT_EMPTY,
        CHAT_TOO_LONG,
        CHAT_INVALID_PAYLOAD,
        CHAT_RATE_LIMITED,
        CHAT_NOT_JOINED,
        CHAT_UNAVAILABLE
    }

    String type();
    UUID roomId();

    record ChatMessageEvent(String type, UUID roomId, RoomChatMessage message) implements ChatEvent {
        public static ChatMessageEvent of(RoomChatMessage message) {
            return new ChatMessageEvent(TYPE_MESSAGE, message.roomId(), message);
        }
    }

    record ChatHistoryEvent(String type, UUID roomId, List<RoomChatMessage> messages) implements ChatEvent {
        public ChatHistoryEvent {
            messages = List.copyOf(messages);
        }

        public static ChatHistoryEvent of(UUID roomId, List<RoomChatMessage> messages) {
            return new ChatHistoryEvent(TYPE_HISTORY, roomId, messages);
        }
    }

    record ChatErrorEvent(String type, UUID roomId, String clientMessageId, String code, int retryAfter) implements ChatEvent {
        public static ChatErrorEvent of(UUID roomId, String clientMessageId, ErrorCode code, int retryAfterSeconds) {
            int boundedRetry = Math.max(0, Math.min(10, retryAfterSeconds));
            return new ChatErrorEvent(TYPE_ERROR, roomId, clientMessageId, code.name(), boundedRetry);
        }
    }
}
