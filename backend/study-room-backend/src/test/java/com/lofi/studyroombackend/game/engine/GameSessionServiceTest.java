package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRulesEngine;
import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameErrorEvent;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
import com.lofi.studyroombackend.game.engine.dto.GameStateEvent;
import com.lofi.studyroombackend.game.games.BattleshipGameEngine;
import com.lofi.studyroombackend.game.games.BullsAndCowsGameEngine;
import com.lofi.studyroombackend.game.games.CheckersGameEngine;
import com.lofi.studyroombackend.game.games.ConnectFourGameEngine;
import com.lofi.studyroombackend.game.games.DotsAndBoxesGameEngine;
import com.lofi.studyroombackend.game.games.GomokuGameEngine;
import com.lofi.studyroombackend.game.games.HexGameEngine;
import com.lofi.studyroombackend.game.games.MancalaGameEngine;
import com.lofi.studyroombackend.game.games.MathDuelGameEngine;
import com.lofi.studyroombackend.game.games.MemoryMatchGameEngine;
import com.lofi.studyroombackend.game.games.MonopolyGameEngine;
import com.lofi.studyroombackend.game.games.NumberRaceGameEngine;
import com.lofi.studyroombackend.game.games.ReactionBattleGameEngine;
import com.lofi.studyroombackend.game.games.ReversiGameEngine;
import com.lofi.studyroombackend.game.games.SoloArenaGameEngine;
import com.lofi.studyroombackend.game.games.UltimateTttGameEngine;
import com.lofi.studyroombackend.game.games.WordDuelGameEngine;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.realtime.StompSecurityInterceptor;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GameSessionServiceTest {
    private static final String SECRET = "game-session-test-secret-at-least-32-bytes";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private MutableClock clock;
    private GameRoomRegistry registry;
    private GameEngineCatalog catalog;
    private UserRepository userRepository;
    private StompSecurityInterceptor security;
    private SimpMessagingTemplate messaging;
    private FakeTaskScheduler scheduler;
    private GameSessionService service;
    private JwtTokenProvider jwt;
    private Map<UUID, UserEntity> users;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-09T02:00:00Z"));
        registry = new GameRoomRegistry(clock);
        catalog = new GameEngineCatalog(List.of(
                new GomokuGameEngine(new CaroRulesEngine()),
                new BattleshipGameEngine(),
                new NumberRaceGameEngine(),
                new ConnectFourGameEngine(),
                new DotsAndBoxesGameEngine(),
                new MemoryMatchGameEngine(),
                new ReactionBattleGameEngine(),
                new MathDuelGameEngine(),
                new ReversiGameEngine(),
                new BullsAndCowsGameEngine(),
                new MancalaGameEngine(),
                new UltimateTttGameEngine(),
                new CheckersGameEngine(),
                new HexGameEngine(),
                new WordDuelGameEngine(),
                new MonopolyGameEngine(),
                new SoloArenaGameEngine()
        ));
        userRepository = mock(UserRepository.class);
        users = new HashMap<>();
        when(userRepository.findById(any(UUID.class)))
                .thenAnswer(call -> Optional.ofNullable(users.get(call.getArgument(0))));

        jwt = new JwtTokenProvider(SECRET, 30, 7);
        security = new StompSecurityInterceptor(jwt, new PresenceRegistry(), null);
        messaging = mock(SimpMessagingTemplate.class);
        scheduler = new FakeTaskScheduler();
        ObjectProvider<TaskScheduler> schedulerProvider = mock(ObjectProvider.class);
        when(schedulerProvider.getIfAvailable()).thenReturn(scheduler);

        service = new GameSessionService(registry, catalog, userRepository, security, messaging, schedulerProvider);
    }

    private UserEntity createUser(String displayName) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(displayName.toLowerCase() + "-" + UUID.randomUUID() + "@example.test");
        user.setDisplayName(displayName);
        user.setAvatarKey("avatar-1");
        users.put(user.getId(), user);
        return user;
    }

    private void authenticateSession(String sessionId, UserEntity user) {
        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.CONNECT);
        headers.setSessionId(sessionId);
        headers.setSessionAttributes(new HashMap<>());
        headers.setNativeHeader("Authorization", "Bearer " + jwt.generateAccessToken(user));
        headers.setLeaveMutable(true);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
        security.preSend(msg, null);
    }

    private static CreateGameRoomRequest roomReq(String gameType, String name, String visibility) {
        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType(gameType);
        req.setName(name);
        req.setVisibility(visibility);
        return req;
    }

    private List<Object> capturedUserEvents(UserEntity user, String sessionId) {
        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(messaging, atLeast(0)).convertAndSendToUser(
                eq(user.getId().toString()),
                eq("/queue/game"),
                captor.capture(),
                argThat((Map<String, Object> h) -> sessionId.equals(h.get(SimpMessageHeaderAccessor.SESSION_ID_HEADER)))
        );
        return captor.getAllValues();
    }

    private void disconnectSession(String sessionId, UserEntity user) {
        SessionDisconnectEvent event = new SessionDisconnectEvent(
                this,
                MessageBuilder.withPayload(new byte[0]).build(),
                sessionId,
                CloseStatus.NORMAL,
                () -> user.getId().toString()
        );
        service.onDisconnect(event);
    }

    @Test
    void catalogListsAllFifteenGamesAndLobbyFiltersByGameType() {
        assertThat(service.listCatalog()).hasSize(17);
        UserEntity host = createUser("Host");

        GameRoomSummaryResponse c4 = service.createRoom(roomReq("connect-four", "C4 Room", "PUBLIC"), host.getId());
        GameRoomSummaryResponse rev = service.createRoom(roomReq("reversi", "Reversi Room", "PUBLIC"), host.getId());

        assertThat(service.listPublicRooms(null, host.getId())).hasSize(2);
        assertThat(service.listPublicRooms("connect-four", host.getId()))
                .extracting(GameRoomSummaryResponse::id)
                .containsExactly(c4.id());
        assertThat(service.listPublicRooms("reversi", host.getId()))
                .extracting(GameRoomSummaryResponse::id)
                .containsExactly(rev.id());
    }

    @Test
    void hiddenStateGamesDispatchPerViewerProjectionsWithoutBroadcastingToTopic() {
        UserEntity p1 = createUser("Alice");
        UserEntity p2 = createUser("Bob");
        GameRoomSummaryResponse room = service.createRoom(roomReq("bulls-and-cows", "Secret Match", "PUBLIC"), p1.getId());

        authenticateSession("s1", p1);
        authenticateSession("s2", p2);
        service.join("s1", p1.getId(), room.id(), null);
        service.join("s2", p2.getId(), room.id(), null);
        service.setReady("s1", p1.getId(), room.id(), true);
        service.setReady("s2", p2.getId(), room.id(), true);

        service.applyAction("s1", p1.getId(), room.id(), "SET_SECRET", MAPPER.valueToTree(Map.of("code", "1234")), UUID.randomUUID());
        service.applyAction("s2", p2.getId(), room.id(), "SET_SECRET", MAPPER.valueToTree(Map.of("code", "5678")), UUID.randomUUID());

        // Must never broadcast GAME_STATE to /topic/games/{id}/state for hiddenState games
        verify(messaging, never()).convertAndSend(eq("/topic/games/" + room.id() + "/state"), any(Object.class));

        List<GameStateEvent> p1States = capturedUserEvents(p1, "s1").stream()
                .filter(GameStateEvent.class::isInstance)
                .map(GameStateEvent.class::cast)
                .toList();
        List<GameStateEvent> p2States = capturedUserEvents(p2, "s2").stream()
                .filter(GameStateEvent.class::isInstance)
                .map(GameStateEvent.class::cast)
                .toList();

        GameStateEvent p1Latest = p1States.getLast();
        GameStateEvent p2Latest = p2States.getLast();
        assertThat(p1Latest.state().get("mySecret")).isEqualTo("1234");
        assertThat(p1Latest.state().get("secretP2")).isNull();
        assertThat(p2Latest.state().get("mySecret")).isEqualTo("5678");
        assertThat(p2Latest.state().get("secretP1")).isNull();
    }

    @Test
    void wordDuelHiddenStateIsolationNeverBroadcastsLettersToTopicOrOpponent() {
        UserEntity p1 = createUser("Alice");
        UserEntity p2 = createUser("Bob");
        GameRoomSummaryResponse room = service.createRoom(roomReq("word-duel", "Wordle Duel", "PUBLIC"), p1.getId());

        authenticateSession("w1", p1);
        authenticateSession("w2", p2);
        service.join("w1", p1.getId(), room.id(), null);
        service.join("w2", p2.getId(), room.id(), null);
        service.setReady("w1", p1.getId(), room.id(), true);
        service.setReady("w2", p2.getId(), room.id(), true);

        service.applyAction("w1", p1.getId(), room.id(), "GUESS", MAPPER.valueToTree(Map.of("word", "FOCUS")), UUID.randomUUID());

        verify(messaging, never()).convertAndSend(eq("/topic/games/" + room.id() + "/state"), any(Object.class));

        GameStateEvent p1Latest = capturedUserEvents(p1, "w1").stream()
                .filter(GameStateEvent.class::isInstance)
                .map(GameStateEvent.class::cast)
                .toList().getLast();
        GameStateEvent p2Latest = capturedUserEvents(p2, "w2").stream()
                .filter(GameStateEvent.class::isInstance)
                .map(GameStateEvent.class::cast)
                .toList().getLast();

        assertThat((List<?>) p1Latest.state().get("myGuesses")).hasSize(1);
        assertThat((List<?>) p2Latest.state().get("myGuesses")).isEmpty();
        assertThat((List<?>) p2Latest.state().get("oppPatterns")).hasSize(1);
        assertThat(p2Latest.state().get("revealedWord")).isNull();
    }

    @Test
    void invalidActionDoesNotPoisonDedupAndDoubleDisconnectCleansUpAndMigratesHost() {
        UserEntity alice = createUser("Alice");
        UserEntity bob = createUser("Bob");
        UserEntity spec = createUser("Spectator");

        GameRoomSummaryResponse priv = service.createRoom(roomReq("connect-four", "Priv C4", "PRIVATE"), alice.getId());
        authenticateSession("sa", alice);
        authenticateSession("sb", bob);
        authenticateSession("ss", spec);
        service.join("sa", alice.getId(), priv.id(), priv.inviteCode());
        service.join("sb", bob.getId(), priv.id(), priv.inviteCode());
        service.join("ss", spec.getId(), priv.id(), priv.inviteCode());
        service.setReady("sa", alice.getId(), priv.id(), true);
        service.setReady("sb", bob.getId(), priv.id(), true);

        // Wrong column with reusable actionId must NOT poison dedup
        UUID actionId = UUID.randomUUID();
        service.applyAction("sa", alice.getId(), priv.id(), "DROP", MAPPER.valueToTree(Map.of("col", 99)), actionId);
        assertThat(capturedUserEvents(alice, "sa"))
                .filteredOn(GameErrorEvent.class::isInstance)
                .map(e -> ((GameErrorEvent) e).code())
                .contains("OUT_OF_BOUNDS");

        service.applyAction("sa", alice.getId(), priv.id(), "DROP", MAPPER.valueToTree(Map.of("col", 3)), actionId);
        GameRoomRegistry.GameRoom live = registry.getRoom(priv.id());
        assertThat(live.status()).isEqualTo(GameRoomStatus.PLAYING);

        // Both disconnect -> after 15s forfeit fires, cleans seats, migrates host to spectator with invite code
        disconnectSession("sa", alice);
        disconnectSession("sb", bob);
        clock.advance(Duration.ofSeconds(16));
        scheduler.runDueTasks(clock.instant());

        assertThat(live.status()).isEqualTo(GameRoomStatus.FINISHED);
        assertThat(live.winReason()).isEqualTo(GameWinReason.FORFEIT_DISCONNECT);
        assertThat(live.player1()).isNull();
        assertThat(live.player2()).isNull();
        assertThat(live.hostUserId()).isEqualTo(spec.getId());
        assertThat(capturedUserEvents(spec, "ss"))
                .filteredOn(GameStateEvent.class::isInstance)
                .map(e -> ((GameStateEvent) e).inviteCode())
                .contains(priv.inviteCode());

        // Spectator disconnects -> room pruned after idle expiry
        disconnectSession("ss", spec);
        clock.advance(GameRoomRegistry.IDLE_EXPIRY.plusSeconds(1));
        registry.pruneIdleRooms();
        assertThat(registry.getRoom(priv.id())).isNull();
    }

    @Test
    void fourPlayerMonopolyStartsWithThreeSeatedAndContinuesAfterOneResigns() {
        UserEntity p1 = createUser("An");
        UserEntity p2 = createUser("Binh");
        UserEntity p3 = createUser("Chi");

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("monopoly");
        req.setName("Cờ Tỷ Phú 4 người");
        req.setVisibility("PUBLIC");
        req.setTurnSeconds(45);
        req.setConfig(Map.of("maxRounds", 40, "maxPlayers", 4));

        GameRoomSummaryResponse room = service.createRoom(req, p1.getId());
        assertThat(room.maxPlayers()).isEqualTo(4);
        assertThat(room.seats()).containsKeys("P1", "P2", "P3", "P4");

        authenticateSession("s1", p1);
        authenticateSession("s2", p2);
        authenticateSession("s3", p3);

        service.join("s1", p1.getId(), room.id(), null);
        service.join("s2", p2.getId(), room.id(), null);
        service.join("s3", p3.getId(), room.id(), null);

        GameRoomRegistry.GameRoom live = registry.getRoom(room.id());
        assertThat(live.occupiedSlots()).containsExactly(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3);

        service.setReady("s1", p1.getId(), room.id(), true);
        service.setReady("s2", p2.getId(), room.id(), true);
        assertThat(live.status()).isEqualTo(GameRoomStatus.WAITING);

        service.setReady("s3", p3.getId(), room.id(), true);
        assertThat(live.status()).isEqualTo(GameRoomStatus.PLAYING);

        // P2 resigns -> match continues between P1 and P3
        service.resign("s2", p2.getId(), room.id());
        assertThat(live.status()).isEqualTo(GameRoomStatus.PLAYING);

        // P3 resigns -> P1 wins as sole survivor
        service.resign("s3", p3.getId(), room.id());
        assertThat(live.status()).isEqualTo(GameRoomStatus.FINISHED);
        assertThat(live.winner()).isEqualTo(PlayerSlot.P1);
    }

    private static final class MutableClock extends Clock {
        private Instant instant;
        MutableClock(Instant instant) { this.instant = instant; }
        void advance(Duration d) { this.instant = this.instant.plus(d); }
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return instant; }
    }

    private static final class FakeTaskScheduler implements TaskScheduler {
        private record ScheduledTask(Runnable task, Instant runAt, FakeFuture future) {}
        private final List<ScheduledTask> tasks = new ArrayList<>();

        void runDueTasks(Instant now) {
            for (ScheduledTask entry : List.copyOf(tasks)) {
                if (!entry.future().isCancelled() && !entry.future().isDone() && !entry.runAt().isAfter(now)) {
                    entry.future().markDone();
                    entry.task().run();
                }
            }
        }

        @Override public ScheduledFuture<?> schedule(Runnable task, Instant startTime) {
            FakeFuture f = new FakeFuture();
            tasks.add(new ScheduledTask(task, startTime, f));
            return f;
        }
        @Override public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Duration period) { return new FakeFuture(); }
        @Override public ScheduledFuture<?> schedule(Runnable task, org.springframework.scheduling.Trigger trigger) { throw new UnsupportedOperationException(); }
        @Override public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Instant startTime, Duration period) { throw new UnsupportedOperationException(); }
        @Override public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Instant startTime, Duration delay) { throw new UnsupportedOperationException(); }
        @Override public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Duration delay) { throw new UnsupportedOperationException(); }
    }

    private static final class FakeFuture implements ScheduledFuture<Object> {
        private boolean cancelled;
        private boolean done;
        void markDone() { this.done = true; }
        @Override public long getDelay(TimeUnit unit) { return 0; }
        @Override public int compareTo(java.util.concurrent.Delayed o) { return 0; }
        @Override public boolean cancel(boolean mayInterruptIfRunning) { cancelled = true; return true; }
        @Override public boolean isCancelled() { return cancelled; }
        @Override public boolean isDone() { return done || cancelled; }
        @Override public Object get() { return null; }
        @Override public Object get(long timeout, TimeUnit unit) { return null; }
    }
}
