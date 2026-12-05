package com.lofi.studyroombackend.realtime;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.config.WebSocketConfig;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.data.jpa.JpaRepositoriesAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import jakarta.websocket.ContainerProvider;
import jakarta.websocket.WebSocketContainer;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest(
        classes = ChatWebSocketIntegrationTest.TestApplication.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "cors.allowed-origin=http://localhost:5174",
                "jwt.secret=chat-integration-test-secret-at-least-32-bytes-long",
                "jwt.access-token-minutes=30",
                "jwt.refresh-token-days=7"
        })
class ChatWebSocketIntegrationTest {
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final String ALLOWED_ORIGIN = "http://localhost:5174";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private StompSecurityInterceptor securityInterceptor;

    @MockitoBean
    private RoomRepository roomRepository;

    @MockitoBean
    private UserRepository userRepository;

    private final Map<UUID, RoomEntity> rooms = new HashMap<>();
    private final Map<UUID, UserEntity> users = new HashMap<>();
    private final List<StompSession> sessions = new CopyOnWriteArrayList<>();
    private WebSocketStompClient client;

    @BeforeEach
    void setUp() {
        when(roomRepository.findById(any(UUID.class)))
                .thenAnswer(call -> Optional.ofNullable(rooms.get(call.getArgument(0))));
        when(userRepository.findById(any(UUID.class)))
                .thenAnswer(call -> Optional.ofNullable(users.get(call.getArgument(0))));

        WebSocketContainer container = ContainerProvider.getWebSocketContainer();
        container.setDefaultMaxTextMessageBufferSize(256 * 1024);
        client = new WebSocketStompClient(new StandardWebSocketClient(container));
        client.setMessageConverter(new MappingJackson2MessageConverter());
        client.start();
    }

    @AfterEach
    void tearDown() {
        sessions.forEach(s -> {
            if (s.isConnected()) s.disconnect();
        });
        client.stop();
    }

