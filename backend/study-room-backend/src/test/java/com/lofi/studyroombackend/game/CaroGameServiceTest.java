package com.lofi.studyroombackend.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRoomRegistry.CaroRoom;
import com.lofi.studyroombackend.game.dto.CaroChatEvent;
import com.lofi.studyroombackend.game.dto.CaroErrorEvent;
import com.lofi.studyroombackend.game.dto.CaroRoomSummaryResponse;
import com.lofi.studyroombackend.game.dto.CaroStateEvent;
import com.lofi.studyroombackend.game.dto.CreateCaroRoomRequest;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.realtime.StompSecurityInterceptor;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.server.ResponseStatusException;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class CaroGameServiceTest {
    private static final String SECRET = "caro-service-test-secret-at-least-32-bytes";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private MutableClock clock;
    private CaroRoomRegistry registry;
    private CaroRulesEngine rulesEngine;
    private UserRepository userRepository;
    private StompSecurityInterceptor security;
    private SimpMessagingTemplate messaging;
    private FakeTaskScheduler scheduler;
    private CaroGameService service;
    private JwtTokenProvider jwt;
    private Map<UUID, UserEntity> users;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        clock = new MutableClock(Instant.parse("2026-12-09T01:00:00Z"));
        registry = new CaroRoomRegistry(clock);
        rulesEngine = new CaroRulesEngine();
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

        service = new CaroGameService(registry, rulesEngine, userRepository, security, messaging, schedulerProvider);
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

    private static CreateCaroRoomRequest roomRequest(String name, String visibility, String rule, Integer turnSeconds) {
        CreateCaroRoomRequest req = new CreateCaroRoomRequest();
        req.setName(name);
        req.setVisibility(visibility);
        req.setRule(rule);
        req.setTurnSeconds(turnSeconds);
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

    private List<CaroStateEvent> capturedBroadcastStates(UUID roomId) {
        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(messaging, atLeast(0)).convertAndSend(eq("/topic/games/caro/" + roomId + "/state"), captor.capture());
        return captor.getAllValues().stream()
                .filter(CaroStateEvent.class::isInstance)
                .map(CaroStateEvent.class::cast)
                .toList();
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
    void lobbyRestValidationVisibilityAndInviteCodes() {
        UserEntity host = createUser("Host");
        UserEntity guest = createUser("Guest");

        assertThatThrownBy(() -> service.createRoom(roomRequest("   ", "PUBLIC", "VN_BLOCK_TWO_ENDS", 30), host.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThatThrownBy(() -> service.createRoom(roomRequest("Bad Timer", "PUBLIC", "VN_BLOCK_TWO_ENDS", 25), host.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        CaroRoomSummaryResponse pubRoom = service.createRoom(roomRequest("Public Table", "PUBLIC", "FREE_FIVE", 15), host.getId());
        CaroRoomSummaryResponse privRoom = service.createRoom(roomRequest("Private Table", "PRIVATE", "VN_BLOCK_TWO_ENDS", 45), host.getId());
        assertThat(pubRoom.inviteCode()).hasSize(6);
        assertThat(privRoom.inviteCode()).hasSize(6);

        // Max 2 open tables per host
        assertThatThrownBy(() -> service.createRoom(roomRequest("Third Table", "PUBLIC", "FREE_FIVE", 30), host.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        // listPublicRooms excludes PRIVATE and closed rooms
        assertThat(service.listPublicRooms(guest.getId()))
                .extracting(CaroRoomSummaryResponse::id)
                .containsExactly(pubRoom.id());

        registry.closeRoom(registry.getRoom(pubRoom.id()));
        assertThat(service.listPublicRooms(guest.getId())).isEmpty();

        // getRoom: 403 for non-participant on PRIVATE, 200 with code for host
        assertThatThrownBy(() -> service.getRoom(privRoom.id(), guest.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(service.getRoom(privRoom.id(), host.getId()).inviteCode()).isEqualTo(privRoom.inviteCode());

        // joinByInviteCode: case-insensitive, hides inviteCode from non-host, validates format & existence
        CaroRoomSummaryResponse joinedByCode = service.joinByInviteCode("  " + privRoom.inviteCode().toLowerCase() + " ", guest.getId());
        assertThat(joinedByCode.id()).isEqualTo(privRoom.id());
        assertThat(joinedByCode.inviteCode()).isNull();

        assertThatThrownBy(() -> service.joinByInviteCode("BAD", guest.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThatThrownBy(() -> service.joinByInviteCode("ZZZZZZ", guest.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .extracting(e -> ((ResponseStatusException) e).getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void joinSeatAssignmentSpectatorCapAndSeatReadyStartFlow() {
        UserEntity host = createUser("Alice");
        UserEntity p2 = createUser("Bob");
        CaroRoomSummaryResponse room = service.createRoom(roomRequest("Arena", "PUBLIC", "FREE_FIVE", 30), host.getId());

        authenticateSession("s-host", host);
        authenticateSession("s-p2", p2);

        service.join("s-host", host.getId(), room.id(), null);
        service.join("s-p2", p2.getId(), room.id(), null);

        CaroRoom liveRoom = registry.getRoom(room.id());
        assertThat(liveRoom.playerX().userId()).isEqualTo(host.getId());
        assertThat(liveRoom.playerO().userId()).isEqualTo(p2.getId());

        // Add 6 spectators (max)
        for (int i = 1; i <= CaroRoomRegistry.MAX_SPECTATORS; i++) {
            UserEntity spec = createUser("Spec" + i);
            authenticateSession("s-spec-" + i, spec);
            service.join("s-spec-" + i, spec.getId(), room.id(), null);
        }
        assertThat(liveRoom.spectators()).hasSize(6);

        // 7th spectator gets ROOM_FULL error
        UserEntity extra = createUser("Extra");
        authenticateSession("s-extra", extra);
        service.join("s-extra", extra.getId(), room.id(), null);
        assertThat(capturedUserEvents(extra, "s-extra"))
                .filteredOn(CaroErrorEvent.class::isInstance)
                .map(e -> ((CaroErrorEvent) e).code())
                .containsExactly("ROOM_FULL");

        // p2 steps to spectator? Wait: spectator list is full, so p2 stepping down gets SPECTATORS_FULL
        service.changeSeat("s-p2", p2.getId(), room.id(), "SPECTATOR");
        assertThat(capturedUserEvents(p2, "s-p2"))
                .filteredOn(CaroErrorEvent.class::isInstance)
                .map(e -> ((CaroErrorEvent) e).code())
                .contains("SPECTATORS_FULL");

        // Ready toggles and starts match once both are ready
        service.setReady("s-host", host.getId(), room.id(), true);
        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.WAITING);
        service.setReady("s-host", host.getId(), room.id(), false);
        service.setReady("s-p2", p2.getId(), room.id(), true);
        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.WAITING);
        service.setReady("s-host", host.getId(), room.id(), true);

        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.PLAYING);
        assertThat(liveRoom.currentTurn()).isEqualTo(CaroMark.X);
        assertThat(liveRoom.turnDeadlineEpochMs()).isEqualTo(clock.instant().plusSeconds(30).toEpochMilli());
    }

    @Test
    void moveValidationDoesNotPoisonDedupValidMoveDedupReplaysWinAndRematchAlternatesStarter() {
        UserEntity alice = createUser("Alice");
        UserEntity bob = createUser("Bob");
        CaroRoomSummaryResponse room = service.createRoom(roomRequest("Match", "PUBLIC", "FREE_FIVE", 30), alice.getId());

        authenticateSession("s-a", alice);
        authenticateSession("s-b", bob);
        service.join("s-a", alice.getId(), room.id(), null);
        service.join("s-b", bob.getId(), room.id(), null);
        service.setReady("s-a", alice.getId(), room.id(), true);
        service.setReady("s-b", bob.getId(), room.id(), true);

        // Invalid moves: out of bounds, wrong turn, occupied cell with a shared clientActionId must NOT poison dedup
        UUID reusableId = UUID.randomUUID();
        service.makeMove("s-b", bob.getId(), room.id(), 7, 7, reusableId); // NOT_YOUR_TURN
        service.makeMove("s-a", alice.getId(), room.id(), 99, 0, reusableId); // OUT_OF_BOUNDS
        // Now Alice plays valid (7,7) with that exact same reusableId -> must succeed!
        service.makeMove("s-a", alice.getId(), room.id(), 7, 7, reusableId);

        CaroRoom liveRoom = registry.getRoom(room.id());
        assertThat(liveRoom.moveCount()).isEqualTo(1);
        assertThat(liveRoom.board()[7][7]).isEqualTo(CaroMark.X.value());
        assertThat(liveRoom.currentTurn()).isEqualTo(CaroMark.O);

        // Replaying the same valid actionId sends personal replay without making a 2nd move
        int revBeforeReplay = (int) liveRoom.revision();
        service.makeMove("s-a", alice.getId(), room.id(), 7, 7, reusableId);
        assertThat(liveRoom.moveCount()).isEqualTo(1);
        assertThat(liveRoom.revision()).isEqualTo(revBeforeReplay);

        // Bob tries to play occupied cell (7,7) -> CELL_OCCUPIED, turn stays O
        UUID bobCellOccupiedId = UUID.randomUUID();
        service.makeMove("s-b", bob.getId(), room.id(), 7, 7, bobCellOccupiedId);
        assertThat(liveRoom.currentTurn()).isEqualTo(CaroMark.O);
        // Same actionId works when Bob chooses empty cell (8,7)
        service.makeMove("s-b", bob.getId(), room.id(), 8, 7, bobCellOccupiedId);
        assertThat(liveRoom.moveCount()).isEqualTo(2);

        // Play remaining moves for X to win horizontally at row 7: cols 8, 9, 10, 11
        service.makeMove("s-a", alice.getId(), room.id(), 7, 8, UUID.randomUUID());
        service.makeMove("s-b", bob.getId(), room.id(), 8, 8, UUID.randomUUID());
        service.makeMove("s-a", alice.getId(), room.id(), 7, 9, UUID.randomUUID());
        service.makeMove("s-b", bob.getId(), room.id(), 8, 9, UUID.randomUUID());
        service.makeMove("s-a", alice.getId(), room.id(), 7, 10, UUID.randomUUID());
        service.makeMove("s-b", bob.getId(), room.id(), 8, 10, UUID.randomUUID());
        service.makeMove("s-a", alice.getId(), room.id(), 7, 11, UUID.randomUUID());

        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.FINISHED);
        assertThat(liveRoom.winner()).isEqualTo(CaroMark.X);
        assertThat(liveRoom.winReason()).isEqualTo(CaroWinReason.FIVE_IN_ROW);
        assertThat(liveRoom.scoreX()).isEqualTo(1);
        assertThat(liveRoom.winningLine()).hasSize(5);

        // Rematch requires both players and alternates startingMark to O
        service.requestRematch("s-a", alice.getId(), room.id());
        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.FINISHED);
        service.requestRematch("s-b", bob.getId(), room.id());
        assertThat(liveRoom.status()).isEqualTo(CaroGameStatus.PLAYING);
        assertThat(liveRoom.startingMark()).isEqualTo(CaroMark.O);
        assertThat(liveRoom.currentTurn()).isEqualTo(CaroMark.O);
        assertThat(liveRoom.moveCount()).isZero();
    }

    @Test
    void turnTimeoutResignAndDoubleDisconnectCleanupWithHostMigrationAndPruning() {
        UserEntity alice = createUser("Alice");
        UserEntity bob = createUser("Bob");
        UserEntity spec = createUser("Spectator");

        CaroRoomSummaryResponse pub = service.createRoom(roomRequest("TimeoutRoom", "PUBLIC", "FREE_FIVE", 15), alice.getId());
        authenticateSession("s-a1", alice);
        authenticateSession("s-b1", bob);
        service.join("s-a1", alice.getId(), pub.id(), null);
        service.join("s-b1", bob.getId(), pub.id(), null);
        service.setReady("s-a1", alice.getId(), pub.id(), true);
        service.setReady("s-b1", bob.getId(), pub.id(), true);

        // Turn timeout awards win to O
        clock.advance(Duration.ofSeconds(16));
        scheduler.runDueTasks(clock.instant());
        CaroRoom pubLive = registry.getRoom(pub.id());
        assertThat(pubLive.status()).isEqualTo(CaroGameStatus.FINISHED);
        assertThat(pubLive.winner()).isEqualTo(CaroMark.O);
        assertThat(pubLive.winReason()).isEqualTo(CaroWinReason.TIMEOUT);
        assertThat(pubLive.scoreO()).isEqualTo(1);

        // Start rematch -> resign awards win to opponent
        service.requestRematch("s-a1", alice.getId(), pub.id());
        service.requestRematch("s-b1", bob.getId(), pub.id());
        service.resign("s-b1", bob.getId(), pub.id());
        assertThat(pubLive.status()).isEqualTo(CaroGameStatus.FINISHED);
        assertThat(pubLive.winner()).isEqualTo(CaroMark.X);
        assertThat(pubLive.winReason()).isEqualTo(CaroWinReason.RESIGN);

        // Leave cleans up room when last participant leaves
        service.leave("s-a1", alice.getId(), pub.id());
        service.leave("s-b1", bob.getId(), pub.id());
        assertThat(registry.getRoom(pub.id())).isNull();

        // Private room: test disconnect grace reconnect, double disconnect, cleanup, and host migration with inviteCode sync
        CaroRoomSummaryResponse priv = service.createRoom(roomRequest("PrivDisconnect", "PRIVATE", "FREE_FIVE", 45), alice.getId());
        authenticateSession("s-a2", alice);
        authenticateSession("s-b2", bob);
        authenticateSession("s-s2", spec);
        service.join("s-a2", alice.getId(), priv.id(), priv.inviteCode());
        service.join("s-b2", bob.getId(), priv.id(), priv.inviteCode());
        service.join("s-s2", spec.getId(), priv.id(), priv.inviteCode());
        service.setReady("s-a2", alice.getId(), priv.id(), true);
        service.setReady("s-b2", bob.getId(), priv.id(), true);

        // Alice disconnects, reconnects within 15s -> match continues!
        disconnectSession("s-a2", alice);
        CaroRoom privLive = registry.getRoom(priv.id());
        assertThat(privLive.playerX().connected()).isFalse();
        clock.advance(Duration.ofSeconds(5));
        authenticateSession("s-a2-re", alice);
        service.join("s-a2-re", alice.getId(), priv.id(), null);
        assertThat(privLive.playerX().connected()).isTrue();
        clock.advance(Duration.ofSeconds(12));
        scheduler.runDueTasks(clock.instant());
        assertThat(privLive.status()).isEqualTo(CaroGameStatus.PLAYING);

        // Both Alice and Bob disconnect -> after 15s first forfeit fires, cleans BOTH disconnected seats, migrates host to Spectator with inviteCode
        disconnectSession("s-a2-re", alice);
        disconnectSession("s-b2", bob);
        clock.advance(Duration.ofSeconds(16));
        scheduler.runDueTasks(clock.instant());

        assertThat(privLive.status()).isEqualTo(CaroGameStatus.FINISHED);
        assertThat(privLive.winReason()).isEqualTo(CaroWinReason.FORFEIT_DISCONNECT);
        assertThat(privLive.playerX()).isNull();
        assertThat(privLive.playerO()).isNull();
        assertThat(privLive.participants().keySet()).containsExactly(spec.getId());
        assertThat(privLive.hostUserId()).isEqualTo(spec.getId());

        // Verify Spectator received the invite code after becoming host of the PRIVATE room
        assertThat(capturedUserEvents(spec, "s-s2"))
                .filteredOn(CaroStateEvent.class::isInstance)
                .map(e -> ((CaroStateEvent) e).inviteCode())
                .contains(priv.inviteCode());

        // Spectator disconnects -> emptySince set -> pruneIdleRooms removes room after 5 minutes
        disconnectSession("s-s2", spec);
        assertThat(privLive.emptySince()).isNotNull();
        clock.advance(CaroRoomRegistry.IDLE_EXPIRY.plusSeconds(1));
        registry.pruneIdleRooms();
        assertThat(registry.getRoom(priv.id())).isNull();
    }

    @Test
    void tableChatValidationDedupRateLimitAndBounded50History() throws Exception {
        UserEntity alice = createUser("Alice");
        CaroRoomSummaryResponse room = service.createRoom(roomRequest("ChatTable", "PUBLIC", "FREE_FIVE", 30), alice.getId());
        authenticateSession("s-a", alice);
        service.join("s-a", alice.getId(), room.id(), null);

        // Valid message with unicode whitespace is stripped and broadcast
        UUID msgId = UUID.randomUUID();
        byte[] validPayload = MAPPER.writeValueAsBytes(Map.of(
                "clientMessageId", msgId.toString(),
                "content", "\u00A0\u3000Xin chào!\n"
        ));
        service.sendChat("s-a", alice.getId(), room.id(), validPayload);

        ArgumentCaptor<Object> topicCaptor = ArgumentCaptor.forClass(Object.class);
        verify(messaging).convertAndSend(eq("/topic/games/caro/" + room.id() + "/chat"), topicCaptor.capture());
        CaroChatEvent.ChatMessageEvent sentEvent = (CaroChatEvent.ChatMessageEvent) topicCaptor.getValue();
        assertThat(sentEvent.message().content()).isEqualTo("Xin chào!");
        assertThat(sentEvent.message().sequence()).isEqualTo(1L);

        // Duplicate same clientMessageId + same content -> ACK only, no second topic broadcast
        service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                "clientMessageId", msgId.toString(),
                "content", "Xin chào!"
        )));
        verify(messaging, times(1)).convertAndSend(eq("/topic/games/caro/" + room.id() + "/chat"), any(Object.class));

        // Duplicate same clientMessageId + different content -> error
        service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                "clientMessageId", msgId.toString(),
                "content", "Khác nội dung"
        )));
        // Bidi control char -> error
        service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                "clientMessageId", UUID.randomUUID().toString(),
                "content", "bad\u202Etext"
        )));

        // 4 more accepted messages reach rate limit (5 within 10s), 6th gets CHAT_RATE_LIMITED
        for (int i = 2; i <= 5; i++) {
            service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                    "clientMessageId", UUID.randomUUID().toString(),
                    "content", "msg-" + i
            )));
        }
        service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                "clientMessageId", UUID.randomUUID().toString(),
                "content", "msg-limited"
        )));

        assertThat(capturedUserEvents(alice, "s-a"))
                .filteredOn(CaroErrorEvent.class::isInstance)
                .map(e -> ((CaroErrorEvent) e).code())
                .contains("CHAT_INVALID_PAYLOAD", "CHAT_RATE_LIMITED");

        // Advance past rate-limit window and send 50 more messages -> history stays capped at 50 (seq 6..55)
        clock.advance(Duration.ofSeconds(11));
        for (int batch = 0; batch < 10; batch++) {
            for (int k = 0; k < 5; k++) {
                int seq = 6 + batch * 5 + k;
                service.sendChat("s-a", alice.getId(), room.id(), MAPPER.writeValueAsBytes(Map.of(
                        "clientMessageId", UUID.randomUUID().toString(),
                        "content", "bulk-" + seq
                )));
            }
            clock.advance(Duration.ofSeconds(11));
        }

        CaroRoom liveRoom = registry.getRoom(room.id());
        assertThat(liveRoom.chatHistory()).hasSize(CaroRoomRegistry.MAX_CHAT_HISTORY);
        assertThat(liveRoom.chatHistory().peekFirst().sequence()).isEqualTo(6L);
        assertThat(liveRoom.chatHistory().peekLast().sequence()).isEqualTo(55L);
    }

    private static final class MutableClock extends Clock {
        private Instant instant;

        MutableClock(Instant instant) {
            this.instant = instant;
        }

        void advance(Duration duration) {
            this.instant = this.instant.plus(duration);
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }

    private static final class FakeTaskScheduler implements TaskScheduler {
        private record ScheduledTask(Runnable task, Instant runAt, FakeFuture future) {}

        private final List<ScheduledTask> tasks = new ArrayList<>();

        void runDueTasks(Instant now) {
            List<ScheduledTask> due = new ArrayList<>();
            for (ScheduledTask entry : List.copyOf(tasks)) {
                if (!entry.future().isCancelled() && !entry.future().isDone() && !entry.runAt().isAfter(now)) {
                    due.add(entry);
                }
            }
            for (ScheduledTask entry : due) {
                if (!entry.future().isCancelled() && !entry.future().isDone()) {
                    entry.future().markDone();
                    entry.task().run();
                }
            }
        }

        @Override
        public ScheduledFuture<?> schedule(Runnable task, Instant startTime) {
            FakeFuture future = new FakeFuture();
            tasks.add(new ScheduledTask(task, startTime, future));
            return future;
        }

        @Override
        public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Duration period) {
            return new FakeFuture();
        }

        @Override
        public ScheduledFuture<?> schedule(Runnable task, org.springframework.scheduling.Trigger trigger) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ScheduledFuture<?> scheduleAtFixedRate(Runnable task, Instant startTime, Duration period) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Instant startTime, Duration delay) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ScheduledFuture<?> scheduleWithFixedDelay(Runnable task, Duration delay) {
            throw new UnsupportedOperationException();
        }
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
