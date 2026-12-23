package com.lofi.studyroombackend.realtime;

import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.time.Instant;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class RoomPresenceService {
    private static final Pattern INVITE_CODE = Pattern.compile("^[A-Za-z0-9]{6}$");
    private static final Set<String> ALLOWED_STICKERS = Set.of(
            "bread-smart", "zen-monk", "pass-charm", "lucky-clover", "study-for-me",
            "a-plus", "loopy-stress", "angry-study");
    private static final long REACTION_COOLDOWN_MS = 1_000L;
    private final RoomRepository roomRepository;
    private final UserRepository userRepository;
    private final PresenceRegistry presenceRegistry;
    private final StompSecurityInterceptor security;
    private final SimpMessagingTemplate messaging;
    private final Map<String, Long> lastReactionBySession = new HashMap<>();

    public RoomPresenceService(RoomRepository roomRepository, UserRepository userRepository,
                               PresenceRegistry presenceRegistry, StompSecurityInterceptor security,
                               SimpMessagingTemplate messaging) {
        this.roomRepository = roomRepository;
        this.userRepository = userRepository;
        this.presenceRegistry = presenceRegistry;
        this.security = security;
        this.messaging = messaging;
    }

    @Transactional(readOnly = true)
    public synchronized PresenceEvent join(String sessionId, UUID userId, UUID roomId, JoinPayload payload) {
        RoomEntity room = findActiveRoom(roomId);
        validateInvite(payload);
        boolean owner = room.getOwner() != null && userId.equals(room.getOwner().getId());
        String inviteCode = payload == null || payload.inviteCode() == null
                ? null : payload.inviteCode().trim().toUpperCase(Locale.ROOT);
        if (room.getVisibility() == RoomVisibility.PRIVATE && !owner
                && !room.getInviteCode().equals(inviteCode)) throw failure(HttpStatus.FORBIDDEN, "FORBIDDEN");

        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> failure(HttpStatus.UNAUTHORIZED, "USER_NOT_FOUND"));
        requireActive(sessionId);
        PresenceRegistry.Snapshot snapshot = presenceRegistry.join(sessionId, roomId, userId,
                user.getDisplayName(), user.getAvatarKey(), room.getMaxSlots());
        PresenceEvent event = PresenceEvent.from(snapshot);
        publish(event, sessionId, userId);
        return event;
    }

    public synchronized PresenceEvent leave(String sessionId, UUID userId, UUID roomId) {
        requireActive(sessionId);
        PresenceRegistry.Snapshot snapshot = presenceRegistry.leave(sessionId, roomId);
        if (snapshot == null) throw failure(HttpStatus.FORBIDDEN, "NOT_JOINED");
        PresenceEvent event = PresenceEvent.from(snapshot);
        publish(event, sessionId, userId);
        return event;
    }

    public synchronized PresenceEvent updateStatus(String sessionId, UUID userId, UUID roomId, StatusPayload payload) {
        if (payload == null || payload.status() == null) throw failure(HttpStatus.BAD_REQUEST, "INVALID_STATUS");
        requireActive(sessionId);
        PresenceRegistry.Snapshot snapshot = presenceRegistry.updateStatus(sessionId, roomId, payload.status());
        PresenceEvent event = PresenceEvent.from(snapshot);
        publish(event, sessionId, userId);
        return event;
    }

    public synchronized RoomReactionEvent sendReaction(String sessionId, UUID userId, UUID roomId, ReactionPayload payload) {
        requireActive(sessionId);
        if (!presenceRegistry.contains(sessionId, roomId)) {
            throw failure(HttpStatus.FORBIDDEN, "NOT_JOINED");
        }
        String stickerId = payload == null || payload.stickerId() == null ? "" : payload.stickerId().trim();
        if (!ALLOWED_STICKERS.contains(stickerId)) {
            throw failure(HttpStatus.BAD_REQUEST, "INVALID_STICKER");
        }
        long nowMs = System.currentTimeMillis();
        Long lastMs = lastReactionBySession.get(sessionId);
        if (lastMs != null && nowMs - lastMs < REACTION_COOLDOWN_MS) {
            throw failure(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED");
        }
        lastReactionBySession.put(sessionId, nowMs);

        String displayName = userRepository.findById(userId)
                .map(UserEntity::getDisplayName)
                .orElse("Thành viên");
        String clientId = payload.clientReactionId() == null ? "" : payload.clientReactionId().trim();
        String reactionId = (!clientId.isEmpty() && clientId.length() <= 64)
                ? clientId
                : UUID.randomUUID().toString();
        RoomReactionEvent event = new RoomReactionEvent(
                "STICKER_REACTION",
                roomId,
                reactionId,
                userId,
                displayName,
                stickerId,
                Instant.now()
        );
        messaging.convertAndSend(topic(roomId), event);
        return event;
    }

    public synchronized void refreshUserAvatar(UUID userId, String avatarKey) {
        for (PresenceRegistry.Snapshot snapshot : presenceRegistry.updateAvatarKey(userId, avatarKey)) {
            messaging.convertAndSend(topic(snapshot.roomId()), PresenceEvent.from(snapshot));
        }
    }

    public synchronized boolean kickUserFromRoom(UUID roomId, UUID targetUserId, String reason) {
        String safeReason = (reason == null || reason.isBlank())
                ? "Bạn đã được quản trị viên đưa ra khỏi phòng."
                : reason.trim();
        PresenceRegistry.RemovalResult result = presenceRegistry.removeUserFromRoom(roomId, targetUserId);
        if (result.snapshots().isEmpty()) {
            return false;
        }
        sendKickedNotice(targetUserId, result.sessionIds(), "KICKED_BY_ADMIN", safeReason);
        for (String sid : result.sessionIds()) {
            lastReactionBySession.remove(sid);
            security.expireSession(sid);
        }
        for (PresenceRegistry.Snapshot snapshot : result.snapshots()) {
            messaging.convertAndSend(topic(snapshot.roomId()), PresenceEvent.from(snapshot));
        }
        return true;
    }

    public synchronized int kickUserEverywhere(UUID targetUserId, String reason) {
        String safeReason = (reason == null || reason.isBlank())
                ? "Tài khoản đã bị tạm khóa bởi quản trị viên."
                : reason.trim();
        PresenceRegistry.RemovalResult result = presenceRegistry.removeUserFromAllRooms(targetUserId);
        if (!result.sessionIds().isEmpty()) {
            sendKickedNotice(targetUserId, result.sessionIds(), "ACCOUNT_SUSPENDED", safeReason);
            for (String sid : result.sessionIds()) {
                lastReactionBySession.remove(sid);
                security.expireSession(sid);
            }
        }
        for (String sid : security.expireSessionsForUser(targetUserId)) {
            lastReactionBySession.remove(sid);
        }
        for (PresenceRegistry.Snapshot snapshot : result.snapshots()) {
            messaging.convertAndSend(topic(snapshot.roomId()), PresenceEvent.from(snapshot));
        }
        return result.snapshots().size();
    }

    public synchronized int closeRoomLive(UUID roomId, String reason) {
        String safeReason = (reason == null || reason.isBlank())
                ? "Phòng học đã được quản trị viên đóng."
                : reason.trim();
        PresenceRegistry.Snapshot before = presenceRegistry.snapshot(roomId);
        PresenceRegistry.RemovalResult result = presenceRegistry.clearRoom(roomId);
        if (!result.sessionIds().isEmpty()) {
            for (PresenceRegistry.Member member : before.users()) {
                PresenceError err = new PresenceError("ROOM_CLOSED_BY_ADMIN", safeReason);
                messaging.convertAndSendToUser(member.userId().toString(), "/queue/errors", err);
            }
            for (String sid : result.sessionIds()) {
                lastReactionBySession.remove(sid);
                security.expireSession(sid);
            }
        }
        for (PresenceRegistry.Snapshot snapshot : result.snapshots()) {
            messaging.convertAndSend(topic(snapshot.roomId()), PresenceEvent.from(snapshot));
        }
        return before.users().size();
    }

    private void sendKickedNotice(UUID targetUserId, java.util.Set<String> sessionIds, String code, String message) {
        PresenceError error = new PresenceError(code, message);
        for (String sid : sessionIds) {
            SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
            headers.setSessionId(sid);
            headers.setLeaveMutable(true);
            messaging.convertAndSendToUser(targetUserId.toString(), "/queue/errors", error, headers.getMessageHeaders());
        }
    }

    @EventListener
    public synchronized void onDisconnect(SessionDisconnectEvent event) {
        lastReactionBySession.remove(event.getSessionId());
        security.expireSession(event.getSessionId());
        PresenceRegistry.Snapshot snapshot = presenceRegistry.disconnect(event.getSessionId());
        if (snapshot != null) messaging.convertAndSend(topic(snapshot.roomId()), PresenceEvent.from(snapshot));
    }

    private void requireActive(String sessionId) {
        if (!security.isActive(sessionId)) throw failure(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
    }

    private RoomEntity findActiveRoom(UUID roomId) {
        RoomEntity room = roomRepository.findById(roomId)
                .orElseThrow(() -> failure(HttpStatus.NOT_FOUND, "ROOM_NOT_FOUND"));
        if (!room.isActive()) throw failure(HttpStatus.NOT_FOUND, "ROOM_NOT_FOUND");
        return room;
    }

    private void validateInvite(JoinPayload payload) {
        if (payload != null && payload.inviteCode() != null) {
            String trimmed = payload.inviteCode().trim();
            if (!INVITE_CODE.matcher(trimmed).matches()) throw failure(HttpStatus.BAD_REQUEST, "INVALID_INVITE_CODE");
        }
    }

    private void publish(PresenceEvent event, String sessionId, UUID userId) {
        messaging.convertAndSend(topic(event.roomId()), event);
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(sessionId);
        headers.setLeaveMutable(true);
        messaging.convertAndSendToUser(userId.toString(), "/queue/presence", event, headers.getMessageHeaders());
    }

    private static String topic(UUID roomId) {
        return "/topic/rooms/" + roomId + "/presence";
    }

    private static ResponseStatusException failure(HttpStatus status, String code) {
        return new ResponseStatusException(status, code);
    }

    public record JoinPayload(String inviteCode) {}
    public record StatusPayload(PresenceRegistry.Status status) {}
    public record ReactionPayload(String stickerId, String clientReactionId) {}
}