    @Test
    void authorizedSendBroadcastsAndAcksRecoverableValidationDeduplicationAndNoTabLeak() throws Exception {
        UUID roomA = UUID.randomUUID();
        UUID roomB = UUID.randomUUID();
        rooms.put(roomA, room(roomA, RoomVisibility.PUBLIC, 10, null, null));
        rooms.put(roomB, room(roomB, RoomVisibility.PUBLIC, 10, null, null));

        UserEntity alice = user("Alice", "avatar-a");
        UserEntity bob = user("Bob", null);
        users.put(alice.getId(), alice);
        users.put(bob.getId(), bob);

        ConnectedChatSocket aliceTab1 = connect(alice);
        ConnectedChatSocket aliceTab2 = connect(alice);
        ConnectedChatSocket bobTab = connect(bob);

        joinRoom(aliceTab1, roomA, Map.of());
        aliceTab1.session().subscribe(chatTopic(roomA), aliceTab1.topicChat());
        joinRoom(aliceTab2, roomB, Map.of());
        aliceTab2.session().subscribe(chatTopic(roomB), aliceTab2.topicChat());
        joinRoom(bobTab, roomA, Map.of());
        bobTab.session().subscribe(chatTopic(roomA), bobTab.topicChat());

        // Authorized send from Alice Tab 1 to Room A
        UUID clientMsg1 = UUID.randomUUID();
        sendChat(aliceTab1.session(), roomA, Map.of(
                "clientMessageId", clientMsg1.toString(),
                "content", "\u00A0Hello Room A!\u3000",
                "senderId", bob.getId().toString()
        ));

        JsonNode ack = awaitType(aliceTab1.userChat(), "CHAT_MESSAGE");
        assertThat(ack.path("roomId").asText()).isEqualTo(roomA.toString());
        assertThat(ack.path("message").path("senderId").asText()).isEqualTo(alice.getId().toString());
        assertThat(ack.path("message").path("displayName").asText()).isEqualTo("Alice");
        assertThat(ack.path("message").path("avatarKey").asText()).isEqualTo("avatar-a");
        assertThat(ack.path("message").path("content").asText()).isEqualTo("Hello Room A!");
        assertThat(ack.path("message").path("sequence").asLong()).isEqualTo(1L);
        assertThat(ack.path("message").path("clientMessageId").asText()).isEqualTo(clientMsg1.toString());

        JsonNode topicAlice = awaitType(aliceTab1.topicChat(), "CHAT_MESSAGE");
        JsonNode topicBob = awaitType(bobTab.topicChat(), "CHAT_MESSAGE");
        assertThat(topicAlice.path("message").path("id")).isEqualTo(ack.path("message").path("id"));
        assertThat(topicBob.path("message").path("id")).isEqualTo(ack.path("message").path("id"));
        // Alice Tab 2 in Room B must receive nothing
        assertThat(aliceTab2.userChat().poll(250)).isNull();
        assertThat(aliceTab2.topicChat().poll(250)).isNull();

        // Duplicate same clientMessageId + same content -> ACK on userChat only, no topic broadcast
        sendChat(aliceTab1.session(), roomA, Map.of(
                "clientMessageId", clientMsg1.toString(),
                "content", "Hello Room A!"
        ));
        JsonNode dupAck = awaitType(aliceTab1.userChat(), "CHAT_MESSAGE");
        assertThat(dupAck.path("message").path("id")).isEqualTo(ack.path("message").path("id"));
        assertThat(bobTab.topicChat().poll(250)).isNull();

        // Duplicate same clientMessageId + different content -> CHAT_ERROR CHAT_INVALID_PAYLOAD
        sendChat(aliceTab1.session(), roomA, Map.of(
                "clientMessageId", clientMsg1.toString(),
                "content", "Changed!"
        ));
        JsonNode mismatchErr = awaitType(aliceTab1.userChat(), "CHAT_ERROR");
        assertThat(mismatchErr.path("code").asText()).isEqualTo("CHAT_INVALID_PAYLOAD");
        assertThat(mismatchErr.path("clientMessageId").asText()).isEqualTo(clientMsg1.toString());

        // Malformed JSON, coercion, empty, too long, control char, unicode spoofing -> recoverable on /user/queue/chat, never /queue/errors
        sendRaw(aliceTab1.session(), "/app/rooms/" + roomA + "/chat/send", "{not-json");
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_INVALID_PAYLOAD");

        sendChat(aliceTab1.session(), roomA, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", 123));
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_INVALID_PAYLOAD");

        sendChat(aliceTab1.session(), roomA, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", " \n\u3000 "));
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_EMPTY");

        sendChat(aliceTab1.session(), roomA, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "x".repeat(201)));
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_TOO_LONG");

        sendChat(aliceTab1.session(), roomA, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "bad\u202Etxt"));
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_INVALID_PAYLOAD");

        sendChat(aliceTab1.session(), roomA, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "bad\tchar"));
        assertThat(awaitType(aliceTab1.userChat(), "CHAT_ERROR").path("code").asText()).isEqualTo("CHAT_INVALID_PAYLOAD");

        // Presence /queue/errors remained untouched and session is still alive!
        assertThat(aliceTab1.errors().poll(200)).isNull();
        assertThat(aliceTab1.session().isConnected()).isTrue();

