package com.lofi.studyroombackend.realtime;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.repository.RoomRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class RoomChatService {
    public static final int MAX_RAW_PAYLOAD_BYTES = 4096;
    public static final int MAX_CONTENT_CODEPOINTS = 200;

    private static final String USER_CHAT_QUEUE = "/queue/chat";
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");
    private static final ObjectMapper STRICT_MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_TRAILING_TOKENS, true);

    private final RoomRepository roomRepository;
    private final PresenceRegistry presenceRegistry;
    private final RoomChatRegistry chatRegistry;
    private final StompSecurityInterceptor security;
    private final SimpMessagingTemplate messaging;

    public RoomChatService(RoomRepository roomRepository,
                           PresenceRegistry presenceRegistry,
                           RoomChatRegistry chatRegistry,
                           StompSecurityInterceptor security,
                           SimpMessagingTemplate messaging) {
        this(roomRepository, presenceRegistry, chatRegistry, security, messaging, null);
    }

    @Autowired
    public RoomChatService(RoomRepository roomRepository,
                           PresenceRegistry presenceRegistry,
                           RoomChatRegistry chatRegistry,
                           StompSecurityInterceptor security,
                           SimpMessagingTemplate messaging,
                           @Qualifier("webSocketHeartbeatScheduler") ObjectProvider<TaskScheduler> schedulerProvider) {
        this.roomRepository = roomRepository;
        this.presenceRegistry = presenceRegistry;
        this.chatRegistry = chatRegistry;
        this.security = security;
        this.messaging = messaging;

        TaskScheduler scheduler = schedulerProvider == null ? null : schedulerProvider.getIfAvailable();
        if (scheduler != null) {
            scheduler.scheduleAtFixedRate(chatRegistry::pruneExpired, RoomChatRegistry.CLEANUP_INTERVAL);
        }
    }

    public ChatEvent sendMessage(String sessionId, UUID userId, UUID roomId, byte[] rawPayload) {
        if (sessionId == null || userId == null) {
            return null;
        }
        if (roomId == null) {
            return emitError(userId, sessionId, null, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        if (!security.isActive(sessionId)) {
            return emitError(userId, sessionId, roomId, tryExtractClientMessageId(rawPayload),
                    ChatEvent.ErrorCode.CHAT_NOT_JOINED, 0);
        }
        Optional<PresenceRegistry.Member> member = presenceRegistry.member(sessionId, roomId, userId);
        if (member.isEmpty()) {
            return emitError(userId, sessionId, roomId, tryExtractClientMessageId(rawPayload),
                    ChatEvent.ErrorCode.CHAT_NOT_JOINED, 0);
        }

        if (!isRoomActive(roomId)) {
            return emitError(userId, sessionId, roomId, tryExtractClientMessageId(rawPayload),
                    ChatEvent.ErrorCode.CHAT_UNAVAILABLE, 0);
        }

        if (rawPayload == null || rawPayload.length == 0 || rawPayload.length > MAX_RAW_PAYLOAD_BYTES) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        JsonNode root;
        try {
            root = STRICT_MAPPER.readTree(rawPayload);
        } catch (IOException ignored) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }
        if (root == null || !root.isObject()) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        UUID clientMessageId = parseStrictUuid(root.get("clientMessageId"));
        if (clientMessageId == null) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }
        String clientMessageIdStr = clientMessageId.toString();

        JsonNode contentNode = root.get("content");
        if (contentNode == null || !contentNode.isTextual()) {
            return emitError(userId, sessionId, roomId, clientMessageIdStr,
                    ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        String trimmed = trimEcmaScript(contentNode.asText());
        if (!hasValidCharacters(trimmed)) {
            return emitError(userId, sessionId, roomId, clientMessageIdStr,
                    ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        int codePointCount = trimmed.codePointCount(0, trimmed.length());
        if (codePointCount == 0) {
            return emitError(userId, sessionId, roomId, clientMessageIdStr, ChatEvent.ErrorCode.CHAT_EMPTY, 0);
        }
        if (codePointCount > MAX_CONTENT_CODEPOINTS) {
            return emitError(userId, sessionId, roomId, clientMessageIdStr, ChatEvent.ErrorCode.CHAT_TOO_LONG, 0);
        }

        RoomChatRegistry.SendOutcome outcome = chatRegistry.submit(
                roomId,
                member.get(),
                clientMessageId,
                trimmed,
                accepted -> {
                    ChatEvent.ChatMessageEvent event = ChatEvent.ChatMessageEvent.of(accepted);
                    messaging.convertAndSend(topic(roomId), event);
                    sendToUserSession(userId, sessionId, event);
                }
        );

        return switch (outcome.status()) {
            case ACCEPTED -> ChatEvent.ChatMessageEvent.of(outcome.message());
            case DUPLICATE -> {
                ChatEvent.ChatMessageEvent ack = ChatEvent.ChatMessageEvent.of(outcome.message());
                sendToUserSession(userId, sessionId, ack);
                yield ack;
            }
            case MISMATCH -> emitError(userId, sessionId, roomId, clientMessageIdStr,
                    ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
            case RATE_LIMITED -> emitError(userId, sessionId, roomId, clientMessageIdStr,
                    ChatEvent.ErrorCode.CHAT_RATE_LIMITED, outcome.retryAfterSeconds());
        };
    }

    public ChatEvent fetchHistory(String sessionId, UUID userId, UUID roomId, byte[] rawPayload) {
        if (sessionId == null || userId == null) {
            return null;
        }
        if (roomId == null) {
            return emitError(userId, sessionId, null, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
        }

        if (!security.isActive(sessionId) || presenceRegistry.member(sessionId, roomId, userId).isEmpty()) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_NOT_JOINED, 0);
        }

        if (!isRoomActive(roomId)) {
            return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_UNAVAILABLE, 0);
        }

        if (rawPayload != null && rawPayload.length > 0) {
            if (rawPayload.length > MAX_RAW_PAYLOAD_BYTES) {
                return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
            }
            try {
                JsonNode root = STRICT_MAPPER.readTree(rawPayload);
                if (root == null || !root.isObject()) {
                    return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
                }
            } catch (IOException ignored) {
                return emitError(userId, sessionId, roomId, null, ChatEvent.ErrorCode.CHAT_INVALID_PAYLOAD, 0);
            }
        }

        var historyMessages = chatRegistry.history(roomId, messages ->
                sendToUserSession(userId, sessionId, ChatEvent.ChatHistoryEvent.of(roomId, messages)));
        return ChatEvent.ChatHistoryEvent.of(roomId, historyMessages);
    }

    public void emitControllerError(UUID userId, String sessionId, UUID roomId, ChatEvent.ErrorCode code) {
        if (userId == null || sessionId == null) {
            return;
        }
        emitError(userId, sessionId, roomId, null, code, 0);
    }

    private boolean isRoomActive(UUID roomId) {
        return roomRepository.findById(roomId).filter(RoomEntity::isActive).isPresent();
    }

    private ChatEvent.ChatErrorEvent emitError(UUID userId, String sessionId, UUID roomId,
                                               String clientMessageId, ChatEvent.ErrorCode code, int retryAfter) {
        ChatEvent.ChatErrorEvent error = ChatEvent.ChatErrorEvent.of(roomId, clientMessageId, code, retryAfter);
        sendToUserSession(userId, sessionId, error);
        return error;
    }

    private void sendToUserSession(UUID userId, String sessionId, ChatEvent event) {
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setSessionId(sessionId);
        headers.setLeaveMutable(true);
        messaging.convertAndSendToUser(userId.toString(), USER_CHAT_QUEUE, event, headers.getMessageHeaders());
    }

    private static String topic(UUID roomId) {
        return "/topic/rooms/" + roomId + "/chat";
    }

    private static String tryExtractClientMessageId(byte[] rawPayload) {
        if (rawPayload == null || rawPayload.length == 0 || rawPayload.length > MAX_RAW_PAYLOAD_BYTES) {
            return null;
        }
        try {
            JsonNode root = STRICT_MAPPER.readTree(rawPayload);
            if (root == null || !root.isObject()) {
                return null;
            }
            UUID uuid = parseStrictUuid(root.get("clientMessageId"));
            return uuid == null ? null : uuid.toString();
        } catch (IOException ignored) {
            return null;
        }
    }

    private static UUID parseStrictUuid(JsonNode node) {
        if (node == null || !node.isTextual()) {
            return null;
        }
        String value = node.asText();
        if (!UUID_PATTERN.matcher(value).matches()) {
            return null;
        }
        return UUID.fromString(value);
    }

    static boolean hasValidCharacters(String value) {
        for (int i = 0; i < value.length(); ) {
            char ch = value.charAt(i);
            if (Character.isSurrogate(ch)) {
                if (!Character.isHighSurrogate(ch)
                        || i + 1 >= value.length()
                        || !Character.isLowSurrogate(value.charAt(i + 1))) {
                    return false;
                }
                int cp = Character.codePointAt(value, i);
                if (isDisallowedCodePoint(cp)) {
                    return false;
                }
                i += 2;
            } else {
                if (isDisallowedCodePoint(ch)) {
                    return false;
                }
                i += 1;
            }
        }
        return true;
    }

    private static boolean isDisallowedCodePoint(int cp) {
        if (cp != '\n' && Character.isISOControl(cp)) {
            return true;
        }
        return cp == 0x061C
                || cp == 0x200E
                || cp == 0x200F
                || (cp >= 0x202A && cp <= 0x202E)
                || (cp >= 0x2066 && cp <= 0x2069);
    }

    static String trimEcmaScript(String value) {
        int start = 0;
        int end = value.length();
        while (start < end) {
            int cp = value.codePointAt(start);
            if (!isEcmaWhitespace(cp)) {
                break;
            }
            start += Character.charCount(cp);
        }
        while (end > start) {
            int cp = value.codePointBefore(end);
            if (!isEcmaWhitespace(cp)) {
                break;
            }
            end -= Character.charCount(cp);
        }
        return value.substring(start, end);
    }

    private static boolean isEcmaWhitespace(int cp) {
        return cp == 0x0020
                || (cp >= 0x0009 && cp <= 0x000D)
                || cp == 0x00A0
                || cp == 0x1680
                || (cp >= 0x2000 && cp <= 0x200A)
                || cp == 0x2028
                || cp == 0x2029
                || cp == 0x202F
                || cp == 0x205F
                || cp == 0x3000
                || cp == 0xFEFF;
    }
}
