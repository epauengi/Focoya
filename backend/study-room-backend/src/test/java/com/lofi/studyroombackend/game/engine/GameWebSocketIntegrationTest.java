package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.config.WebSocketConfig;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRoomRegistry;
import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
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
        classes = GameWebSocketIntegrationTest.TestApplication.class,
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "cors.allowed-origin=http://localhost:5174",
                "jwt.secret=game-engine-ws-test-secret-at-least-32-bytes",
                "jwt.access-token-minutes=30",
                "jwt.refresh-token-days=7"
        })
class GameWebSocketIntegrationTest {
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private static final String ALLOWED_ORIGIN = "http://localhost:5174";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private GameSessionService sessionService;

    @Autowired
    private GameRoomRegistry gameRoomRegistry;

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
    void hiddenStateIsolationOverStompForBullsAndCowsAndBlocksUnjoinedActions() throws Exception {
        UserEntity p1 = user("Alice");
        UserEntity p2 = user("Bob");
        UserEntity intruder = user("Intruder");

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("bulls-and-cows");
        req.setName("Secret Duel");
        req.setVisibility("PRIVATE");
        GameRoomSummaryResponse created = sessionService.createRoom(req, p1.getId());
        UUID roomId = created.id();

        try {
            // Unjoined intruder cannot subscribe or send actions
            ConnectedSocket intruderSock = connect(intruder);
            intruderSock.session().subscribe(stateTopic(roomId), intruderSock.topicState());
            intruderSock.session().send("/app/games/" + roomId + "/action",
                    Map.of("actionType", "AUTO_SECRET", "payload", Map.of(), "clientActionId", UUID.randomUUID().toString()));

            ConnectedSocket s1 = connect(p1);
            ConnectedSocket s2 = connect(p2);

            s1.session().send("/app/games/" + roomId + "/join", Map.of());
            awaitStateMatching(s1.userGame(), n -> n.path("player1").path("userId").asText().equals(p1.getId().toString()));
            awaitType(s1.userGame(), "GAME_CHAT_HISTORY");

            s2.session().send("/app/games/" + roomId + "/join", Map.of("inviteCode", created.inviteCode()));
            awaitStateMatching(s2.userGame(), n -> n.path("player2").path("userId").asText().equals(p2.getId().toString()));
            awaitType(s2.userGame(), "GAME_CHAT_HISTORY");

            s1.session().subscribe(stateTopic(roomId), s1.topicState());
            s2.session().subscribe(stateTopic(roomId), s2.topicState());

            s1.session().send("/app/games/" + roomId + "/ready", Map.of("ready", true));
            s2.session().send("/app/games/" + roomId + "/ready", Map.of("ready", true));
            awaitStateMatching(s1.userGame(), n -> "PLAYING".equals(n.path("status").asText()));
            awaitStateMatching(s2.userGame(), n -> "PLAYING".equals(n.path("status").asText()));

            s1.session().send("/app/games/" + roomId + "/action", Map.of(
                    "actionType", "SET_SECRET",
                    "payload", Map.of("code", "1234"),
                    "clientActionId", UUID.randomUUID().toString()
            ));
            s2.session().send("/app/games/" + roomId + "/action", Map.of(
                    "actionType", "SET_SECRET",
                    "payload", Map.of("code", "5678"),
                    "clientActionId", UUID.randomUUID().toString()
            ));

            JsonNode p1Guessing = awaitStateMatching(s1.userGame(), n -> "GUESSING".equals(n.path("state").path("phase").asText()));
            JsonNode p2Guessing = awaitStateMatching(s2.userGame(), n -> "GUESSING".equals(n.path("state").path("phase").asText()));
            assertThat(p1Guessing.path("state").path("mySecret").asText()).isEqualTo("1234");
            assertThat(p1Guessing.path("state").path("secretP2").isNull()).isTrue();
            assertThat(p2Guessing.path("state").path("mySecret").asText()).isEqualTo("5678");
            assertThat(p2Guessing.path("state").path("secretP1").isNull()).isTrue();

            // Topic state must receive NOTHING for hidden-state games
            assertThat(s1.topicState().poll(250)).isNull();
            assertThat(s2.topicState().poll(250)).isNull();
            assertThat(intruderSock.topicState().poll(250)).isNull();
        } finally {
            GameRoomRegistry.GameRoom room = gameRoomRegistry.getRoom(roomId);
            if (room != null) gameRoomRegistry.closeRoom(room);
        }
    }

