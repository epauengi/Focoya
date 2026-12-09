package com.lofi.studyroombackend.realtime;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.support.ExecutorChannelInterceptor;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ConcurrentMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class OutboundPresenceGuard implements ExecutorChannelInterceptor {
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final Pattern PRESENCE_TOPIC = Pattern.compile(
            "^/topic/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/presence$");
    private static final Pattern CHAT_TOPIC = Pattern.compile(
            "^/topic/rooms/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/chat$");
    private static final Pattern GAME_TOPIC = Pattern.compile(
            "^/topic/games/(?:caro/)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/(state|chat)$");
    private static final String USER_CHAT_QUEUE = "/user/queue/chat";
    private static final String RESOLVED_CHAT_QUEUE_PREFIX = "/queue/chat-user";
    private static final String USER_GAME_QUEUE = "/user/queue/game";
    private static final String RESOLVED_GAME_QUEUE_PREFIX = "/queue/game-user";
    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    private final PresenceRegistry presenceRegistry;
    private final ObjectProvider<GameSessionMembership> gameMembershipProvider;
    private final ConcurrentMap<String, Instant> sessionExpirations;

    public OutboundPresenceGuard(PresenceRegistry presenceRegistry, StompSecurityInterceptor security) {
        this(presenceRegistry, security, null);
    }

    @Autowired
    public OutboundPresenceGuard(PresenceRegistry presenceRegistry,
                                 StompSecurityInterceptor security,
                                 ObjectProvider<GameSessionMembership> gameMembershipProvider) {
        this.presenceRegistry = presenceRegistry;
        this.gameMembershipProvider = gameMembershipProvider;
        this.sessionExpirations = security.sessionExpirations();
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        return guard(message);
    }

    @Override
    public Message<?> beforeHandle(Message<?> message, MessageChannel channel, MessageHandler handler) {
        return guard(message);
    }

    private Message<?> guard(Message<?> message) {
        SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.wrap(message);
        String destination = accessor.getDestination();
        if (destination == null) {
            return message;
        }
        String sessionId = accessor.getSessionId();

        Matcher presenceTopic = PRESENCE_TOPIC.matcher(destination);
        if (presenceTopic.matches()) {
            return isUnexpired(sessionId)
                    && presenceRegistry.contains(sessionId, UUID.fromString(presenceTopic.group(1)))
                    ? message : null;
        }

        Matcher chatTopic = CHAT_TOPIC.matcher(destination);
        if (chatTopic.matches()) {
            UUID topicRoomId = UUID.fromString(chatTopic.group(1));
            if (!isUnexpired(sessionId) || !presenceRegistry.contains(sessionId, topicRoomId)) {
                return null;
            }
            JsonNode payload = parsePayload(message.getPayload());
            return isValidTopicChatMessage(payload, topicRoomId) ? message : null;
        }

        if (isUserChatQueue(destination, sessionId, accessor)) {
            if (destination.startsWith(RESOLVED_CHAT_QUEUE_PREFIX)
                    && (sessionId == null || !destination.equals(RESOLVED_CHAT_QUEUE_PREFIX + sessionId))) {
                return null;
            }
            if (!isUnexpired(sessionId)) {
                return null;
            }
            JsonNode payload = parsePayload(message.getPayload());
            return isAllowedUserChatPayload(payload, sessionId) ? message : null;
        }

        if ("/queue/chat".equals(destination)) {
            return null;
        }

        Matcher gameTopic = GAME_TOPIC.matcher(destination);
        if (gameTopic.matches()) {
            UUID topicRoomId = UUID.fromString(gameTopic.group(1));
            String channelType = gameTopic.group(2);
            if (!isUnexpired(sessionId) || !isInGameRoom(sessionId, topicRoomId)) {
                return null;
            }
            JsonNode payload = parsePayload(message.getPayload());
            return isValidGameTopicPayload(payload, topicRoomId, channelType) ? message : null;
        }

        if (isUserGameQueue(destination, accessor)) {
            if (destination.startsWith(RESOLVED_GAME_QUEUE_PREFIX)
                    && (sessionId == null || !destination.equals(RESOLVED_GAME_QUEUE_PREFIX + sessionId))) {
                return null;
            }
            if (!isUnexpired(sessionId)) {
                return null;
            }
            JsonNode payload = parsePayload(message.getPayload());
            return isAllowedUserGamePayload(payload, sessionId) ? message : null;
        }

        if ("/queue/game".equals(destination)) {
            return null;
        }

        return message;
    }

    private boolean isInGameRoom(String sessionId, UUID roomId) {
        return gameMembershipProvider != null
                && gameMembershipProvider.stream().anyMatch(m -> m.containsSession(sessionId, roomId));
    }

    private boolean isUserGameQueue(String destination, SimpMessageHeaderAccessor accessor) {
        if (destination.startsWith(RESOLVED_GAME_QUEUE_PREFIX) || USER_GAME_QUEUE.equals(destination)) {
            return true;
        }
        Object original = accessor.getHeader(SimpMessageHeaderAccessor.ORIGINAL_DESTINATION);
        return original instanceof String orig && USER_GAME_QUEUE.equals(orig);
    }

    private boolean isValidGameTopicPayload(JsonNode payload, UUID topicRoomId, String channelType) {
        if (payload == null || !payload.isObject()) {
            return false;
        }
        UUID eventRoomId = uuidOrNull(payload.get("roomId"));
        if (!topicRoomId.equals(eventRoomId)) {
            return false;
        }
        String type = textOrNull(payload.get("type"));
        if ("state".equals(channelType)) {
            if (!"CARO_STATE".equals(type) && !"GAME_STATE".equals(type)) {
                return false;
            }
            if ("GAME_STATE".equals(type) && payload.path("hiddenState").asBoolean(false)) {
                return false;
            }
            JsonNode inviteNode = payload.get("inviteCode");
            return inviteNode == null || inviteNode.isNull();
        }
        if ("chat".equals(channelType)) {
            if (!"CARO_CHAT_MESSAGE".equals(type) && !"GAME_CHAT_MESSAGE".equals(type)) {
                return false;
            }
            JsonNode msgNode = payload.get("message");
            if (msgNode == null || !msgNode.isObject()) {
                return false;
            }
            UUID nestedRoomId = uuidOrNull(msgNode.get("roomId"));
            return nestedRoomId == null || topicRoomId.equals(nestedRoomId);
        }
        return false;
    }

    private boolean isAllowedUserGamePayload(JsonNode payload, String sessionId) {
        if (payload == null || !payload.isObject()) {
            return false;
        }
        String type = textOrNull(payload.get("type"));
        if ("CARO_ERROR".equals(type) || "GAME_ERROR".equals(type)) {
            if (textOrNull(payload.get("code")) == null) {
                return false;
            }
            JsonNode roomNode = payload.get("roomId");
            return roomNode == null || roomNode.isNull() || uuidOrNull(roomNode) != null;
        }
        if ("CARO_STATE".equals(type) || "GAME_STATE".equals(type)) {
            UUID eventRoomId = uuidOrNull(payload.get("roomId"));
            return eventRoomId != null && isInGameRoom(sessionId, eventRoomId);
        }
        if ("CARO_CHAT_HISTORY".equals(type) || "GAME_CHAT_HISTORY".equals(type)) {
            UUID eventRoomId = uuidOrNull(payload.get("roomId"));
            if (eventRoomId == null || !isInGameRoom(sessionId, eventRoomId)) {
                return false;
            }
            JsonNode messagesNode = payload.get("messages");
            if (messagesNode == null || !messagesNode.isArray()) {
                return false;
            }
            for (JsonNode item : messagesNode) {
                if (!item.isObject()) {
                    return false;
                }
                UUID itemRoomId = uuidOrNull(item.get("roomId"));
                if (itemRoomId != null && !eventRoomId.equals(itemRoomId)) {
                    return false;
                }
            }
            return true;
        }
        if ("CARO_CHAT_MESSAGE".equals(type) || "GAME_CHAT_MESSAGE".equals(type)) {
            UUID eventRoomId = uuidOrNull(payload.get("roomId"));
            if (eventRoomId == null || !isInGameRoom(sessionId, eventRoomId)) {
                return false;
            }
            JsonNode msgNode = payload.get("message");
            if (msgNode == null || !msgNode.isObject()) {
                return false;
            }
            UUID nestedRoomId = uuidOrNull(msgNode.get("roomId"));
            return nestedRoomId == null || eventRoomId.equals(nestedRoomId);
        }
        return false;
    }

    private boolean isUserChatQueue(String destination, String sessionId, SimpMessageHeaderAccessor accessor) {
        if (destination.startsWith(RESOLVED_CHAT_QUEUE_PREFIX) || USER_CHAT_QUEUE.equals(destination)) {
            return true;
        }
        Object original = accessor.getHeader(SimpMessageHeaderAccessor.ORIGINAL_DESTINATION);
        return original instanceof String orig && USER_CHAT_QUEUE.equals(orig);
    }

    private boolean isUnexpired(String sessionId) {
        Instant expiresAt = sessionId == null ? null : sessionExpirations.get(sessionId);
        return expiresAt != null && expiresAt.isAfter(Instant.now());
    }

    private boolean isValidTopicChatMessage(JsonNode payload, UUID topicRoomId) {
        if (payload == null || !payload.isObject()) {
            return false;
        }
        if (!"CHAT_MESSAGE".equals(textOrNull(payload.get("type")))) {
            return false;
        }
        UUID eventRoomId = uuidOrNull(payload.get("roomId"));
        if (!topicRoomId.equals(eventRoomId)) {
            return false;
        }
        JsonNode msgNode = payload.get("message");
        if (msgNode == null || !msgNode.isObject()) {
            return false;
        }
        UUID nestedRoomId = uuidOrNull(msgNode.get("roomId"));
        return nestedRoomId == null || topicRoomId.equals(nestedRoomId);
    }

    private boolean isAllowedUserChatPayload(JsonNode payload, String sessionId) {
        if (payload == null || !payload.isObject()) {
            return false;
        }
        String type = textOrNull(payload.get("type"));
        if ("CHAT_ERROR".equals(type)) {
            if (payload.has("message") || payload.has("messages")) {
                return false;
            }
            if (textOrNull(payload.get("code")) == null) {
                return false;
            }
            JsonNode roomNode = payload.get("roomId");
            return roomNode == null || roomNode.isNull() || uuidOrNull(roomNode) != null;
        }
        if ("CHAT_MESSAGE".equals(type)) {
            UUID eventRoomId = uuidOrNull(payload.get("roomId"));
            if (eventRoomId == null || !presenceRegistry.contains(sessionId, eventRoomId)) {
                return false;
            }
            JsonNode msgNode = payload.get("message");
            if (msgNode == null || !msgNode.isObject()) {
                return false;
            }
            UUID nestedRoomId = uuidOrNull(msgNode.get("roomId"));
            return nestedRoomId == null || eventRoomId.equals(nestedRoomId);
        }
        if ("CHAT_HISTORY".equals(type)) {
            UUID eventRoomId = uuidOrNull(payload.get("roomId"));
            if (eventRoomId == null || !presenceRegistry.contains(sessionId, eventRoomId)) {
                return false;
            }
            JsonNode messagesNode = payload.get("messages");
            if (messagesNode == null || !messagesNode.isArray()) {
                return false;
            }
            for (JsonNode item : messagesNode) {
                if (!item.isObject()) {
                    return false;
                }
                UUID itemRoomId = uuidOrNull(item.get("roomId"));
                if (itemRoomId != null && !eventRoomId.equals(itemRoomId)) {
                    return false;
                }
            }
            return true;
        }
        return false;
    }

    private static JsonNode parsePayload(Object payload) {
        try {
            if (payload instanceof byte[] bytes) {
                return MAPPER.readTree(bytes);
            }
            if (payload instanceof String text) {
                return MAPPER.readTree(text);
            }
            if (payload != null) {
                return MAPPER.valueToTree(payload);
            }
        } catch (Exception ignored) {
            return null;
        }
        return null;
    }

    private static String textOrNull(JsonNode node) {
        return node != null && node.isTextual() ? node.asText() : null;
    }

    private static UUID uuidOrNull(JsonNode node) {
        String text = textOrNull(node);
        if (text == null || !UUID_PATTERN.matcher(text).matches()) {
            return null;
        }
        return UUID.fromString(text);
    }
}
