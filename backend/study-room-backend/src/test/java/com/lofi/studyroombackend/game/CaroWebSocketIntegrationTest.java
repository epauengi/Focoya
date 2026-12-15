package com.lofi.studyroombackend.game;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.config.WebSocketConfig;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.dto.CaroRoomSummaryResponse;
import com.lofi.studyroombackend.game.dto.CreateCaroRoomRequest;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.repository.RoomRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import jakarta.websocket.ContainerProvider;
import jakarta.websocket.WebSocketContainer;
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
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@SpringBootTest(
        classes = CaroWebSocketIntegrationTest.TestApplication.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "cors.allowed-origin=http://localhost:5174",
                "jwt.secret=caro-integration-test-secret-at-least-32-bytes-long",
                "jwt.access-token-minutes=30",
                "jwt.refresh-token-days=7"
        })
class CaroWebSocketIntegrationTest {
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final String ALLOWED_ORIGIN = "http://localhost:5174";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private CaroGameService caroGameService;

    @Autowired
    private CaroRoomRegistry caroRoomRegistry;

    @MockitoBean
    private RoomRepository roomRepository;

    @MockitoBean
    private UserRepository userRepository;

    private final Map<UUID, UserEntity> users = new HashMap<>();
    private final List<StompSession> sessions = new CopyOnWriteArrayList<>();
    private WebSocketStompClient client;