        // History request on Alice Tab 1 -> session-only CHAT_HISTORY (no leak to Tab 2 in Room B OR Tab 3 in same Room A!)
        ConnectedChatSocket aliceTab3SameRoom = connect(alice);
        joinRoom(aliceTab3SameRoom, roomA, Map.of());
        sendChatHistory(aliceTab1.session(), roomA);
        JsonNode history = awaitType(aliceTab1.userChat(), "CHAT_HISTORY");
        assertThat(history.path("roomId").asText()).isEqualTo(roomA.toString());
        assertThat(history.path("messages")).hasSize(1);
        assertThat(aliceTab2.userChat().poll(250)).isNull();
        assertThat(aliceTab3SameRoom.userChat().poll(250)).isNull();
    }

    @Test
    void rateLimitSharedAcrossTabsAndBounded50HistoryEnforced() throws Exception {
        UUID roomId = UUID.randomUUID();
        rooms.put(roomId, room(roomId, RoomVisibility.PUBLIC, 100, null, null));

        UserEntity alice = user("Alice", null);
        users.put(alice.getId(), alice);

        ConnectedChatSocket tab1 = connect(alice);
        ConnectedChatSocket tab2 = connect(alice);
        joinRoom(tab1, roomId, Map.of());
        joinRoom(tab2, roomId, Map.of());

        // 3 on tab1 + 2 on tab2 = 5 accepted
        for (int i = 1; i <= 3; i++) {
            sendChat(tab1.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "t1-" + i));
            awaitType(tab1.userChat(), "CHAT_MESSAGE");
        }
        for (int i = 1; i <= 2; i++) {
            sendChat(tab2.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "t2-" + i));
            awaitType(tab2.userChat(), "CHAT_MESSAGE");
        }

        // 6th across tab2 -> CHAT_RATE_LIMITED with retryAfter in 1..10, no leak to tab1 user queue
        UUID limitedId = UUID.randomUUID();
        sendChat(tab2.session(), roomId, Map.of("clientMessageId", limitedId.toString(), "content", "t2-3"));
        JsonNode rateLimited = awaitType(tab2.userChat(), "CHAT_ERROR");
        assertThat(rateLimited.path("code").asText()).isEqualTo("CHAT_RATE_LIMITED");
        assertThat(rateLimited.path("clientMessageId").asText()).isEqualTo(limitedId.toString());
        assertThat(rateLimited.path("retryAfter").asInt()).isBetween(1, 10);
        assertThat(tab1.userChat().poll(200)).isNull();

        // Send 50 more messages from distinct users -> history capped at 50 (sequences 6..55)
        for (int i = 6; i <= 55; i++) {
            UserEntity sender = user("S" + i, null);
            users.put(sender.getId(), sender);
            ConnectedChatSocket sock = connect(sender);
            joinRoom(sock, roomId, Map.of());
            sendChat(sock.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "bulk-" + i));
            awaitType(sock.userChat(), "CHAT_MESSAGE");
            sock.session().disconnect();
        }

        sendChatHistory(tab1.session(), roomId);
        JsonNode history = awaitType(tab1.userChat(), "CHAT_HISTORY");
        assertThat(history.path("messages")).hasSize(50);
        assertThat(history.path("messages").get(0).path("sequence").asLong()).isEqualTo(6L);
        assertThat(history.path("messages").get(49).path("sequence").asLong()).isEqualTo(55L);
    }

    @Test
    void transportBlocksUnjoinedAndOutboundGuardBlocksStaleLeaveAndExpiredSession() throws Exception {
        UUID roomId = UUID.randomUUID();
        UserEntity owner = user("Owner", null);
        UserEntity guest = user("Guest", null);
        rooms.put(roomId, room(roomId, RoomVisibility.PRIVATE, 5, owner, "SEC123"));
        users.put(owner.getId(), owner);
        users.put(guest.getId(), guest);

        // Unjoined SUBSCRIBE, SEND chat, and SEND history are blocked by StompSecurityInterceptor
        ConnectedChatSocket unjoinedSub = connect(guest);
        unjoinedSub.session().subscribe(chatTopic(roomId), unjoinedSub.topicChat());

        ConnectedChatSocket unjoinedSend = connect(guest);
        sendChat(unjoinedSend.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "intrude"));
        sendChatHistory(unjoinedSend.session(), roomId);

        // Owner and Guest join private room, subscribe to chat topic
        ConnectedChatSocket ownerSock = connect(owner);
        ConnectedChatSocket guestSock = connect(guest);
        joinRoom(ownerSock, roomId, Map.of());
        ownerSock.session().subscribe(chatTopic(roomId), ownerSock.topicChat());
        joinRoom(guestSock, roomId, Map.of("inviteCode", "sec123"));
        guestSock.session().subscribe(chatTopic(roomId), guestSock.topicChat());

        // Owner sends valid message; unjoined intruder send/history/subscribe produced nothing
        sendChat(ownerSock.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "owner-hello"));
        JsonNode ownerMsg = awaitType(ownerSock.topicChat(), "CHAT_MESSAGE");
        assertThat(ownerMsg.path("message").path("content").asText()).isEqualTo("owner-hello");
        assertThat(awaitType(ownerSock.userChat(), "CHAT_MESSAGE").path("message").path("content").asText())
                .isEqualTo("owner-hello");
        assertThat(awaitType(guestSock.topicChat(), "CHAT_MESSAGE").path("message").path("content").asText())
                .isEqualTo("owner-hello");
        assertThat(unjoinedSub.topicChat().poll(250)).isNull();
        assertThat(unjoinedSend.userChat().poll(250)).isNull();

        // Guest leaves WITHOUT unsubscribing -> stale subscription must NOT receive Owner's chat message
        guestSock.session().send("/app/rooms/" + roomId + "/leave", Map.of());
        awaitSnapshotMatching(guestSock.presence(), s -> s.path("onlineCount").asInt() == 1);

        sendChat(ownerSock.session(), roomId, Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "private-after-leave"));
        assertThat(awaitType(ownerSock.topicChat(), "CHAT_MESSAGE").path("message").path("content").asText())
                .isEqualTo("private-after-leave");
        assertThat(awaitType(ownerSock.userChat(), "CHAT_MESSAGE").path("message").path("content").asText())
                .isEqualTo("private-after-leave");
        assertThat(guestSock.topicChat().poll(300)).isNull();

        // Expire owner's session -> inbound chat/history rejected and no history delivered
        securityInterceptor.sessionExpirations().entrySet().stream()
                .filter(e -> e.getValue().isAfter(Instant.now()))
                .forEach(e -> securityInterceptor.sessionExpirations().put(e.getKey(), Instant.EPOCH));
        sendChatHistory(ownerSock.session(), roomId);
        assertThat(ownerSock.userChat().poll(300)).isNull();
    }

    private ConnectedChatSocket connect(UserEntity user) throws Exception {
        return connectWithDisconnectLatch(user, null);
    }

    private ConnectedChatSocket connectWithDisconnectLatch(UserEntity user, CountDownLatch errorLatch) throws Exception {
        StompSession session = connectRaw(user, errorLatch);
        ConnectedChatSocket socket = new ConnectedChatSocket(
                session, new FrameCollector(), new FrameCollector(), new FrameCollector(), new FrameCollector());
        session.subscribe("/user/queue/presence", socket.presence());
        session.subscribe("/user/queue/errors", socket.errors());
        session.subscribe("/user/queue/chat", socket.userChat());
        return socket;
    }

    private StompSession connectRaw(UserEntity user, CountDownLatch errorLatch) throws Exception {
        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add(HttpHeaders.AUTHORIZATION, "Bearer " + tokenProvider.generateAccessToken(user));
        WebSocketHttpHeaders handshakeHeaders = new WebSocketHttpHeaders();
        handshakeHeaders.setOrigin(ALLOWED_ORIGIN);
        StompSession session = client.connectAsync(
                "ws://localhost:" + port + "/ws-room",
                handshakeHeaders,
                connectHeaders,
                new StompSessionHandlerAdapter() {
                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        if (errorLatch != null) errorLatch.countDown();
                    }

                    @Override
                    public void handleException(StompSession session, StompCommand command, StompHeaders headers,
                                                byte[] payload, Throwable exception) {
                        if (errorLatch != null) errorLatch.countDown();
                    }

                    @Override
                    public void handleTransportError(StompSession session, Throwable exception) {
                        if (errorLatch != null) errorLatch.countDown();
                    }
                }).get(TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        sessions.add(session);
        return session;
    }

    private static void joinRoom(ConnectedChatSocket socket, UUID roomId, Map<String, Object> payload) throws Exception {
        socket.session().send("/app/rooms/" + roomId + "/join", payload);
        awaitSnapshotMatching(socket.presence(), s -> s.path("roomId").asText().equals(roomId.toString()));
    }

    private static void sendChat(StompSession session, UUID roomId, Object payload) {
        session.send("/app/rooms/" + roomId + "/chat/send", payload);
    }

    private static void sendChatHistory(StompSession session, UUID roomId) {
        session.send("/app/rooms/" + roomId + "/chat/history", Map.of());
    }

    private static void sendRaw(StompSession session, String destination, String rawJson) {
        StompHeaders headers = new StompHeaders();
        headers.setDestination(destination);
        headers.set("content-type", "application/json");
        session.send(headers, rawJson.getBytes(StandardCharsets.UTF_8));
    }

    private static String chatTopic(UUID roomId) {
        return "/topic/rooms/" + roomId + "/chat";
    }

    private static JsonNode awaitType(FrameCollector frames, String expectedType) throws Exception {
        long deadline = System.nanoTime() + TIMEOUT.toNanos();
        while (true) {
            long remaining = deadline - System.nanoTime();
            assertThat(remaining).as("STOMP %s within %s", expectedType, TIMEOUT).isPositive();
            JsonNode frame = frames.next(Duration.ofNanos(remaining));
            if (expectedType.equals(frame.path("type").asText())) return frame;
        }
    }

    private static JsonNode awaitSnapshotMatching(FrameCollector frames,
                                                  java.util.function.Predicate<JsonNode> condition) throws Exception {
        long deadline = System.nanoTime() + TIMEOUT.toNanos();
        while (true) {
            long remaining = deadline - System.nanoTime();
            assertThat(remaining).as("STOMP snapshot within %s", TIMEOUT).isPositive();
            JsonNode frame = frames.next(Duration.ofNanos(remaining));
            if ("SNAPSHOT".equals(frame.path("type").asText()) && condition.test(frame)) return frame;
        }
    }

    private static RoomEntity room(UUID id, RoomVisibility visibility, int maxSlots, UserEntity owner, String inviteCode) {
        RoomEntity room = new RoomEntity();
        room.setId(id);
        room.setName("Chat Room");
        room.setThemeKey("quiet");
        room.setVisibility(visibility);
        room.setMaxSlots(maxSlots);
        room.setActive(true);
        room.setOwner(owner);
        room.setInviteCode(inviteCode);
        return room;
    }

    private static UserEntity user(String displayName, String avatarKey) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(displayName.toLowerCase() + "-" + UUID.randomUUID() + "@example.test");
        user.setDisplayName(displayName);
        user.setAvatarKey(avatarKey);
        return user;
    }

    private record ConnectedChatSocket(StompSession session, FrameCollector presence,
                                       FrameCollector errors, FrameCollector userChat, FrameCollector topicChat) {}

    private static final class FrameCollector implements StompFrameHandler {
        private final BlockingQueue<JsonNode> frames = new LinkedBlockingQueue<>();

        @Override
        public Type getPayloadType(StompHeaders headers) {
            return byte[].class;
        }

        @Override
        public void handleFrame(StompHeaders headers, Object payload) {
            try {
                frames.add(MAPPER.readTree((byte[]) payload));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        }

        JsonNode next(Duration timeout) throws Exception {
            JsonNode frame = frames.poll(timeout.toMillis(), TimeUnit.MILLISECONDS);
            assertThat(frame).as("STOMP frame within %s", timeout).isNotNull();
            return frame;
        }

        JsonNode poll(long millis) throws Exception {
            return frames.poll(millis, TimeUnit.MILLISECONDS);
        }
    }

    @Configuration
    @EnableAutoConfiguration(exclude = {
            DataSourceAutoConfiguration.class,
            HibernateJpaAutoConfiguration.class,
            JpaRepositoriesAutoConfiguration.class
    })
    @ComponentScan(basePackageClasses = PresenceRegistry.class)
    @Import({WebSocketConfig.class, SecurityConfig.class, JwtTokenProvider.class})
    static class TestApplication {}
}
