package com.lofi.studyroombackend.realtime;

import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.security.UserAccessGuard;
import io.jsonwebtoken.Claims;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class StompSecurityInterceptor implements ChannelInterceptor {
    private static final Pattern ROOM_DESTINATION = Pattern.compile(
            "^/app/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/(join|leave|status|reaction)$");
    private static final Pattern CHAT_DESTINATION = Pattern.compile(
            "^/app/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/chat/(send|history)$");
    private static final Pattern PRESENCE_TOPIC = Pattern.compile(
            "^/topic/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/presence$");
    private static final Pattern CHAT_TOPIC = Pattern.compile(
            "^/topic/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/chat$");
    private static final Pattern GAME_JOIN_DESTINATION = Pattern.compile(
            "^/app/games/(?:caro/)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/join$");
    private static final Pattern GAME_ACTION_DESTINATION = Pattern.compile(
            "^/app/games/(?:caro/)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/(leave|seat|ready|move|action|resign|rematch|chat|emote|bot/add|bot/remove)$");
    private static final Pattern GAME_TOPIC = Pattern.compile(
            "^/topic/games/(?:caro/)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/(state|chat)$");

    private final JwtTokenProvider jwtTokenProvider;
    private final PresenceRegistry presenceRegistry;
    private final ObjectProvider<GameSessionMembership> gameMembershipProvider;
    private final UserAccessGuard userAccessGuard;
    private final ConcurrentMap<String, Instant> sessionExpirations = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, UUID> sessionUsers = new ConcurrentHashMap<>();

    ConcurrentMap<String, Instant> sessionExpirations() {
        return sessionExpirations;
    }

    public StompSecurityInterceptor(JwtTokenProvider jwtTokenProvider, PresenceRegistry presenceRegistry) {
        this(jwtTokenProvider, presenceRegistry, null, null);
    }

    public StompSecurityInterceptor(JwtTokenProvider jwtTokenProvider,
                                    PresenceRegistry presenceRegistry,
                                    ObjectProvider<GameSessionMembership> gameMembershipProvider) {
        this(jwtTokenProvider, presenceRegistry, gameMembershipProvider, null);
    }

    @Autowired
    public StompSecurityInterceptor(JwtTokenProvider jwtTokenProvider,
                                    PresenceRegistry presenceRegistry,
                                    ObjectProvider<GameSessionMembership> gameMembershipProvider,
                                    ObjectProvider<UserAccessGuard> userAccessGuardProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.presenceRegistry = presenceRegistry;
        this.gameMembershipProvider = gameMembershipProvider;
        this.userAccessGuard = userAccessGuardProvider == null ? null : userAccessGuardProvider.getIfAvailable();
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;

        StompCommand command = accessor.getCommand();
        if (command == StompCommand.CONNECT || command == StompCommand.STOMP) {
            authenticate(accessor);
            return message;
        }
        if (command == StompCommand.DISCONNECT) return message;
        if (command == null && accessor.getMessageType() == SimpMessageType.HEARTBEAT) {
            if (!isUnexpired(accessor.getSessionId())) throw unauthorized();
            return message;
        }
        if (command != StompCommand.SEND && command != StompCommand.SUBSCRIBE
                && command != StompCommand.UNSUBSCRIBE) throw forbidden();

        String sessionId = accessor.getSessionId();
        if (!isUnexpired(sessionId)) throw unauthorized();
        String destination = accessor.getDestination();

        if (command == StompCommand.SEND) {
            if (destination == null) throw forbidden();
            if (ROOM_DESTINATION.matcher(destination).matches()) return message;
            if (GAME_JOIN_DESTINATION.matcher(destination).matches()) return message;
            Matcher gameAction = GAME_ACTION_DESTINATION.matcher(destination);
            if (gameAction.matches()) {
                if (!isInGameRoom(sessionId, UUID.fromString(gameAction.group(1)))) throw forbidden();
                return message;
            }
            Matcher chat = CHAT_DESTINATION.matcher(destination);
            if (!chat.matches() || !presenceRegistry.contains(sessionId, UUID.fromString(chat.group(1)))) {
                throw forbidden();
            }
        } else if (command == StompCommand.SUBSCRIBE) {
            if ("/user/queue/presence".equals(destination)
                    || "/user/queue/errors".equals(destination)
                    || "/user/queue/chat".equals(destination)
                    || "/user/queue/game".equals(destination)) return message;
            if (destination == null) throw forbidden();
            Matcher presenceTopic = PRESENCE_TOPIC.matcher(destination);
            if (presenceTopic.matches()) {
                if (!presenceRegistry.contains(sessionId, UUID.fromString(presenceTopic.group(1)))) throw forbidden();
                return message;
            }
            Matcher gameTopic = GAME_TOPIC.matcher(destination);
            if (gameTopic.matches()) {
                if (!isInGameRoom(sessionId, UUID.fromString(gameTopic.group(1)))) throw forbidden();
                return message;
            }
            Matcher chatTopic = CHAT_TOPIC.matcher(destination);
            if (!chatTopic.matches() || !presenceRegistry.contains(sessionId, UUID.fromString(chatTopic.group(1)))) {
                throw forbidden();
            }
        }
        return message;
    }

    private boolean isInGameRoom(String sessionId, UUID roomId) {
        return gameMembershipProvider != null
                && gameMembershipProvider.stream().anyMatch(m -> m.containsSession(sessionId, roomId));
    }

    private void authenticate(StompHeaderAccessor accessor) {
        String sessionId = accessor.getSessionId();
        List<String> values = accessor.getNativeHeader("Authorization");
        String authorization = values == null || values.size() != 1 ? null : values.getFirst();
        accessor.removeNativeHeader("Authorization");
        if (sessionId == null || authorization == null
                || !authorization.startsWith("Bearer ") || authorization.length() <= 7
                || authorization.substring(7).isBlank()
                || authorization.substring(7).chars().anyMatch(Character::isWhitespace)) throw unauthorized();

        Claims claims;
        try {
            claims = jwtTokenProvider.parseToken(authorization.substring(7));
        } catch (RuntimeException ignored) {
            throw unauthorized();
        }

        Date expiration = claims.getExpiration();
        UUID userId;
        try {
            if (!"access".equals(claims.get("type", String.class)) || expiration == null) throw unauthorized();
            userId = UUID.fromString(claims.getSubject());
        } catch (RuntimeException ignored) {
            throw unauthorized();
        }
        Instant expiresAt = expiration.toInstant();
        if (!expiresAt.isAfter(Instant.now()) || accessor.getSessionAttributes() == null) throw unauthorized();

        if (userAccessGuard != null) {
            Integer verClaim = claims.get("ver", Integer.class);
            if (!userAccessGuard.validate(userId, verClaim).allowed()) {
                throw unauthorized();
            }
        }

        if (sessionExpirations.putIfAbsent(sessionId, expiresAt) != null) throw unauthorized();
        sessionUsers.put(sessionId, userId);
        accessor.setUser(new UsernamePasswordAuthenticationToken(userId, null, List.of()));
    }

    private boolean isUnexpired(String sessionId) {
        Instant expiration = sessionId == null ? null : sessionExpirations.get(sessionId);
        return expiration != null && expiration.isAfter(Instant.now());
    }

    public synchronized boolean isActive(String sessionId) {
        return isUnexpired(sessionId);
    }

    public synchronized void expireSession(String sessionId) {
        if (sessionId != null) {
            sessionExpirations.remove(sessionId);
            sessionUsers.remove(sessionId);
        }
    }

    public synchronized java.util.Set<String> expireSessionsForUser(UUID userId) {
        java.util.Set<String> expired = new java.util.HashSet<>();
        if (userId == null) {
            return expired;
        }
        sessionUsers.entrySet().removeIf(entry -> {
            if (userId.equals(entry.getValue())) {
                sessionExpirations.remove(entry.getKey());
                expired.add(entry.getKey());
                return true;
            }
            return false;
        });
        return expired;
    }

    @EventListener
    public synchronized void onDisconnect(SessionDisconnectEvent event) {
        expireSession(event.getSessionId());
    }

    private static MessageDeliveryException unauthorized() {
        return new MessageDeliveryException("Authentication failed");
    }

    private static MessageDeliveryException forbidden() {
        return new MessageDeliveryException("Forbidden");
    }
}