    @BeforeEach
    void setUp() {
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
    void transportSecurityBlocksUnjoinedAndPrivateWithoutCodeAndStripsInviteCodeOnTopic() throws Exception {
        UserEntity host = user("Host", "avatar-h");
        UserEntity guest = user("Guest", "avatar-g");
        UserEntity intruder = user("Intruder", null);

        CreateCaroRoomRequest req = new CreateCaroRoomRequest();
        req.setName("Secret Table");
        req.setVisibility("PRIVATE");
        req.setRule("FREE_FIVE");
        req.setTurnSeconds(30);
        CaroRoomSummaryResponse created = caroGameService.createRoom(req, host.getId());
        UUID roomId = created.id();
        String code = created.inviteCode();

        try {
            // Unjoined intruder tries SUBSCRIBE & SEND -> blocked by StompSecurityInterceptor
            ConnectedGameSocket intruderSock = connect(intruder);
            intruderSock.session().subscribe(stateTopic(roomId), intruderSock.topicState());
            intruderSock.session().subscribe(chatTopic(roomId), intruderSock.topicChat());
            intruderSock.session().send("/app/games/caro/" + roomId + "/move",
                    Map.of("row", 0, "col", 0, "clientActionId", UUID.randomUUID().toString()));
            intruderSock.session().send("/app/games/caro/" + roomId + "/seat", Map.of("seat", "X"));
            intruderSock.session().send("/app/games/caro/" + roomId + "/ready", Map.of("ready", true));
            intruderSock.session().send("/app/games/caro/" + roomId + "/chat",
                    Map.of("clientMessageId", UUID.randomUUID().toString(), "content", "intrude"));

            // Guest joins PRIVATE room without code -> FORBIDDEN
            ConnectedGameSocket guestWrong = connect(guest);
            guestWrong.session().send("/app/games/caro/" + roomId + "/join", Map.of("inviteCode", "WRONGC"));
            JsonNode forbidden = awaitType(guestWrong.userGame(), "CARO_ERROR");
            assertThat(forbidden.path("code").asText()).isEqualTo("FORBIDDEN");

            // Host & Guest join properly
            ConnectedGameSocket hostSock = connect(host);
            hostSock.session().send("/app/games/caro/" + roomId + "/join", Map.of());
            JsonNode hostSnap = awaitType(hostSock.userGame(), "CARO_STATE");
            assertThat(hostSnap.path("inviteCode").asText()).isEqualTo(code);
            awaitType(hostSock.userGame(), "CARO_CHAT_HISTORY");

            ConnectedGameSocket guestSock = connect(guest);
            guestSock.session().send("/app/games/caro/" + roomId + "/join", Map.of("inviteCode", code));
            JsonNode guestSnap = awaitType(guestSock.userGame(), "CARO_STATE");
            assertThat(guestSnap.path("inviteCode").isNull()).isTrue();
            awaitType(guestSock.userGame(), "CARO_CHAT_HISTORY");

            hostSock.session().subscribe(stateTopic(roomId), hostSock.topicState());
            guestSock.session().subscribe(stateTopic(roomId), guestSock.topicState());

            // Ready change triggers topic broadcast WITHOUT inviteCode (verified through OutboundPresenceGuard)
            hostSock.session().send("/app/games/caro/" + roomId + "/ready", Map.of("ready", true));
            JsonNode hostTopic = awaitStateMatching(hostSock.topicState(), s -> s.path("playerX").path("ready").asBoolean());
            JsonNode guestTopic = awaitStateMatching(guestSock.topicState(), s -> s.path("playerX").path("ready").asBoolean());
            assertThat(hostTopic.path("inviteCode").isNull()).isTrue();
            assertThat(guestTopic.path("inviteCode").isNull()).isTrue();

            // Intruder received nothing on subscribed topics or user queue
            assertThat(intruderSock.topicState().poll(250)).isNull();
            assertThat(intruderSock.topicChat().poll(250)).isNull();
            assertThat(intruderSock.userGame().poll(250)).isNull();

            // Guest leaves WITHOUT unsubscribing -> must NOT receive further topic updates
            guestSock.session().send("/app/games/caro/" + roomId + "/leave", Map.of());
            awaitStateMatching(hostSock.topicState(), s -> s.path("playerO").isNull());
            hostSock.session().send("/app/games/caro/" + roomId + "/ready", Map.of("ready", true));
            awaitStateMatching(hostSock.topicState(), s -> s.path("playerX").path("ready").asBoolean());
            assertThat(guestSock.topicState().poll(250)).isNull();
        } finally {
            CaroRoomRegistry.CaroRoom room = caroRoomRegistry.getRoom(roomId);
            if (room != null) caroRoomRegistry.closeRoom(room);
        }
    }

    @Test
    void fullTwoPlayerMatchWinRematchAndTableChatFlowOverStomp() throws Exception {
        UserEntity alice = user("Alice", "avatar-a");
        UserEntity bob = user("Bob", "avatar-b");

        CreateCaroRoomRequest req = new CreateCaroRoomRequest();
        req.setName("Friendly Match");
        req.setVisibility("PUBLIC");
        req.setRule("FREE_FIVE");
        req.setTurnSeconds(30);
        CaroRoomSummaryResponse created = caroGameService.createRoom(req, alice.getId());
        UUID roomId = created.id();

        try {
            ConnectedGameSocket aliceSock = connect(alice);
            ConnectedGameSocket bobSock = connect(bob);

            aliceSock.session().send("/app/games/caro/" + roomId + "/join", Map.of());
            awaitType(aliceSock.userGame(), "CARO_STATE");
            awaitType(aliceSock.userGame(), "CARO_CHAT_HISTORY");

            bobSock.session().send("/app/games/caro/" + roomId + "/join", Map.of());
            awaitType(bobSock.userGame(), "CARO_STATE");
            awaitType(bobSock.userGame(), "CARO_CHAT_HISTORY");

            aliceSock.session().subscribe(stateTopic(roomId), aliceSock.topicState());
            aliceSock.session().subscribe(chatTopic(roomId), aliceSock.topicChat());
            bobSock.session().subscribe(stateTopic(roomId), bobSock.topicState());
            bobSock.session().subscribe(chatTopic(roomId), bobSock.topicChat());

            // Both ready -> PLAYING with X's turn
            aliceSock.session().send("/app/games/caro/" + roomId + "/ready", Map.of("ready", true));
            bobSock.session().send("/app/games/caro/" + roomId + "/ready", Map.of("ready", true));

            JsonNode started = awaitStateMatching(aliceSock.topicState(),
                    s -> "PLAYING".equals(s.path("status").asText()));
            assertThat(started.path("currentTurn").asText()).isEqualTo("X");
            awaitStateMatching(bobSock.topicState(), s -> "PLAYING".equals(s.path("status").asText()));

            // Play 5 in a row for X at row 5, cols 3..7
            for (int i = 0; i < 4; i++) {
                aliceSock.session().send("/app/games/caro/" + roomId + "/move",
                        Map.of("row", 5, "col", 3 + i, "clientActionId", UUID.randomUUID().toString()));
                int expectedMovesAfterX = i * 2 + 1;
                awaitStateMatching(bobSock.topicState(), s -> s.path("moveCount").asInt() == expectedMovesAfterX);

                bobSock.session().send("/app/games/caro/" + roomId + "/move",
                        Map.of("row", 6, "col", 3 + i, "clientActionId", UUID.randomUUID().toString()));
                int expectedMovesAfterO = i * 2 + 2;
                awaitStateMatching(aliceSock.topicState(), s -> s.path("moveCount").asInt() == expectedMovesAfterO);
            }

            aliceSock.session().send("/app/games/caro/" + roomId + "/move",
                    Map.of("row", 5, "col", 7, "clientActionId", UUID.randomUUID().toString()));
            JsonNode finished = awaitStateMatching(bobSock.topicState(),
                    s -> "FINISHED".equals(s.path("status").asText()));
            assertThat(finished.path("winner").asText()).isEqualTo("X");
            assertThat(finished.path("scoreX").asInt()).isEqualTo(1);
            assertThat(finished.path("winningLine")).hasSize(5);

            // Both rematch -> new match starts with O's turn
            aliceSock.session().send("/app/games/caro/" + roomId + "/rematch", Map.of());
            bobSock.session().send("/app/games/caro/" + roomId + "/rematch", Map.of());
            JsonNode rematched = awaitStateMatching(aliceSock.topicState(),
                    s -> "PLAYING".equals(s.path("status").asText()) && s.path("moveCount").asInt() == 0);
            assertThat(rematched.path("currentTurn").asText()).isEqualTo("O");

            // Table chat: broadcast + personal ack + dedup
            UUID chatId = UUID.randomUUID();
            aliceSock.session().send("/app/games/caro/" + roomId + "/chat",
                    Map.of("clientMessageId", chatId.toString(), "content", "GG ván hay!"));
            JsonNode ack = awaitType(aliceSock.userGame(), "CARO_CHAT_MESSAGE");
            assertThat(ack.path("message").path("content").asText()).isEqualTo("GG ván hay!");
            JsonNode topicAlice = awaitType(aliceSock.topicChat(), "CARO_CHAT_MESSAGE");
            JsonNode topicBob = awaitType(bobSock.topicChat(), "CARO_CHAT_MESSAGE");
            assertThat(topicAlice.path("message").path("id")).isEqualTo(ack.path("message").path("id"));
            assertThat(topicBob.path("message").path("id")).isEqualTo(ack.path("message").path("id"));

            // Duplicate chatId -> user ack only, no second broadcast
            aliceSock.session().send("/app/games/caro/" + roomId + "/chat",
                    Map.of("clientMessageId", chatId.toString(), "content", "GG ván hay!"));
            assertThat(awaitType(aliceSock.userGame(), "CARO_CHAT_MESSAGE").path("message").path("id"))
                    .isEqualTo(ack.path("message").path("id"));
            assertThat(bobSock.topicChat().poll(250)).isNull();
        } finally {
            CaroRoomRegistry.CaroRoom room = caroRoomRegistry.getRoom(roomId);
            if (room != null) caroRoomRegistry.closeRoom(room);
        }
    }

    private ConnectedGameSocket connect(UserEntity user) throws Exception {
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
                    public void handleException(StompSession s, StompCommand cmd, StompHeaders h, byte[] p, Throwable ex) {
                    }
                }).get(TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        sessions.add(session);
        ConnectedGameSocket socket = new ConnectedGameSocket(
                session, new FrameCollector(), new FrameCollector(), new FrameCollector());
        session.subscribe("/user/queue/game", socket.userGame());
        return socket;
    }

