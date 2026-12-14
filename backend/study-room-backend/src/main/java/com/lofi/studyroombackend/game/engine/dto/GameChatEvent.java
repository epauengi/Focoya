package com.lofi.studyroombackend.game.engine.dto;

import java.util.List;
import java.util.UUID;

public sealed interface GameChatEvent permits GameChatEvent.ChatMessageEvent, GameChatEvent.ChatHistoryEvent {
    String TYPE_MESSAGE = "GAME_CHAT_MESSAGE";
    String TYPE_HISTORY = "GAME_CHAT_HISTORY";

    String type();
    UUID roomId();

    record ChatMessageEvent(String type, UUID roomId, GameChatMessage message) implements GameChatEvent {
        public static ChatMessageEvent of(GameChatMessage message) {
            return new ChatMessageEvent(TYPE_MESSAGE, message.roomId(), message);
        }
    }

    record ChatHistoryEvent(String type, UUID roomId, List<GameChatMessage> messages) implements GameChatEvent {
        public ChatHistoryEvent {
            messages = messages == null ? List.of() : List.copyOf(messages);
        }

        public static ChatHistoryEvent of(UUID roomId, List<GameChatMessage> messages) {
            return new ChatHistoryEvent(TYPE_HISTORY, roomId, messages);
        }
    }
}
