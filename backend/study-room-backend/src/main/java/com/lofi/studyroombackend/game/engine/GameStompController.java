package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.JsonNode;
import com.lofi.studyroombackend.game.engine.dto.GameErrorEvent;
import org.springframework.messaging.Message;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.UUID;
import java.util.regex.Pattern;

@Controller
public class GameStompController {
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final GameSessionService sessionService;

    public GameStompController(GameSessionService sessionService) {
        this.sessionService = sessionService;
    }

    public record JoinPayload(String inviteCode) {}
    public record SeatPayload(String seat) {}
    public record ReadyPayload(boolean ready) {}
    public record ActionPayload(String actionType, JsonNode payload, String clientActionId) {}
    public record BotAddPayload(String slot, String difficulty) {}
    public record BotRemovePayload(String slot) {}
    public record EmotePayload(String emoteCode) {}

    @MessageMapping("/games/{roomId}/join")
    public void join(@DestinationVariable String roomId,
                     @Payload(required = false) JoinPayload payload,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.join(sessionId, userId, parsedRoomId, payload == null ? null : payload.inviteCode());
    }

    @MessageMapping("/games/{roomId}/leave")
    public void leave(@DestinationVariable String roomId,
                      Principal principal,
                      SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.leave(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/{roomId}/seat")
    public void seat(@DestinationVariable String roomId,
                     @Payload(required = false) SeatPayload payload,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.changeSeat(sessionId, userId, parsedRoomId, payload == null ? null : payload.seat());
    }

    @MessageMapping("/games/{roomId}/ready")
    public void ready(@DestinationVariable String roomId,
                      @Payload(required = false) ReadyPayload payload,
                      Principal principal,
                      SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.setReady(sessionId, userId, parsedRoomId, payload != null && payload.ready());
    }

    @MessageMapping("/games/{roomId}/action")
    public void action(@DestinationVariable String roomId,
                       @Payload(required = false) ActionPayload payload,
                       Principal principal,
                       SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        if (payload == null) {
            sessionService.emitControllerError(userId, sessionId, parsedRoomId, "INVALID_PAYLOAD", "Thiếu thông tin thao tác.");
            return;
        }
        UUID actionId = parseUuid(payload.clientActionId());
        sessionService.applyAction(sessionId, userId, parsedRoomId, payload.actionType(), payload.payload(), actionId);
    }

    @MessageMapping("/games/{roomId}/resign")
    public void resign(@DestinationVariable String roomId,
                       Principal principal,
                       SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.resign(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/{roomId}/rematch")
    public void rematch(@DestinationVariable String roomId,
                        Principal principal,
                        SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.requestRematch(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/{roomId}/bot/add")
    public void addBot(@DestinationVariable String roomId,
                       @Payload(required = false) BotAddPayload payload,
                       Principal principal,
                       SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.addBot(sessionId, userId, parsedRoomId,
                payload == null ? null : payload.slot(),
                payload == null ? null : payload.difficulty());
    }

    @MessageMapping("/games/{roomId}/bot/remove")
    public void removeBot(@DestinationVariable String roomId,
                          @Payload(required = false) BotRemovePayload payload,
                          Principal principal,
                          SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.removeBot(sessionId, userId, parsedRoomId, payload == null ? null : payload.slot());
    }

    @MessageMapping("/games/{roomId}/chat")
    public void chat(@DestinationVariable String roomId,
                     Message<byte[]> message,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        byte[] payload = message == null ? null : message.getPayload();
        sessionService.sendChat(sessionId, userId, parsedRoomId, payload);
    }

    @MessageMapping("/games/{roomId}/emote")
    public void emote(@DestinationVariable String roomId,
                      @Payload(required = false) EmotePayload payload,
                      Principal principal,
                      SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        sessionService.sendEmote(sessionId, userId, parsedRoomId, payload == null ? null : payload.emoteCode());
    }

    @MessageExceptionHandler(Exception.class)
    @SendToUser(destinations = "/queue/game", broadcast = false)
    public GameErrorEvent onError(Exception ignored) {
        return GameErrorEvent.of(null, null, "INVALID_PAYLOAD", "Dữ liệu gửi lên không hợp lệ.");
    }

    private static String session(SimpMessageHeaderAccessor headers) {
        return headers == null ? null : headers.getSessionId();
    }

    private static UUID user(Principal principal) {
        return principal == null ? null : parseUuid(principal.getName());
    }

    private static UUID parseUuid(String value) {
        if (value == null || !UUID_PATTERN.matcher(value).matches()) {
            return null;
        }
        return UUID.fromString(value);
    }
}
