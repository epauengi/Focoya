package com.lofi.studyroombackend.game;

import com.lofi.studyroombackend.game.dto.CaroErrorEvent;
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
public class CaroStompController {
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final CaroGameService gameService;

    public CaroStompController(CaroGameService gameService) {
        this.gameService = gameService;
    }

    public record JoinPayload(String inviteCode) {}
    public record SeatPayload(String seat) {}
    public record ReadyPayload(boolean ready) {}
    public record MovePayload(int row, int col, String clientActionId) {}

    @MessageMapping("/games/caro/{roomId}/join")
    public void join(@DestinationVariable String roomId,
                     @Payload(required = false) JoinPayload payload,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.join(sessionId, userId, parsedRoomId, payload == null ? null : payload.inviteCode());
    }

    @MessageMapping("/games/caro/{roomId}/leave")
    public void leave(@DestinationVariable String roomId,
                      Principal principal,
                      SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.leave(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/caro/{roomId}/seat")
    public void seat(@DestinationVariable String roomId,
                     @Payload(required = false) SeatPayload payload,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.changeSeat(sessionId, userId, parsedRoomId, payload == null ? null : payload.seat());
    }

    @MessageMapping("/games/caro/{roomId}/ready")
    public void ready(@DestinationVariable String roomId,
                      @Payload(required = false) ReadyPayload payload,
                      Principal principal,
                      SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.setReady(sessionId, userId, parsedRoomId, payload != null && payload.ready());
    }

    @MessageMapping("/games/caro/{roomId}/move")
    public void move(@DestinationVariable String roomId,
                     @Payload(required = false) MovePayload payload,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        if (payload == null) {
            gameService.emitControllerError(userId, sessionId, parsedRoomId, "INVALID_PAYLOAD", "Thiếu thông tin nước đi.");
            return;
        }
        UUID actionId = parseUuid(payload.clientActionId());
        gameService.makeMove(sessionId, userId, parsedRoomId, payload.row(), payload.col(), actionId);
    }

    @MessageMapping("/games/caro/{roomId}/resign")
    public void resign(@DestinationVariable String roomId,
                       Principal principal,
                       SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.resign(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/caro/{roomId}/rematch")
    public void rematch(@DestinationVariable String roomId,
                        Principal principal,
                        SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        gameService.requestRematch(sessionId, userId, parsedRoomId);
    }

    @MessageMapping("/games/caro/{roomId}/chat")
    public void chat(@DestinationVariable String roomId,
                     Message<byte[]> message,
                     Principal principal,
                     SimpMessageHeaderAccessor headers) {
        String sessionId = session(headers);
        UUID userId = user(principal);
        UUID parsedRoomId = parseUuid(roomId);
        if (sessionId == null || userId == null || parsedRoomId == null) return;
        byte[] payload = message == null ? null : message.getPayload();
        gameService.sendChat(sessionId, userId, parsedRoomId, payload);
    }

    @MessageExceptionHandler(Exception.class)
    @SendToUser(destinations = "/queue/game", broadcast = false)
    public CaroErrorEvent onError(Exception ignored) {
        return CaroErrorEvent.of(null, null, "INVALID_PAYLOAD", "Dữ liệu gửi lên không hợp lệ.");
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