    private UserEntity user(String displayName, String avatarKey) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(displayName.toLowerCase() + "-" + UUID.randomUUID() + "@example.test");
        user.setDisplayName(displayName);
        user.setAvatarKey(avatarKey);
        users.put(user.getId(), user);
        return user;
    }

    private static String stateTopic(UUID roomId) {
        return "/topic/games/caro/" + roomId + "/state";
    }

    private static String chatTopic(UUID roomId) {
        return "/topic/games/caro/" + roomId + "/chat";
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

    private static JsonNode awaitStateMatching(FrameCollector frames, Predicate<JsonNode> condition) throws Exception {
        long deadline = System.nanoTime() + TIMEOUT.toNanos();
        while (true) {
            long remaining = deadline - System.nanoTime();
            assertThat(remaining).as("STOMP CARO_STATE matching within %s", TIMEOUT).isPositive();
            JsonNode frame = frames.next(Duration.ofNanos(remaining));
            if ("CARO_STATE".equals(frame.path("type").asText()) && condition.test(frame)) return frame;
        }
    }

    private record ConnectedGameSocket(
            StompSession session,
            FrameCollector userGame,
            FrameCollector topicState,
            FrameCollector topicChat
    ) {}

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
    @ComponentScan(basePackageClasses = {PresenceRegistry.class, CaroRoomRegistry.class})
    @Import({WebSocketConfig.class, SecurityConfig.class, JwtTokenProvider.class})
    static class TestApplication {}
}
