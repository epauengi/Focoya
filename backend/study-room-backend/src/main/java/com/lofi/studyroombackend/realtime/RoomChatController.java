package com.lofi.studyroombackend.realtime;

import org.springframework.messaging.Message;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.UUID;
import java.util.regex.Pattern;

@Controller
public class RoomChatController {
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final RoomChatService chatService;

    public RoomChatController(RoomChatService chatService) {
        this.chatService = chatService;
    }

    @MessageMapping("/rooms/{roomId}/chat/send")
    public void send(@DestinationVariable String roomId,
                     Message<byte[]> message,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = headers == null ? null : headers.getSessionId();
        UUID userId = parseUuid(principal == null ? null : principal.getName());
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null) {
            return;
        }
        try {
            byte[] payload = message == null ? null : message.getPayload();
            chatService.sendMessage(sessionId, userId, parsedRoomId, payload);
        } catch (RuntimeException ignored) {
            chatService.emitControllerError(userId, sessionId, parsedRoomId, ChatEvent.ErrorCode.CHAT_UNAVAILABLE);
        }
    }

    @MessageMapping("/rooms/{roomId}/chat/history")
    public void history(@DestinationVariable String roomId,
                        Message<byte[]> message,
                        Principal principal,
                        SimpMessageHeaderAccessor headers) {
        String sessionId = headers == null ? null : headers.getSessionId();
        UUID userId = parseUuid(principal == null ? null : principal.getName());
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null) {
            return;
        }
        try {
            byte[] payload = message == null ? null : message.getPayload();
            chatService.fetchHistory(sessionId, userId, parsedRoomId, payload);
        } catch (RuntimeException ignored) {
            chatService.emitControllerError(userId, sessionId, parsedRoomId, ChatEvent.ErrorCode.CHAT_UNAVAILABLE);
        }
    }

    @MessageExceptionHandler(Exception.class)
    @SendToUser(destinations = "/queue/chat", broadcast = false)
    public ChatEvent.ChatErrorEvent onChatError(Exception ignored) {
        return ChatEvent.ChatErrorEvent.of(null, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
    }

    private static UUID parseUuid(String value) {
        if (value == null || !UUID_PATTERN.matcher(value).matches()) {
            return null;
        }
        return UUID.fromString(value);
    }
}
