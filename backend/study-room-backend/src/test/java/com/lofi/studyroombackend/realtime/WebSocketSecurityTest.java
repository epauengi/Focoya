package com.lofi.studyroombackend.realtime;

import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class WebSocketSecurityTest {
    private static final String SECRET = "test-secret-key-for-unit-test-at-least-32-bytes";

    @Test
    void connectAuthenticatesAccessJwtAndRemovesAuthorizationHeader() {
        JwtTokenProvider jwt = new JwtTokenProvider(SECRET, 30, 7);
        UserEntity user = user();
        PresenceRegistry registry = new PresenceRegistry();
        StompSecurityInterceptor interceptor = new StompSecurityInterceptor(jwt, registry);
        StompHeaderAccessor headers = frame(StompCommand.CONNECT, "s1", null);
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generateAccessToken(user));
        Message<byte[]> message = frameMessage(headers);

        assertSame(message, interceptor.preSend(message, null));
        assertEquals(user.getId().toString(), headers.getUser().getName());
        assertNull(headers.getNativeHeader("Authorization"));
    }

    @Test
    void connectRejectsMissingMalformedRefreshAndExpiredTokensWithoutRetainingHeader() {
        JwtTokenProvider jwt = new JwtTokenProvider(SECRET, 30, 7);
        StompSecurityInterceptor interceptor = new StompSecurityInterceptor(jwt, new PresenceRegistry());
        assertRejected(interceptor, null);
        assertRejected(interceptor, "Bearer malformed");
        assertRejected(interceptor, "Bearer " + jwt.generateRefreshToken(user()));
        assertRejected(interceptor, "Bearer " + new JwtTokenProvider(SECRET, -1, 7).generateAccessToken(user()));
    }

    @Test
    void sendAndSubscriptionOutsidePresenceAllowlistAreRejected() {
        JwtTokenProvider jwt = new JwtTokenProvider(SECRET, 30, 7);
        PresenceRegistry registry = new PresenceRegistry();
        StompSecurityInterceptor interceptor = authenticated(jwt, registry, "s1", user());
        UUID roomId = UUID.randomUUID();
        assertThrows(MessageDeliveryException.class,
                () -> interceptor.preSend(frameMessage(frame(StompCommand.SEND, "s1", "/topic/rooms/" + roomId + "/presence")), null));
        assertThrows(MessageDeliveryException.class,
                () -> interceptor.preSend(frameMessage(frame(StompCommand.SUBSCRIBE, "s1", "/topic/rooms/" + roomId + "/presence")), null));
    }

    @Test
    void queuedOutboundPresenceIsRecheckedAfterLeaveAndExpiry() {
        JwtTokenProvider jwt = new JwtTokenProvider(SECRET, 30, 7);
        PresenceRegistry registry = new PresenceRegistry();
        UserEntity user = user();
        StompSecurityInterceptor security = authenticated(jwt, registry, "s1", user);
        OutboundPresenceGuard guard = new OutboundPresenceGuard(registry, security);
        UUID roomId = UUID.randomUUID();
        registry.join("s1", roomId, user.getId(), "User", "avatar", 2);
        Message<byte[]> outbound = outbound("s1", "/topic/rooms/" + roomId + "/presence");
        MessageHandler handler = message -> {};

        assertSame(outbound, guard.beforeHandle(outbound, null, handler));
        registry.leave("s1", roomId);
        assertNull(guard.beforeHandle(outbound, null, handler));

        registry.join("s1", roomId, user.getId(), "User", "avatar", 2);
        security.sessionExpirations().put("s1", Instant.EPOCH);
        assertNull(guard.beforeHandle(outbound, null, handler));
    }

    @Test
    void heartbeatAndJoinedTopicAllowedButExpiredInboundAndWildcardTopicsRejected() {
        var jwt = new JwtTokenProvider(SECRET, 30, 7);
        var registry = new PresenceRegistry();
        var user = user();
        var security = authenticated(jwt, registry, "s1", user);
        UUID roomId = UUID.randomUUID();
        registry.join("s1", roomId, user.getId(), "Name", null, 1);
        var subscribed = frameMessage(frame(StompCommand.SUBSCRIBE, "s1", "/topic/rooms/" + roomId + "/presence"));
        assertSame(subscribed, security.preSend(subscribed, null));
        var heartbeatHeaders = StompHeaderAccessor.createForHeartbeat();
        heartbeatHeaders.setSessionId("s1");
        heartbeatHeaders.setLeaveMutable(true);
        var heartbeat = frameMessage(heartbeatHeaders);
        assertSame(heartbeat, security.preSend(heartbeat, null));
        for (String destination : java.util.List.of("/topic/**", "/queue/presence", "/user/other/queue/presence")) {
            assertThrows(MessageDeliveryException.class, () -> security.preSend(
                    frameMessage(frame(StompCommand.SUBSCRIBE, "s1", destination)), null));
        }
        security.sessionExpirations().put("s1", Instant.EPOCH);
        assertThrows(MessageDeliveryException.class, () -> security.preSend(subscribed, null));
        assertThrows(MessageDeliveryException.class, () -> security.preSend(heartbeat, null));
        assertThrows(MessageDeliveryException.class, () -> security.preSend(
                frameMessage(frame(StompCommand.SEND, "s1", "/app/rooms/" + roomId + "/status")), null));
    }

    @Test
    void chatTransportAllowlistAndOutboundGuardEnforceMembershipExpiryAndSanitization() throws Exception {
        var jwt = new JwtTokenProvider(SECRET, 30, 7);
        var registry = new PresenceRegistry();
        var user = user();
        var security = authenticated(jwt, registry, "s1", user);
        var guard = new OutboundPresenceGuard(registry, security);
        UUID roomId = UUID.randomUUID();
        UUID otherRoomId = UUID.randomUUID();

        // Unjoined SEND/SUB to chat destinations rejected
        for (String dest : List.of("/app/rooms/" + roomId + "/chat/send", "/app/rooms/" + roomId + "/chat/history")) {
            assertThrows(MessageDeliveryException.class,
                    () -> security.preSend(frameMessage(frame(StompCommand.SEND, "s1", dest)), null));
        }
        assertThrows(MessageDeliveryException.class,
                () -> security.preSend(frameMessage(frame(StompCommand.SUBSCRIBE, "s1", "/topic/rooms/" + roomId + "/chat")), null));

        // Disallowed chat queues/topics rejected
        for (String dest : List.of("/queue/chat", "/user/other/queue/chat", "/queue/chat-users1", "/topic/rooms/*/chat")) {
            assertThrows(MessageDeliveryException.class,
                    () -> security.preSend(frameMessage(frame(StompCommand.SUBSCRIBE, "s1", dest)), null));
        }

        // /user/queue/chat allowed before join
        var subUserChat = frameMessage(frame(StompCommand.SUBSCRIBE, "s1", "/user/queue/chat"));
        assertSame(subUserChat, security.preSend(subUserChat, null));

        // Join roomId -> SEND and SUB allowed for roomId, still forbidden for otherRoomId
        registry.join("s1", roomId, user.getId(), "Name", null, 2);
        var sendChat = frameMessage(frame(StompCommand.SEND, "s1", "/app/rooms/" + roomId + "/chat/send"));
        var sendHist = frameMessage(frame(StompCommand.SEND, "s1", "/app/rooms/" + roomId + "/chat/history"));
        var subTopic = frameMessage(frame(StompCommand.SUBSCRIBE, "s1", "/topic/rooms/" + roomId + "/chat"));
        assertSame(sendChat, security.preSend(sendChat, null));
        assertSame(sendHist, security.preSend(sendHist, null));
        assertSame(subTopic, security.preSend(subTopic, null));
        assertThrows(MessageDeliveryException.class, () -> security.preSend(
                frameMessage(frame(StompCommand.SEND, "s1", "/app/rooms/" + otherRoomId + "/chat/send")), null));

        // Outbound guard checks topic + resolved user chat queue
        var chatMsg = new RoomChatMessage(UUID.randomUUID(), roomId, user.getId(), "Name", null, "hi",
                Instant.now(), 1L, UUID.randomUUID());
        var msgJson = new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules()
                .writeValueAsBytes(ChatEvent.ChatMessageEvent.of(chatMsg));
        var histJson = new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules()
                .writeValueAsBytes(ChatEvent.ChatHistoryEvent.of(roomId, List.of(chatMsg)));
        var errJson = new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules()
                .writeValueAsBytes(ChatEvent.ChatErrorEvent.of(roomId, null, ChatEvent.ErrorCode.CHAT_NOT_JOINED, 0));

        MessageHandler handler = m -> {};
        Message<byte[]> topicOut = outboundBytes("s1", "/topic/rooms/" + roomId + "/chat", msgJson);
        Message<byte[]> queueMsgOut = outboundBytes("s1", "/queue/chat-users1", msgJson);
        Message<byte[]> queueHistOut = outboundBytes("s1", "/queue/chat-users1", histJson);
        Message<byte[]> queueErrOut = outboundBytes("s1", "/queue/chat-users1", errJson);

        assertSame(topicOut, guard.beforeHandle(topicOut, null, handler));
        assertSame(queueMsgOut, guard.beforeHandle(queueMsgOut, null, handler));
        assertSame(queueHistOut, guard.beforeHandle(queueHistOut, null, handler));
        assertSame(queueErrOut, guard.beforeHandle(queueErrOut, null, handler));

        // Wrong session suffix on resolved queue dropped
        assertNull(guard.beforeHandle(outboundBytes("s1", "/queue/chat-userother", msgJson), null, handler));

        // Mismatched event roomId on topic dropped
        assertNull(guard.beforeHandle(outboundBytes("s1", "/topic/rooms/" + otherRoomId + "/chat", msgJson), null, handler));

        // Mismatched nested message.roomId and history item roomId dropped
        byte[] nestedMismatchMsg = ("{\"type\":\"CHAT_MESSAGE\",\"roomId\":\"" + roomId + "\",\"message\":{\"id\":\""
                + UUID.randomUUID() + "\",\"roomId\":\"" + otherRoomId + "\",\"content\":\"leak\"}}")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        assertNull(guard.beforeHandle(outboundBytes("s1", "/topic/rooms/" + roomId + "/chat", nestedMismatchMsg), null, handler));
        assertNull(guard.beforeHandle(outboundBytes("s1", "/queue/chat-users1", nestedMismatchMsg), null, handler));

        byte[] nestedMismatchHist = ("{\"type\":\"CHAT_HISTORY\",\"roomId\":\"" + roomId + "\",\"messages\":[{\"id\":\""
                + UUID.randomUUID() + "\",\"roomId\":\"" + otherRoomId + "\",\"content\":\"leak\"}]}")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        assertNull(guard.beforeHandle(outboundBytes("s1", "/queue/chat-users1", nestedMismatchHist), null, handler));

        // Leave room -> sensitive topic/message/history dropped, sanitized CHAT_ERROR still allowed while unexpired
        registry.leave("s1", roomId);
        assertNull(guard.beforeHandle(topicOut, null, handler));
        assertNull(guard.beforeHandle(queueMsgOut, null, handler));
        assertNull(guard.beforeHandle(queueHistOut, null, handler));
        assertSame(queueErrOut, guard.beforeHandle(queueErrOut, null, handler));

        // Smuggled message / messages field inside CHAT_ERROR dropped
        byte[] smuggledErr = ("{\"type\":\"CHAT_ERROR\",\"roomId\":\"" + roomId + "\",\"code\":\"CHAT_NOT_JOINED\",\"message\":{\"content\":\"leak\"}}")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        assertNull(guard.beforeHandle(outboundBytes("s1", "/queue/chat-users1", smuggledErr), null, handler));
        byte[] smuggledHistErr = ("{\"type\":\"CHAT_ERROR\",\"roomId\":\"" + roomId + "\",\"code\":\"CHAT_NOT_JOINED\",\"messages\":[{\"content\":\"leak\"}]}")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);
        assertNull(guard.beforeHandle(outboundBytes("s1", "/queue/chat-users1", smuggledHistErr), null, handler));

        // Expired session -> even CHAT_ERROR and joined topic dropped
        registry.join("s1", roomId, user.getId(), "Name", null, 2);
        security.sessionExpirations().put("s1", Instant.EPOCH);
        assertNull(guard.beforeHandle(topicOut, null, handler));
        assertNull(guard.beforeHandle(queueMsgOut, null, handler));
        assertNull(guard.beforeHandle(queueHistOut, null, handler));
        assertNull(guard.beforeHandle(queueErrOut, null, handler));
    }

    private static StompSecurityInterceptor authenticated(JwtTokenProvider jwt, PresenceRegistry registry,
                                                           String session, UserEntity user) {
        StompSecurityInterceptor interceptor = new StompSecurityInterceptor(jwt, registry);
        StompHeaderAccessor headers = frame(StompCommand.CONNECT, session, null);
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generateAccessToken(user));
        Message<byte[]> message = frameMessage(headers);
        interceptor.preSend(message, null);
        return interceptor;
    }

    private static void assertRejected(StompSecurityInterceptor interceptor, String token) {
        StompHeaderAccessor headers = frame(StompCommand.CONNECT, UUID.randomUUID().toString(), null);
        if (token != null) headers.setNativeHeader("Authorization", token);
        Message<byte[]> message = frameMessage(headers);
        assertThrows(MessageDeliveryException.class, () -> interceptor.preSend(message, null));
        assertNull(headers.getNativeHeader("Authorization"));
    }

    private static StompHeaderAccessor frame(StompCommand command, String session, String destination) {
        StompHeaderAccessor headers = StompHeaderAccessor.create(command);
        headers.setSessionId(session);
        headers.setSessionAttributes(new HashMap<>());
        if (destination != null) headers.setDestination(destination);
        headers.setLeaveMutable(true);
        return headers;
    }

    private static Message<byte[]> frameMessage(StompHeaderAccessor headers) {
        return MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
    }

    private static Message<byte[]> outbound(String session, String destination) {
        return outboundBytes(session, destination, new byte[0]);
    }

    private static Message<byte[]> outboundBytes(String session, String destination, byte[] payload) {
        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.MESSAGE);
        headers.setSessionId(session);
        headers.setDestination(destination);
        headers.setLeaveMutable(true);
        return MessageBuilder.createMessage(payload, headers.getMessageHeaders());
    }

    private static UserEntity user() {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("user@example.com");
        return user;
    }
}
