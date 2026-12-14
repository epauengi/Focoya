package com.lofi.studyroombackend.game.dto;

import java.util.List;
import java.util.UUID;

public sealed interface CaroChatEvent permits CaroChatEvent.ChatMessageEvent, CaroChatEvent.ChatHistoryEvent {
    String TYPE_MESSAGE = "CARO_CHAT_MESSAGE";
    String TYPE_HISTORY = "CARO_CHAT_HISTORY";

    String type();
    UUID roomId();

    record ChatMessageEvent(String type, UUID roomId, CaroChatMessage message) implements CaroChatEvent {
        public static ChatMessageEvent of(CaroChatMessage message) {
            return new ChatMessageEvent(TYPE_MESSAGE, message.roomId(), message);
        }
    }

    record ChatHistoryEvent(String type, UUID roomId, List<CaroChatMessage> messages) implements CaroChatEvent {
        public ChatHistoryEvent {
            messages = messages == null ? List.of() : List.copyOf(messages);
        }

        public static ChatHistoryEvent of(UUID roomId, List<CaroChatMessage> messages) {
            return new ChatHistoryEvent(TYPE_HISTORY, roomId, messages);
        }
    }
}
