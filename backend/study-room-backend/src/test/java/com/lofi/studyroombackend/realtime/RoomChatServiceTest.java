package com.lofi.studyroombackend.realtime;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class RoomChatServiceTest {
    private static final String SECRET = "chat-service-test-secret-at-least-32-bytes";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private RoomRepository roomRepository;
    private PresenceRegistry presenceRegistry;
    private RoomChatRegistry chatRegistry;
    private StompSecurityInterceptor security;
    private SimpMessagingTemplate messaging;
    private RoomChatService service;
    private JwtTokenProvider jwt;
    private UUID roomId;
    private UserEntity user;

    @BeforeEach
    void setUp() {
        roomRepository = mock(RoomRepository.class);
        presenceRegistry = new PresenceRegistry();
        chatRegistry = new RoomChatRegistry();
        jwt = new JwtTokenProvider(SECRET, 30, 7);
        security = new StompSecurityInterceptor(jwt, presenceRegistry);
        messaging = mock(SimpMessagingTemplate.class);
        service = new RoomChatService(roomRepository, presenceRegistry, chatRegistry, security, messaging);

        roomId = UUID.randomUUID();
        RoomEntity room = new RoomEntity();
        room.setId(roomId);
        room.setVisibility(RoomVisibility.PUBLIC);
        room.setMaxSlots(10);
        room.setActive(true);
        when(roomRepository.findById(roomId)).thenReturn(Optional.of(room));

        user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("chat@example.test");
        user.setDisplayName("TrustedAlice");
        user.setAvatarKey("avatar-2");

        authenticateSession("s1", user);
        presenceRegistry.join("s1", roomId, user.getId(), user.getDisplayName(), user.getAvatarKey(), 10);
    }

    private void authenticateSession(String sessionId, UserEntity targetUser) {
        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.CONNECT);
        headers.setSessionId(sessionId);
        headers.setSessionAttributes(new HashMap<>());
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generateAccessToken(targetUser));
        headers.setLeaveMutable(true);
        Message<byte[]> message = MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
        security.preSend(message, null);
    }

    private static byte[] json(Map<String, Object> map) throws Exception {
        return MAPPER.writeValueAsBytes(map);
    }

    @Test
    void validSendBroadcastsToTopicAndSendsSessionOnlyAckIgnoringSpoofedFields() throws Exception {
        UUID clientMsgId = UUID.randomUUID();
        byte[] payload = json(Map.of(
                "clientMessageId", clientMsgId.toString(),
                "content", "\u00A0\u3000Hello\nWorld\uFEFF",
                "senderId", UUID.randomUUID().toString(),
                "sequence", 999
        ));

        ChatEvent result = service.sendMessage("s1", user.getId(), roomId, payload);
        assertThat(result).isInstanceOf(ChatEvent.ChatMessageEvent.class);
        RoomChatMessage msg = ((ChatEvent.ChatMessageEvent) result).message();
        assertThat(msg.senderId()).isEqualTo(user.getId());
        assertThat(msg.displayName()).isEqualTo("TrustedAlice");
        assertThat(msg.avatarKey()).isEqualTo("avatar-2");
        assertThat(msg.content()).isEqualTo("Hello\nWorld");
        assertThat(msg.sequence()).isEqualTo(1);
        assertThat(msg.clientMessageId()).isEqualTo(clientMsgId);

        verify(messaging).convertAndSend(eq("/topic/rooms/" + roomId + "/chat"), any(ChatEvent.ChatMessageEvent.class));
        verify(messaging).convertAndSendToUser(
                eq(user.getId().toString()),
                eq("/queue/chat"),
                any(ChatEvent.ChatMessageEvent.class),
                argThat((Map<String, Object> h) -> "s1".equals(h.get(SimpMessageHeaderAccessor.SESSION_ID_HEADER)))
        );
        verify(roomRepository, never()).save(any());
    }

    @Test
    void rejectsOversizedMalformedTrailingAndCoercedPayloadsRecoverably() throws Exception {
        UUID id = UUID.randomUUID();
        byte[] oversized = ("{\"clientMessageId\":\"" + id + "\",\"content\":\"" + "a".repeat(4096) + "\"}")
                .getBytes(StandardCharsets.UTF_8);
        assertThat(oversized.length).isGreaterThan(4096);

        for (byte[] bad : List.of(
                new byte[0],
                oversized,
                "{bad".getBytes(StandardCharsets.UTF_8),
                ("{\"clientMessageId\":\"" + id + "\",\"content\":\"hi\"} trailing").getBytes(StandardCharsets.UTF_8),
                "[]".getBytes(StandardCharsets.UTF_8),
                "123".getBytes(StandardCharsets.UTF_8),
                "null".getBytes(StandardCharsets.UTF_8),
                new byte[]{(byte) 0xFF, (byte) 0xFE},
                "{\"clientMessageId\":123,\"content\":\"hi\"}".getBytes(StandardCharsets.UTF_8),
                "{\"clientMessageId\":\"1-2-3-4-5\",\"content\":\"hi\"}".getBytes(StandardCharsets.UTF_8),
                ("{\"clientMessageId\":\"" + id + "\",\"content\":123}").getBytes(StandardCharsets.UTF_8),
                ("{\"clientMessageId\":\"" + id + "\",\"content\":true}").getBytes(StandardCharsets.UTF_8),
                ("{\"clientMessageId\":\"" + id + "\",\"content\":null}").getBytes(StandardCharsets.UTF_8),
                ("{\"clientMessageId\":\"" + id + "\",\"content\":[\"hi\"]}").getBytes(StandardCharsets.UTF_8)
        )) {
            ChatEvent event = service.sendMessage("s1", user.getId(), roomId, bad);
            assertThat(event).isInstanceOf(ChatEvent.ChatErrorEvent.class);
            ChatEvent.ChatErrorEvent err = (ChatEvent.ChatErrorEvent) event;
            assertThat(err.code()).isEqualTo("CHAT_INVALID_PAYLOAD");
            assertThat(err.retryAfter()).isZero();
        }
        verify(messaging, never()).convertAndSend(anyString(), any(Object.class));
    }

    @Test
    void validatesUnicodeBoundariesControlsSurrogatesAndSpoofing() throws Exception {
        UUID id = UUID.randomUUID();

        // Empty after ECMAScript whitespace trim (including outer TAB/CR/LF)
        ChatEvent empty = service.sendMessage("s1", user.getId(), roomId,
                json(Map.of("clientMessageId", id.toString(), "content", " \t\r\n\u00A0\u2028\u2029\u3000\uFEFF ")));
        assertThat(((ChatEvent.ChatErrorEvent) empty).code()).isEqualTo("CHAT_EMPTY");
        assertThat(((ChatEvent.ChatErrorEvent) empty).clientMessageId()).isEqualTo(id.toString());

        // Outer TAB/CR whitespace trimmed and accepted (matches JS raw.trim() -> control validation)
        ChatEvent outerTabCr = service.sendMessage("s1", user.getId(), roomId,
                json(Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "\t\r hello \r\t")));
        assertThat(outerTabCr).isInstanceOf(ChatEvent.ChatMessageEvent.class);
        assertThat(((ChatEvent.ChatMessageEvent) outerTabCr).message().content()).isEqualTo("hello");

        // 200 emoji codepoints accepted (400 UTF-16 chars, 1-200 codepoint boundary)
        String emoji200 = "\uD83D\uDE00".repeat(200);
        ChatEvent ok200 = service.sendMessage("s1", user.getId(), roomId,
                json(Map.of("clientMessageId", UUID.randomUUID().toString(), "content", emoji200)));
        assertThat(ok200).isInstanceOf(ChatEvent.ChatMessageEvent.class);

        // 201 emoji codepoints -> CHAT_TOO_LONG
        String emoji201 = "\uD83D\uDE00".repeat(201);
        ChatEvent tooLong = service.sendMessage("s1", user.getId(), roomId,
                json(Map.of("clientMessageId", id.toString(), "content", emoji201)));
        assertThat(((ChatEvent.ChatErrorEvent) tooLong).code()).isEqualTo("CHAT_TOO_LONG");

        // ZWJ compound emoji accepted
        ChatEvent zwj = service.sendMessage("s1", user.getId(), roomId,
                json(Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "👨\u200D👩\u200D👧")));
        assertThat(zwj).isInstanceOf(ChatEvent.ChatMessageEvent.class);

        // Disallowed control chars (\t, \r, \0, ESC, DEL, C1) & unpaired surrogates & bidi spoofing
        for (String badContent : List.of(
                "a\tb",
                "a\rb",
                "a\r\nb",
                "a\u0000b",
                "a\u001Bb",
                "a\u007Fb",
                "a\u0085b",
                "bad\uD800",
                "bad\uDC00",
                "\uDC00\uD800",
                "admin\u202Etxt.exe",
                "\u202Aspoof",
                "\u2066spoof\u2069",
                "\u200Espoof",
                "\u200Fspoof",
                "\u061Cspoof"
        )) {
            ChatEvent bad = service.sendMessage("s1", user.getId(), roomId,
                    ("{\"clientMessageId\":\"" + id + "\",\"content\":\"" + escapeForRawJson(badContent) + "\"}")
                            .getBytes(StandardCharsets.UTF_8));
            assertThat(bad).isInstanceOf(ChatEvent.ChatErrorEvent.class);
            assertThat(((ChatEvent.ChatErrorEvent) bad).code())
                    .as("content=%s", badContent)
                    .isEqualTo("CHAT_INVALID_PAYLOAD");
        }
    }

    @Test
    void enforcesAuthMembershipAndActiveRoomForSendAndHistory() throws Exception {
        UUID id = UUID.randomUUID();
        byte[] validSend = json(Map.of("clientMessageId", id.toString(), "content", "hello"));

        // Different user principal on s1 -> CHAT_NOT_JOINED
        ChatEvent wrongPrincipal = service.sendMessage("s1", UUID.randomUUID(), roomId, validSend);
        assertThat(((ChatEvent.ChatErrorEvent) wrongPrincipal).code()).isEqualTo("CHAT_NOT_JOINED");

        // Unjoined session -> CHAT_NOT_JOINED
        authenticateSession("s2", user);
        ChatEvent notJoined = service.sendMessage("s2", user.getId(), roomId, validSend);
        assertThat(((ChatEvent.ChatErrorEvent) notJoined).code()).isEqualTo("CHAT_NOT_JOINED");
        ChatEvent historyNotJoined = service.fetchHistory("s2", user.getId(), roomId, "{}".getBytes(StandardCharsets.UTF_8));
        assertThat(((ChatEvent.ChatErrorEvent) historyNotJoined).code()).isEqualTo("CHAT_NOT_JOINED");

        // Expired session -> CHAT_NOT_JOINED
        security.sessionExpirations().put("s1", Instant.EPOCH);
        ChatEvent expiredSend = service.sendMessage("s1", user.getId(), roomId, validSend);
        assertThat(((ChatEvent.ChatErrorEvent) expiredSend).code()).isEqualTo("CHAT_NOT_JOINED");
        ChatEvent expiredHistory = service.fetchHistory("s1", user.getId(), roomId, "{}".getBytes(StandardCharsets.UTF_8));
        assertThat(((ChatEvent.ChatErrorEvent) expiredHistory).code()).isEqualTo("CHAT_NOT_JOINED");

        // Restore expiration, deactivate room -> CHAT_UNAVAILABLE
        security.sessionExpirations().put("s1", Instant.now().plusSeconds(60));
        RoomEntity closed = new RoomEntity();
        closed.setId(roomId);
        closed.setActive(false);
        when(roomRepository.findById(roomId)).thenReturn(Optional.of(closed));
        ChatEvent closedSend = service.sendMessage("s1", user.getId(), roomId, validSend);
        assertThat(((ChatEvent.ChatErrorEvent) closedSend).code()).isEqualTo("CHAT_UNAVAILABLE");
        ChatEvent closedHistory = service.fetchHistory("s1", user.getId(), roomId, "{}".getBytes(StandardCharsets.UTF_8));
        assertThat(((ChatEvent.ChatErrorEvent) closedHistory).code()).isEqualTo("CHAT_UNAVAILABLE");
    }

    @Test
    void historyValidatesPayloadAndRepliesToRequestingSessionOnly() throws Exception {
        UUID id = UUID.randomUUID();
        service.sendMessage("s1", user.getId(), roomId, json(Map.of("clientMessageId", id.toString(), "content", "first")));

        ChatEvent badHistory = service.fetchHistory("s1", user.getId(), roomId, "[]".getBytes(StandardCharsets.UTF_8));
        assertThat(((ChatEvent.ChatErrorEvent) badHistory).code()).isEqualTo("CHAT_INVALID_PAYLOAD");

        ChatEvent history = service.fetchHistory("s1", user.getId(), roomId, "{}".getBytes(StandardCharsets.UTF_8));
        assertThat(history).isInstanceOf(ChatEvent.ChatHistoryEvent.class);
        assertThat(((ChatEvent.ChatHistoryEvent) history).messages()).hasSize(1);
        verify(messaging).convertAndSendToUser(
                eq(user.getId().toString()),
                eq("/queue/chat"),
                argThat((Object evt) -> evt instanceof ChatEvent.ChatHistoryEvent h && h.messages().size() == 1),
                argThat((Map<String, Object> h) -> "s1".equals(h.get(SimpMessageHeaderAccessor.SESSION_ID_HEADER)))
        );
    }

    private static String escapeForRawJson(String raw) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < raw.length(); i++) {
            char c = raw.charAt(i);
            if (c < 0x20 || c >= 0x7F) {
                sb.append(String.format("\\u%04x", (int) c));
            } else if (c == '"' || c == '\\') {
                sb.append('\\').append(c);
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }
}