    @Test
    void connectFourFullMatchAndRematchOverStomp() throws Exception {
        UserEntity p1 = user("Alice");
        UserEntity p2 = user("Bob");

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("connect-four");
        req.setName("C4 Arena");
        req.setVisibility("PUBLIC");
        GameRoomSummaryResponse created = sessionService.createRoom(req, p1.getId());
        UUID roomId = created.id();

        try {
            ConnectedSocket s1 = connect(p1);
            ConnectedSocket s2 = connect(p2);

            s1.session().send("/app/games/" + roomId + "/join", Map.of());
            awaitType(s1.userGame(), "GAME_STATE");
            awaitType(s1.userGame(), "GAME_CHAT_HISTORY");

            s2.session().send("/app/games/" + roomId + "/join", Map.of());
            awaitType(s2.userGame(), "GAME_STATE");
            awaitType(s2.userGame(), "GAME_CHAT_HISTORY");

            s1.session().subscribe(stateTopic(roomId), s1.topicState());
            s2.session().subscribe(stateTopic(roomId), s2.topicState());

            s1.session().send("/app/games/" + roomId + "/ready", Map.of("ready", true));
            s2.session().send("/app/games/" + roomId + "/ready", Map.of("ready", true));
            awaitStateMatching(s1.topicState(), n -> "PLAYING".equals(n.path("status").asText()));
            awaitStateMatching(s2.topicState(), n -> "PLAYING".equals(n.path("status").asText()));

            for (int col = 0; col < 3; col++) {
                s1.session().send("/app/games/" + roomId + "/action", Map.of(
                        "actionType", "DROP",
                        "payload", Map.of("col", col),
                        "clientActionId", UUID.randomUUID().toString()
                ));
                int moveAfterP1 = col * 2 + 1;
                awaitStateMatching(s2.topicState(), n -> n.path("state").path("moveCount").asInt() == moveAfterP1);

                s2.session().send("/app/games/" + roomId + "/action", Map.of(
                        "actionType", "DROP",
                        "payload", Map.of("col", col),
                        "clientActionId", UUID.randomUUID().toString()
                ));
                int moveAfterP2 = col * 2 + 2;
                awaitStateMatching(s1.topicState(), n -> n.path("state").path("moveCount").asInt() == moveAfterP2);
            }

            s1.session().send("/app/games/" + roomId + "/action", Map.of(
                    "actionType", "DROP",
                    "payload", Map.of("col", 3),
                    "clientActionId", UUID.randomUUID().toString()
            ));
            JsonNode finished = awaitStateMatching(s2.topicState(), n -> "FINISHED".equals(n.path("status").asText()));
            assertThat(finished.path("winner").asText()).isEqualTo("P1");
            assertThat(finished.path("scoreP1").asInt()).isEqualTo(1);
            assertThat(finished.path("state").path("winningLine")).hasSize(4);

            // Rematch starts next game with P2 going first
            s1.session().send("/app/games/" + roomId + "/rematch", Map.of());
            s2.session().send("/app/games/" + roomId + "/rematch", Map.of());
            JsonNode rematched = awaitStateMatching(s1.topicState(),
                    n -> "PLAYING".equals(n.path("status").asText()) && n.path("state").path("moveCount").asInt() == 0);
            assertThat(rematched.path("currentTurn").asText()).isEqualTo("P2");
        } finally {
            GameRoomRegistry.GameRoom room = gameRoomRegistry.getRoom(roomId);
            if (room != null) gameRoomRegistry.closeRoom(room);
        }
    }

