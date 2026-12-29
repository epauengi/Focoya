package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRulesEngine;
import com.lofi.studyroombackend.game.bot.strategies.DeductionBotStrategies;
import com.lofi.studyroombackend.game.bot.strategies.GridBoardBotStrategies;
import com.lofi.studyroombackend.game.bot.strategies.LudoBotStrategy;
import com.lofi.studyroombackend.game.bot.strategies.MonopolyBotStrategy;
import com.lofi.studyroombackend.game.bot.strategies.SpeedBotStrategies;
import com.lofi.studyroombackend.game.bot.strategies.SoloArenaBotStrategy;
import com.lofi.studyroombackend.game.bot.strategies.WerewolfBotStrategy;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameEngine;
import com.lofi.studyroombackend.game.engine.GameEngineCatalog;
import com.lofi.studyroombackend.game.engine.GameRoomRegistry;
import com.lofi.studyroombackend.game.engine.GameRoomStatus;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.engine.dto.CreateGameRoomRequest;
import com.lofi.studyroombackend.game.engine.dto.GameErrorEvent;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
import com.lofi.studyroombackend.game.games.BattleshipGameEngine;
import com.lofi.studyroombackend.game.games.BullsAndCowsGameEngine;
import com.lofi.studyroombackend.game.games.CheckersGameEngine;
import com.lofi.studyroombackend.game.games.ConnectFourGameEngine;
import com.lofi.studyroombackend.game.games.DotsAndBoxesGameEngine;
import com.lofi.studyroombackend.game.games.GomokuGameEngine;
import com.lofi.studyroombackend.game.games.HexGameEngine;
import com.lofi.studyroombackend.game.games.LudoGameEngine;
import com.lofi.studyroombackend.game.games.MancalaGameEngine;
import com.lofi.studyroombackend.game.games.MathDuelGameEngine;
import com.lofi.studyroombackend.game.games.MemoryMatchGameEngine;
import com.lofi.studyroombackend.game.games.MonopolyGameEngine;
import com.lofi.studyroombackend.game.games.NumberRaceGameEngine;
import com.lofi.studyroombackend.game.games.ReactionBattleGameEngine;
import com.lofi.studyroombackend.game.games.ReversiGameEngine;
import com.lofi.studyroombackend.game.games.SoloArenaGameEngine;
import com.lofi.studyroombackend.game.games.UltimateTttGameEngine;
import com.lofi.studyroombackend.game.games.WerewolfGameEngine;
import com.lofi.studyroombackend.game.games.WordDuelGameEngine;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.realtime.StompSecurityInterceptor;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.TaskScheduler;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GameBotSystemTest {
    private static final Instant NOW = Instant.parse("2026-12-21T07:00:00Z");

    private static GameBotCatalog buildBotCatalog() {
        GridBoardBotStrategies grid = new GridBoardBotStrategies();
        DeductionBotStrategies ded = new DeductionBotStrategies();
        SpeedBotStrategies speed = new SpeedBotStrategies();
        return new GameBotCatalog(List.of(
                new MonopolyBotStrategy(),
                new LudoBotStrategy(),
                new WerewolfBotStrategy(),
                new SoloArenaBotStrategy(),
                grid.gomokuBotStrategy(),
                grid.connectFourBotStrategy(),
                grid.reversiBotStrategy(),
                grid.checkersBotStrategy(),
                grid.mancalaBotStrategy(),
                grid.dotsAndBoxesBotStrategy(),
                grid.ultimateTttBotStrategy(),
                grid.hexBotStrategy(),
                ded.battleshipBotStrategy(),
                ded.bullsAndCowsBotStrategy(),
                ded.memoryMatchBotStrategy(),
                ded.wordDuelBotStrategy(),
                speed.numberRaceBotStrategy(),
                speed.reactionBattleBotStrategy(),
                speed.mathDuelBotStrategy()
        ));
    }

    private static GameEngineCatalog buildEngineCatalog() {
        return new GameEngineCatalog(List.of(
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
                new LudoGameEngine(),
                new WerewolfGameEngine(),
                new SoloArenaGameEngine()
        ));
    }

    @Test
    void botCatalogCoversAllSixteenGameTypesAndProducesAcceptedActions() {
        GameBotCatalog bots = buildBotCatalog();
        GameEngineCatalog engines = buildEngineCatalog();
        assertThat(bots.count()).isEqualTo(GameType.values().length);

        Random rng = new Random(12345L);
        for (GameType type : GameType.values()) {
            assertThat(bots.supports(type)).as("bot strategy for %s", type).isTrue();
            GameEngine engine = engines.get(type);
            GameBotStrategy strategy = bots.get(type);
            Object state = engine.createInitialState(engine.catalogEntry().defaultConfig(), PlayerSlot.P1, NOW);

            // Advance ReactionBattle from WAITING -> GO so a decision is expected
            if (type == GameType.REACTION_BATTLE) {
                var tick = engine.initialTick(state);
                assertThat(tick).isNotNull();
                engine.onScheduledTick(state, tick.tickType(), tick.token(), NOW.plusMillis(tick.delayMs()));
            }

            for (BotDifficulty diff : BotDifficulty.values()) {
                Object freshState = engine.createInitialState(engine.catalogEntry().defaultConfig(), PlayerSlot.P1, NOW);
                if (type == GameType.REACTION_BATTLE) {
                    var tick = engine.initialTick(freshState);
                    assertThat(tick).isNotNull();
                    engine.onScheduledTick(freshState, tick.tickType(), tick.token(), NOW.plusMillis(tick.delayMs()));
                }
                Map<String, Object> publicView = engine.toPublicView(freshState, PlayerSlot.P1);
                Optional<BotDecision> decision = strategy.decide(publicView, PlayerSlot.P1, diff, new HashMap<>(), rng);
                assertThat(decision).as("%s (%s) should return decision", type, diff).isPresent();

                ActionResult res = engine.applyAction(
                        freshState,
                        PlayerSlot.P1,
                        decision.get().actionType(),
                        decision.get().payload(),
                        NOW
                );
                assertThat(res.accepted())
                        .as("%s (%s) action %s rejected: %s", type, diff, decision.get().actionType(), res.errorMessage())
                        .isTrue();
            }
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void hostManagesBotsAndSingleHumanPlaysFourPlayerMonopolyWithThreeBots() {
        MutableClock clock = new MutableClock(NOW);
        GameRoomRegistry registry = new GameRoomRegistry(clock);
        GameEngineCatalog engines = buildEngineCatalog();
        GameBotCatalog bots = buildBotCatalog();

        Map<UUID, UserEntity> users = new HashMap<>();
        UserRepository userRepo = mock(UserRepository.class);
        when(userRepo.findById(any(UUID.class))).thenAnswer(call -> Optional.ofNullable(users.get(call.getArgument(0))));

        JwtTokenProvider jwt = new JwtTokenProvider("bot-system-test-secret-at-least-32-bytes", 30, 7);
        StompSecurityInterceptor security = new StompSecurityInterceptor(jwt, new PresenceRegistry(), null);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        FakeTaskScheduler scheduler = new FakeTaskScheduler();

        ObjectProvider<TaskScheduler> turnProv = mock(ObjectProvider.class);
        when(turnProv.getIfAvailable()).thenReturn(scheduler);
        ObjectProvider<GameBotCatalog> botCatProv = mock(ObjectProvider.class);
        when(botCatProv.getIfAvailable()).thenReturn(bots);

        GameSessionService service = new GameSessionService(registry, engines, userRepo, security, messaging, turnProv, botCatProv, turnProv);

        UserEntity host = new UserEntity();
        host.setId(UUID.randomUUID());
        host.setEmail("minh-" + UUID.randomUUID() + "@test.local");
        host.setDisplayName("Minh");
        host.setAvatarKey("char:v1:p0:h1:o0:a0:u0");
        users.put(host.getId(), host);

        UserEntity guest = new UserEntity();
        guest.setId(UUID.randomUUID());
        guest.setEmail("lan-" + UUID.randomUUID() + "@test.local");
        guest.setDisplayName("Lan");
        guest.setAvatarKey("char:v1:p1:h2:o1:a1:u0");
        users.put(guest.getId(), guest);

        // Authenticate host and guest
        auth(security, jwt, "sh", host);
        auth(security, jwt, "sg", guest);

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("monopoly");
        req.setName("Đấu với 3 Bot");
        req.setVisibility("PRIVATE");
        req.setTurnSeconds(45);
        req.setConfig(Map.of("maxRounds", 30, "maxPlayers", 4));
        req.setBotCount(3);
        req.setBotDifficulty("HARD");

        GameRoomSummaryResponse summary = service.createRoom(req, host.getId());
        assertThat(summary.seats().get("P2").bot()).isTrue();
        assertThat(summary.seats().get("P3").bot()).isTrue();
        assertThat(summary.seats().get("P4").bot()).isTrue();
        assertThat(summary.seats().get("P2").botDifficulty()).isEqualTo("HARD");

        service.join("sh", host.getId(), summary.id(), summary.inviteCode());
        service.join("sg", guest.getId(), summary.id(), summary.inviteCode()); // joins as spectator

        // Non-host cannot remove bot
        service.removeBot("sg", guest.getId(), summary.id(), "P2");
        ArgumentCaptor<Object> cap = ArgumentCaptor.forClass(Object.class);
        verify(messaging, atLeastOnce()).convertAndSendToUser(
                eq(guest.getId().toString()),
                eq("/queue/game"),
                cap.capture(),
                org.mockito.ArgumentMatchers.<Map<String, Object>>any()
        );
        assertThat(cap.getAllValues()).anySatisfy(ev -> assertThat(ev).isInstanceOf(GameErrorEvent.class));

        // Host switches P2 difficulty to EASY and starts game immediately on Ready
        service.addBot("sh", host.getId(), summary.id(), "P2", "EASY");
        GameRoomRegistry.GameRoom live = registry.getRoom(summary.id());
        assertThat(live.seatFor(PlayerSlot.P2).botDifficulty()).isEqualTo(BotDifficulty.EASY);

        service.setReady("sh", host.getId(), summary.id(), true);
        assertThat(live.status()).isEqualTo(GameRoomStatus.PLAYING);

        // Host leaves -> room has only human spectator Lan (not seated), bot timers cancelled!
        service.leave("sh", host.getId(), summary.id());
        assertThat(live.hasConnectedHuman()).isFalse();
        assertThat(scheduler.activeBotTasks()).isZero();
    }

    @Test
    void monopolyBotUsesAnimationAwarePacingAndRespectsBotSpeed() {
        MonopolyBotStrategy strategy = new MonopolyBotStrategy();
        MonopolyGameEngine engine = new MonopolyGameEngine();
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);

        Map<String, Object> baseView = new HashMap<>(engine.toPublicView(
                engine.createInitialState(Map.of("botSpeed", "NORMAL"), four, PlayerSlot.P2, NOW),
                PlayerSlot.P2
        ));
        baseView.put("phase", "BUY_DECISION");
        baseView.put("pendingTile", 8);
        baseView.put("lastMove", Map.of(
                "seq", 1L,
                "actor", "P2",
                "from", 0,
                "to", 8,
                "passedGo", false,
                "sentToJail", false,
                "reason", "ROLL"
        ));

        Map<String, Object> normalMem = new HashMap<>();
        BotDecision buyAfterMove = strategy.decide(baseView, PlayerSlot.P2, BotDifficulty.MEDIUM, normalMem, new Random(7L))
                .orElseThrow();
        // 8-step move: 720ms dice + 1560ms hop + 1100ms think = >= 3380ms
        assertThat(buyAfterMove.delayMs()).isGreaterThanOrEqualTo(3300L);

        // Subsequent MANAGE / END_TURN reuses seenMoveSeq -> no duplicate hop wait
        baseView.put("phase", "MANAGE");
        BotDecision endTurn = strategy.decide(baseView, PlayerSlot.P2, BotDifficulty.MEDIUM, normalMem, new Random(7L))
                .orElseThrow();
        assertThat(endTurn.delayMs()).isLessThan(buyAfterMove.delayMs() - 1200L);

        // Compare speed multipliers on fresh memory with same move
        baseView.put("phase", "BUY_DECISION");
        baseView.put("botSpeed", "RELAXED");
        long relaxedDelay = strategy.decide(baseView, PlayerSlot.P2, BotDifficulty.MEDIUM, new HashMap<>(), new Random(7L))
                .orElseThrow().delayMs();
        baseView.put("botSpeed", "NORMAL");
        long normalDelay = strategy.decide(baseView, PlayerSlot.P2, BotDifficulty.MEDIUM, new HashMap<>(), new Random(7L))
                .orElseThrow().delayMs();
        baseView.put("botSpeed", "FAST");
        long fastDelay = strategy.decide(baseView, PlayerSlot.P2, BotDifficulty.MEDIUM, new HashMap<>(), new Random(7L))
                .orElseThrow().delayMs();

        assertThat(relaxedDelay).isGreaterThan(normalDelay);
        assertThat(normalDelay).isGreaterThan(fastDelay);
    }

    @Test
    @SuppressWarnings("unchecked")
    void rematchWithBotsStartsImmediatelyWhenHumanRequestsRematch() {
        MutableClock clock = new MutableClock(NOW);
        GameRoomRegistry registry = new GameRoomRegistry(clock);
        GameEngineCatalog engines = buildEngineCatalog();
        GameBotCatalog bots = buildBotCatalog();

        Map<UUID, UserEntity> users = new HashMap<>();
        UserRepository userRepo = mock(UserRepository.class);
        when(userRepo.findById(any(UUID.class))).thenAnswer(call -> Optional.ofNullable(users.get(call.getArgument(0))));

        JwtTokenProvider jwt = new JwtTokenProvider("bot-rematch-test-secret-at-least-32-bytes", 30, 7);
        StompSecurityInterceptor security = new StompSecurityInterceptor(jwt, new PresenceRegistry(), null);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        FakeTaskScheduler scheduler = new FakeTaskScheduler();

        ObjectProvider<TaskScheduler> turnProv = mock(ObjectProvider.class);
        when(turnProv.getIfAvailable()).thenReturn(scheduler);
        ObjectProvider<GameBotCatalog> botCatProv = mock(ObjectProvider.class);
        when(botCatProv.getIfAvailable()).thenReturn(bots);

        GameSessionService service = new GameSessionService(registry, engines, userRepo, security, messaging, turnProv, botCatProv, turnProv);

        UserEntity host = new UserEntity();
        host.setId(UUID.randomUUID());
        host.setEmail("phong-" + UUID.randomUUID() + "@test.local");
        host.setDisplayName("Phong");
        users.put(host.getId(), host);
        auth(security, jwt, "sp", host);

        CreateGameRoomRequest req = new CreateGameRoomRequest();
        req.setGameType("gomoku");
        req.setName("Caro Bot Rematch");
        req.setVisibility("PRIVATE");
        req.setTurnSeconds(30);
        req.setBotCount(1);
        req.setBotDifficulty("MEDIUM");

        GameRoomSummaryResponse created = service.createRoom(req, host.getId());
        service.join("sp", host.getId(), created.id(), created.inviteCode());
        service.setReady("sp", host.getId(), created.id(), true);

        GameRoomRegistry.GameRoom room = registry.getRoom(created.id());
        assertThat(room.status()).isEqualTo(GameRoomStatus.PLAYING);
        // Bot stays auto-ready for rematch even while playing
        assertThat(room.seatFor(PlayerSlot.P2).rematchRequested()).isTrue();

        // Human resigns -> match finishes, bot still has rematchRequested = true
        service.resign("sp", host.getId(), created.id());
        assertThat(room.status()).isEqualTo(GameRoomStatus.FINISHED);
        assertThat(room.seatFor(PlayerSlot.P2).rematchRequested()).isTrue();
        assertThat(room.seatFor(PlayerSlot.P1).rematchRequested()).isFalse();
        long finishedRevision = room.revision();

        // Single human rematch click immediately starts the next match with the bot starting first
        service.requestRematch("sp", host.getId(), created.id());
        assertThat(room.status()).isEqualTo(GameRoomStatus.PLAYING);
        assertThat(room.startingSlot()).isEqualTo(PlayerSlot.P2);
        assertThat(room.revision()).isGreaterThan(finishedRevision);
        assertThat(room.seatFor(PlayerSlot.P2).rematchRequested()).isTrue();
        assertThat(scheduler.activeBotTasks()).isGreaterThanOrEqualTo(1L);
    }

    private static void auth(StompSecurityInterceptor security, JwtTokenProvider jwt, String sessionId, UserEntity user) {
        String token = jwt.generateAccessToken(user);
        StompHeaderAccessor headers = StompHeaderAccessor.create(StompCommand.CONNECT);
        headers.setSessionId(sessionId);
        headers.setSessionAttributes(new HashMap<>());
        headers.setLeaveMutable(true);
        headers.setNativeHeader("Authorization", "Bearer " + token);
        Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
        security.preSend(msg, null);
    }

    private static final class MutableClock extends Clock {
        private Instant instant;
        MutableClock(Instant instant) { this.instant = instant; }
        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return instant; }
    }

    private static final class FakeTaskScheduler implements TaskScheduler {
        private final List<FakeFuture> futures = new ArrayList<>();
        long activeBotTasks() { return futures.stream().filter(f -> !f.isCancelled() && !f.isDone()).count(); }
        @Override public ScheduledFuture<?> schedule(Runnable task, Instant startTime) {
            FakeFuture f = new FakeFuture();
            futures.add(f);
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
        @Override public long getDelay(TimeUnit unit) { return 0; }
        @Override public int compareTo(java.util.concurrent.Delayed o) { return 0; }
        @Override public boolean cancel(boolean mayInterruptIfRunning) { cancelled = true; return true; }
        @Override public boolean isCancelled() { return cancelled; }
        @Override public boolean isDone() { return cancelled; }
        @Override public Object get() { return null; }
        @Override public Object get(long timeout, TimeUnit unit) { return null; }
    }
}
