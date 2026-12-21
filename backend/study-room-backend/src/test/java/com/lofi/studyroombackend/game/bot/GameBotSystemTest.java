package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.game.CaroRulesEngine;
import com.lofi.studyroombackend.game.bot.strategies.DeductionBotStrategies;
import com.lofi.studyroombackend.game.bot.strategies.GridBoardBotStrategies;
import com.lofi.studyroombackend.game.bot.strategies.MonopolyBotStrategy;
import com.lofi.studyroombackend.game.bot.strategies.SpeedBotStrategies;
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
import com.lofi.studyroombackend.game.games.MancalaGameEngine;
import com.lofi.studyroombackend.game.games.MathDuelGameEngine;
import com.lofi.studyroombackend.game.games.MemoryMatchGameEngine;
import com.lofi.studyroombackend.game.games.MonopolyGameEngine;
import com.lofi.studyroombackend.game.games.NumberRaceGameEngine;
import com.lofi.studyroombackend.game.games.ReactionBattleGameEngine;
import com.lofi.studyroombackend.game.games.ReversiGameEngine;
import com.lofi.studyroombackend.game.games.UltimateTttGameEngine;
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
                new MonopolyGameEngine()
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