    @Test
    void joinedHostCanAddUpdateAndRemoveBotOverStompWhileIntruderIsBlocked() throws Exception {
        UserEntity host = user("Host");
        UserEntity intruder = user("Intruder");

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("gomoku");
        req.setName("Bot STOMP Test");
        req.setVisibility("PUBLIC");
        GameRoomSummaryResponse created = sessionService.createRoom(req, host.getId());
        UUID roomId = created.id();

        try {
            ConnectedSocket hostSock = connect(host);
            ConnectedSocket intruderSock = connect(intruder);

            hostSock.session().send("/app/games/" + roomId + "/join", Map.of());
            awaitType(hostSock.userGame(), "GAME_STATE");
            awaitType(hostSock.userGame(), "GAME_CHAT_HISTORY");
            hostSock.session().subscribe(stateTopic(roomId), hostSock.topicState());

            // Unjoined intruder attempting bot/add must be blocked (room remains without bot)
            intruderSock.session().send("/app/games/" + roomId + "/bot/add",
                    Map.of("slot", "P2", "difficulty", "HARD"));

            // Joined host adds bot over STOMP
            hostSock.session().send("/app/games/" + roomId + "/bot/add",
                    Map.of("slot", "P2", "difficulty", "MEDIUM"));
            JsonNode botAdded = awaitStateMatching(hostSock.topicState(),
                    n -> n.path("seats").path("P2").path("bot").asBoolean());
            assertThat(botAdded.path("seats").path("P2").path("botDifficulty").asText()).isEqualTo("MEDIUM");

            // Host updates bot difficulty over STOMP
            hostSock.session().send("/app/games/" + roomId + "/bot/add",
                    Map.of("slot", "P2", "difficulty", "HARD"));
            JsonNode botUpdated = awaitStateMatching(hostSock.topicState(),
                    n -> "HARD".equals(n.path("seats").path("P2").path("botDifficulty").asText()));
            assertThat(botUpdated.path("seats").path("P2").path("bot").asBoolean()).isTrue();

            // Host removes bot over STOMP
            hostSock.session().send("/app/games/" + roomId + "/bot/remove",
                    Map.of("slot", "P2"));
            JsonNode botRemoved = awaitStateMatching(hostSock.topicState(),
                    n -> n.path("seats").path("P2").isNull());
            assertThat(botRemoved.path("seats").path("P2").isNull()).isTrue();
        } finally {
            GameRoomRegistry.GameRoom room = gameRoomRegistry.getRoom(roomId);
            if (room != null) gameRoomRegistry.closeRoom(room);
        }
    }

    private ConnectedSocket connect(UserEntity user) throws Exception {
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
                    public void handleException(StompSession s, StompCommand cmd, StompHeaders h, byte[] p, Throwable ex) {}
                }).get(TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        sessions.add(session);
        ConnectedSocket socket = new ConnectedSocket(session, new FrameCollector(), new FrameCollector());
        session.subscribe("/user/queue/game", socket.userGame());
        return socket;
    }

    private UserEntity user(String name) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(name.toLowerCase() + "-" + UUID.randomUUID() + "@example.test");
        user.setDisplayName(name);
        user.setAvatarKey("avatar-1");
        users.put(user.getId(), user);
        return user;
    }

    private static String stateTopic(UUID roomId) {
        return "/topic/games/" + roomId + "/state";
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
            assertThat(remaining).as("STOMP GAME_STATE matching within %s", TIMEOUT).isPositive();
            JsonNode frame = frames.next(Duration.ofNanos(remaining));
            if ("GAME_STATE".equals(frame.path("type").asText()) && condition.test(frame)) return frame;
        }
    }

    private record ConnectedSocket(StompSession session, FrameCollector userGame, FrameCollector topicState) {}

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
    @ComponentScan(basePackageClasses = {PresenceRegistry.class, CaroRoomRegistry.class, GameRoomRegistry.class})
    @Import({WebSocketConfig.class, SecurityConfig.class, JwtTokenProvider.class})
    static class TestApplication {}
}
