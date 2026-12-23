package com.lofi.studyroombackend.game.engine;

import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.BotProfile;
import com.lofi.studyroombackend.game.engine.dto.GameChatMessage;
import com.lofi.studyroombackend.game.engine.dto.GameRoomSummaryResponse;
import com.lofi.studyroombackend.game.engine.dto.GameSeatInfo;
import com.lofi.studyroombackend.game.engine.dto.GameSpectatorInfo;
import com.lofi.studyroombackend.game.engine.dto.GameStateEvent;
import com.lofi.studyroombackend.realtime.GameSessionMembership;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.locks.ReentrantLock;

@Component
public class GameRoomRegistry implements GameSessionMembership {
    public static final int MAX_ACTIVE_ROOMS = 500;
    public static final int MAX_ROOMS_PER_HOST = 2;
    public static final int MAX_SPECTATORS = 6;
    public static final Duration IDLE_EXPIRY = Duration.ofMinutes(5);
    public static final int MAX_ACTION_DEDUP = 64;
    public static final int MAX_CHAT_HISTORY = 50;
    public static final int CHAT_RATE_LIMIT_MAX = 5;
    public static final Duration CHAT_RATE_LIMIT_WINDOW = Duration.ofSeconds(10);
    public static final Duration EMOTE_COOLDOWN = Duration.ofMillis(1200);

    private static final String INVITE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    private static final int INVITE_LENGTH = 6;

    public record SessionBinding(UUID roomId, UUID userId) {}
    public record ChatDedupKey(UUID senderId, UUID clientMessageId) {}

    public static final class Participant {
        private final UUID userId;
        private String displayName;
        private String avatarKey;
        private final Set<String> sessions = new HashSet<>();

        public Participant(UUID userId, String displayName, String avatarKey) {
            this.userId = userId;
            this.displayName = displayName;
            this.avatarKey = avatarKey;
        }

        public UUID userId() { return userId; }
        public String displayName() { return displayName; }
        public String avatarKey() { return avatarKey; }
        public Set<String> sessions() { return sessions; }
        public void updateProfile(String displayName, String avatarKey) {
            this.displayName = displayName;
            this.avatarKey = avatarKey;
        }
    }

    public static final class SeatState {
        private final UUID userId;
        private String displayName;
        private String avatarKey;
        private boolean ready;
        private boolean connected;
        private boolean rematchRequested;
        private final boolean bot;
        private BotDifficulty botDifficulty;

        public SeatState(UUID userId, String displayName, String avatarKey, boolean connected) {
            this(userId, displayName, avatarKey, connected, false, null);
        }

        public SeatState(UUID userId, String displayName, String avatarKey, boolean connected,
                         boolean bot, BotDifficulty botDifficulty) {
            this.userId = userId;
            this.displayName = displayName;
            this.avatarKey = avatarKey;
            this.connected = connected;
            this.bot = bot;
            this.botDifficulty = botDifficulty;
            if (bot) {
                this.ready = true;
                this.rematchRequested = true;
            }
        }

        public static SeatState bot(PlayerSlot slot, BotDifficulty difficulty) {
            BotDifficulty safeDiff = difficulty == null ? BotDifficulty.MEDIUM : difficulty;
            BotProfile profile = BotProfile.forSlot(slot, safeDiff);
            return new SeatState(profile.botId(), profile.displayName(), profile.avatarKey(), true, true, safeDiff);
        }

        public UUID userId() { return userId; }
        public String displayName() { return displayName; }
        public String avatarKey() { return avatarKey; }
        public boolean ready() { return ready; }
        public void setReady(boolean ready) { this.ready = ready; }
        public boolean connected() { return connected; }
        public void setConnected(boolean connected) { this.connected = connected; }
        public boolean rematchRequested() { return rematchRequested; }
        public void setRematchRequested(boolean rematchRequested) { this.rematchRequested = rematchRequested; }
        public boolean bot() { return bot; }
        public BotDifficulty botDifficulty() { return botDifficulty; }
        public void setBotDifficulty(BotDifficulty botDifficulty) { this.botDifficulty = botDifficulty; }

        public void syncProfile(String displayName, String avatarKey) {
            this.displayName = displayName;
            this.avatarKey = avatarKey;
        }

        public GameSeatInfo toDto() {
            return new GameSeatInfo(
                    userId,
                    displayName,
                    avatarKey,
                    ready,
                    connected,
                    rematchRequested,
                    bot,
                    botDifficulty == null ? null : botDifficulty.name()
            );
        }
    }

    public static final class GameRoom {
        private final ReentrantLock lock = new ReentrantLock();
        private final UUID id;
        private final GameType gameType;
        private final GameMode mode;
        private final String name;
        private final String visibility;
        private final String inviteCode;
        private final int turnSeconds;
        private final Map<String, Object> config;
        private final Instant createdAt;

        private volatile UUID hostUserId;
        private String hostDisplayName;
        private boolean hasEverJoined;
        private volatile boolean closed;
        private Instant emptySince;
        private long revision = 1L;
        private volatile GameRoomStatus status = GameRoomStatus.WAITING;
        private final int maxPlayers;
        private final EnumMap<PlayerSlot, SeatState> seats = new EnumMap<>(PlayerSlot.class);
        private final Map<UUID, Participant> participants = new LinkedHashMap<>();
        private final List<UUID> spectators = new ArrayList<>();

        private Object gameState;
        private PlayerSlot startingSlot = PlayerSlot.P1;
        private Long turnDeadlineEpochMs;
        private PlayerSlot winner;
        private GameWinReason winReason;
        private final EnumMap<PlayerSlot, Integer> scores = new EnumMap<>(PlayerSlot.class);
        private int draws;

        private long turnGeneration;
        private ScheduledFuture<?> turnTimerFuture;
        private ScheduledFuture<?> engineTickFuture;
        private final Map<PlayerSlot, ScheduledFuture<?>> disconnectTimers = new HashMap<>();
        private final Map<PlayerSlot, ScheduledFuture<?>> botTimers = new HashMap<>();
        private final Map<PlayerSlot, Map<String, Object>> botMemories = new EnumMap<>(PlayerSlot.class);
        private final Deque<UUID> seenActionOrder = new ArrayDeque<>(MAX_ACTION_DEDUP);
        private final Set<UUID> seenActionIds = new HashSet<>();

        private long nextChatSeq = 1L;
        private final Deque<GameChatMessage> chatHistory = new ArrayDeque<>(MAX_CHAT_HISTORY);
        private final Map<ChatDedupKey, GameChatMessage> chatDedup = new HashMap<>();
        private final Map<UUID, Deque<Instant>> chatRateLimits = new HashMap<>();
        private final Map<UUID, Instant> emoteLastSent = new HashMap<>();

        public GameRoom(UUID id, GameType gameType, GameMode mode, String name, String visibility,
                        String inviteCode, int turnSeconds, Map<String, Object> config,
                        UUID hostUserId, String hostDisplayName, Instant createdAt) {
            this(id, gameType, mode, name, visibility, inviteCode, turnSeconds, config,
                    hostUserId, hostDisplayName, createdAt, 2);
        }

        public GameRoom(UUID id, GameType gameType, GameMode mode, String name, String visibility,
                        String inviteCode, int turnSeconds, Map<String, Object> config,
                        UUID hostUserId, String hostDisplayName, Instant createdAt, int maxPlayers) {
            this.id = id;
            this.gameType = gameType;
            this.mode = mode;
            this.name = name;
            this.visibility = visibility;
            this.inviteCode = inviteCode;
            this.turnSeconds = turnSeconds;
            this.config = config == null ? Map.of() : Map.copyOf(config);
            this.hostUserId = hostUserId;
            this.hostDisplayName = hostDisplayName;
            this.createdAt = createdAt;
            this.emptySince = createdAt;
            this.maxPlayers = Math.max(2, Math.min(6, maxPlayers));
            for (PlayerSlot slot : PlayerSlot.slotsForCount(this.maxPlayers)) {
                this.scores.put(slot, 0);
            }
        }

        public ReentrantLock lock() { return lock; }
        public UUID id() { return id; }
        public GameType gameType() { return gameType; }
        public GameMode mode() { return mode; }
        public String name() { return name; }
        public String visibility() { return visibility; }
        public String inviteCode() { return inviteCode; }
        public int turnSeconds() { return turnSeconds; }
        public Map<String, Object> config() { return config; }
        public Instant createdAt() { return createdAt; }
        public UUID hostUserId() { return hostUserId; }
        public void setHost(UUID hostUserId, String hostDisplayName) {
            this.hostUserId = hostUserId;
            this.hostDisplayName = hostDisplayName;
        }
        public boolean hasEverJoined() { return hasEverJoined; }
        public void markJoined() { this.hasEverJoined = true; this.emptySince = null; }
        public boolean isClosed() { return closed; }
        public void markClosed() { this.closed = true; }
        public Instant emptySince() { return emptySince; }
        public void setEmptySince(Instant emptySince) { this.emptySince = emptySince; }
        public long revision() { return revision; }
        public long incrementRevision() { return ++revision; }
        public GameRoomStatus status() { return status; }
        public void setStatus(GameRoomStatus status) { this.status = status; }
        public int maxPlayers() { return maxPlayers; }
        public List<PlayerSlot> allowedSlots() { return PlayerSlot.slotsForCount(maxPlayers); }
        public List<PlayerSlot> occupiedSlots() {
            List<PlayerSlot> occupied = new ArrayList<>(maxPlayers);
            for (PlayerSlot slot : allowedSlots()) {
                if (seats.get(slot) != null) {
                    occupied.add(slot);
                }
            }
            return occupied;
        }
        public PlayerSlot firstOpenSlot() {
            for (PlayerSlot slot : allowedSlots()) {
                if (seats.get(slot) == null) {
                    return slot;
                }
            }
            return null;
        }
        public SeatState player1() { return seats.get(PlayerSlot.P1); }
        public void setPlayer1(SeatState player1) { setSeatFor(PlayerSlot.P1, player1); }
        public SeatState player2() { return seats.get(PlayerSlot.P2); }
        public void setPlayer2(SeatState player2) { setSeatFor(PlayerSlot.P2, player2); }
        public Map<UUID, Participant> participants() { return participants; }
        public List<UUID> spectators() { return spectators; }
        public Object gameState() { return gameState; }
        public void resetMatchState(Object newGameState) {
            this.gameState = newGameState;
            this.winner = null;
            this.winReason = null;
            this.turnDeadlineEpochMs = null;
            this.seenActionOrder.clear();
            this.seenActionIds.clear();
            this.botMemories.clear();
        }
        public PlayerSlot startingSlot() { return startingSlot; }
        public void setStartingSlot(PlayerSlot startingSlot) { this.startingSlot = startingSlot; }
        public Long turnDeadlineEpochMs() { return turnDeadlineEpochMs; }
        public void setTurnDeadlineEpochMs(Long turnDeadlineEpochMs) { this.turnDeadlineEpochMs = turnDeadlineEpochMs; }
        public PlayerSlot winner() { return winner; }
        public void setWinner(PlayerSlot winner) { this.winner = winner; }
        public GameWinReason winReason() { return winReason; }
        public void setWinReason(GameWinReason winReason) { this.winReason = winReason; }
        public int scoreOf(PlayerSlot slot) { return scores.getOrDefault(slot, 0); }
        public void incrementScore(PlayerSlot slot) {
            if (slot != null) {
                scores.put(slot, scores.getOrDefault(slot, 0) + 1);
            }
        }
        public int scoreP1() { return scoreOf(PlayerSlot.P1); }
        public void incrementScoreP1() { incrementScore(PlayerSlot.P1); }
        public int scoreP2() { return scoreOf(PlayerSlot.P2); }
        public void incrementScoreP2() { incrementScore(PlayerSlot.P2); }
        public int draws() { return draws; }
        public void incrementDraws() { this.draws++; }
        public long turnGeneration() { return turnGeneration; }
        public long nextTurnGeneration() { return ++turnGeneration; }
        public void setTurnTimerFuture(ScheduledFuture<?> turnTimerFuture) { this.turnTimerFuture = turnTimerFuture; }
        public void setEngineTickFuture(ScheduledFuture<?> engineTickFuture) { this.engineTickFuture = engineTickFuture; }
        public Map<PlayerSlot, ScheduledFuture<?>> disconnectTimers() { return disconnectTimers; }

        public boolean hasHumanSeated() {
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                if (seat != null && !seat.bot()) {
                    return true;
                }
            }
            return false;
        }

        public boolean hasConnectedHuman() {
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                if (seat != null && !seat.bot() && seat.connected()) {
                    return true;
                }
            }
            return false;
        }

        public List<PlayerSlot> botSlots() {
            List<PlayerSlot> bots = new ArrayList<>();
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                if (seat != null && seat.bot()) {
                    bots.add(slot);
                }
            }
            return bots;
        }

        public Map<String, Object> botMemory(PlayerSlot slot) {
            return botMemories.computeIfAbsent(slot, ignored -> new HashMap<>());
        }

        public void setBotTimer(PlayerSlot slot, ScheduledFuture<?> future) {
            cancelBotTimer(slot);
            if (future != null) {
                botTimers.put(slot, future);
            }
        }

        public void cancelBotTimer(PlayerSlot slot) {
            ScheduledFuture<?> future = botTimers.remove(slot);
            if (future != null) {
                future.cancel(false);
            }
        }

        public void cancelAllBotTimers() {
            for (ScheduledFuture<?> future : botTimers.values()) {
                future.cancel(false);
            }
            botTimers.clear();
        }

        public boolean hasSeenAction(UUID actionId) {
            return seenActionIds.contains(actionId);
        }

        public boolean recordActionIfNew(UUID actionId) {
            if (seenActionIds.contains(actionId)) {
                return false;
            }
            if (seenActionOrder.size() >= MAX_ACTION_DEDUP) {
                UUID evicted = seenActionOrder.removeFirst();
                seenActionIds.remove(evicted);
            }
            seenActionOrder.addLast(actionId);
            seenActionIds.add(actionId);
            return true;
        }

        public SeatState seatOf(UUID userId) {
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                if (seat != null && seat.userId().equals(userId)) {
                    return seat;
                }
            }
            return null;
        }

        public PlayerSlot slotOf(UUID userId) {
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                if (seat != null && seat.userId().equals(userId)) {
                    return slot;
                }
            }
            return null;
        }

        public SeatState seatFor(PlayerSlot slot) {
            return slot == null ? null : seats.get(slot);
        }

        public void setSeatFor(PlayerSlot slot, SeatState state) {
            if (slot == null) {
                return;
            }
            if (state == null) {
                seats.remove(slot);
            } else {
                seats.put(slot, state);
            }
        }

        public void cancelTurnTimer() {
            turnGeneration++;
            if (turnTimerFuture != null) {
                turnTimerFuture.cancel(false);
                turnTimerFuture = null;
            }
        }

        public void cancelEngineTick() {
            if (engineTickFuture != null) {
                engineTickFuture.cancel(false);
                engineTickFuture = null;
            }
        }

        public void cancelDisconnectTimer(PlayerSlot slot) {
            ScheduledFuture<?> future = disconnectTimers.remove(slot);
            if (future != null) {
                future.cancel(false);
            }
        }

        public void cancelAllTimers() {
            cancelTurnTimer();
            cancelEngineTick();
            cancelAllBotTimers();
            for (ScheduledFuture<?> future : disconnectTimers.values()) {
                future.cancel(false);
            }
            disconnectTimers.clear();
        }

        public Deque<GameChatMessage> chatHistory() { return chatHistory; }
        public Map<ChatDedupKey, GameChatMessage> chatDedup() { return chatDedup; }
        public Map<UUID, Deque<Instant>> chatRateLimits() { return chatRateLimits; }
        public Map<UUID, Instant> emoteLastSent() { return emoteLastSent; }
        public long nextChatSequence() { return nextChatSeq++; }

        public GameRoomSummaryResponse toSummary(boolean includeInviteCode) {
            Map<String, GameSeatInfo> seatDtos = new LinkedHashMap<>();
            Map<String, Integer> scoreDtos = new LinkedHashMap<>();
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                seatDtos.put(slot.name(), seat == null ? null : seat.toDto());
                scoreDtos.put(slot.name(), scoreOf(slot));
            }
            SeatState p1 = seats.get(PlayerSlot.P1);
            SeatState p2 = seats.get(PlayerSlot.P2);
            return new GameRoomSummaryResponse(
                    id,
                    gameType,
                    mode,
                    name,
                    visibility,
                    includeInviteCode ? inviteCode : null,
                    turnSeconds,
                    config,
                    status,
                    hostUserId,
                    hostDisplayName,
                    p1 == null ? null : p1.toDto(),
                    p2 == null ? null : p2.toDto(),
                    spectators.size(),
                    scoreOf(PlayerSlot.P1),
                    scoreOf(PlayerSlot.P2),
                    draws,
                    createdAt,
                    maxPlayers,
                    seatDtos,
                    scoreDtos
            );
        }

        public GameStateEvent toStateEvent(GameEngine engine, PlayerSlot viewerSlot, boolean includeInviteCode) {
            List<GameSpectatorInfo> spectatorDtos = new ArrayList<>(spectators.size());
            for (UUID specId : spectators) {
                Participant participant = participants.get(specId);
                if (participant != null) {
                    spectatorDtos.add(new GameSpectatorInfo(participant.userId(), participant.displayName(), participant.avatarKey()));
                }
            }
            PlayerSlot turn = status == GameRoomStatus.PLAYING && gameState != null
                    ? engine.currentTurn(gameState)
                    : null;
            Map<PlayerSlot, Integer> bySlot = gameState == null ? Map.of() : engine.inMatchScoresBySlot(gameState);
            Map<String, Integer> inMatchDtos = new LinkedHashMap<>();
            Map<String, GameSeatInfo> seatDtos = new LinkedHashMap<>();
            Map<String, Integer> scoreDtos = new LinkedHashMap<>();
            for (PlayerSlot slot : allowedSlots()) {
                SeatState seat = seats.get(slot);
                seatDtos.put(slot.name(), seat == null ? null : seat.toDto());
                scoreDtos.put(slot.name(), scoreOf(slot));
                inMatchDtos.put(slot.name(), bySlot.getOrDefault(slot, 0));
            }
            int[] inMatch = gameState == null ? null : engine.inMatchScores(gameState);
            int inMatchP1 = bySlot.containsKey(PlayerSlot.P1)
                    ? bySlot.get(PlayerSlot.P1)
                    : (inMatch != null && inMatch.length >= 2 ? inMatch[0] : 0);
            int inMatchP2 = bySlot.containsKey(PlayerSlot.P2)
                    ? bySlot.get(PlayerSlot.P2)
                    : (inMatch != null && inMatch.length >= 2 ? inMatch[1] : 0);
            Map<String, Object> publicState = gameState == null
                    ? Map.of()
                    : engine.toPublicView(gameState, viewerSlot);

            SeatState p1 = seats.get(PlayerSlot.P1);
            SeatState p2 = seats.get(PlayerSlot.P2);
            return new GameStateEvent(
                    GameStateEvent.TYPE,
                    id,
                    gameType,
                    revision,
                    name,
                    visibility,
                    includeInviteCode ? inviteCode : null,
                    engine.hasHiddenState(),
                    mode,
                    turnSeconds,
                    config,
                    status,
                    hostUserId,
                    p1 == null ? null : p1.toDto(),
                    p2 == null ? null : p2.toDto(),
                    spectatorDtos,
                    turn,
                    turnDeadlineEpochMs,
                    winner,
                    winReason,
                    scoreOf(PlayerSlot.P1),
                    scoreOf(PlayerSlot.P2),
                    draws,
                    inMatchP1,
                    inMatchP2,
                    publicState,
                    maxPlayers,
                    seatDtos,
                    scoreDtos,
                    inMatchDtos
            );
        }
    }

    private final Clock clock;
    private final SecureRandom random = new SecureRandom();
    private final ConcurrentMap<UUID, GameRoom> rooms = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, UUID> inviteCodes = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, SessionBinding> sessions = new ConcurrentHashMap<>();

    public GameRoomRegistry() {
        this(Clock.systemUTC());
    }

    public GameRoomRegistry(Clock clock) {
        this.clock = Objects.requireNonNull(clock);
    }

    public Clock clock() {
        return clock;
    }

    @Override
    public boolean containsSession(String sessionId, UUID roomId) {
        if (sessionId == null || roomId == null) {
            return false;
        }
        SessionBinding binding = sessions.get(sessionId);
        return binding != null && binding.roomId().equals(roomId);
    }

    public SessionBinding getSessionBinding(String sessionId) {
        return sessionId == null ? null : sessions.get(sessionId);
    }

    public void bindSession(String sessionId, UUID roomId, UUID userId) {
        sessions.put(sessionId, new SessionBinding(roomId, userId));
    }

    public SessionBinding unbindSession(String sessionId) {
        return sessionId == null ? null : sessions.remove(sessionId);
    }

    public GameRoom getRoom(UUID roomId) {
        return roomId == null ? null : rooms.get(roomId);
    }

    public GameRoom findByInviteCode(String rawCode) {
        if (rawCode == null) {
            return null;
        }
        UUID roomId = inviteCodes.get(rawCode.trim().toUpperCase(Locale.ROOT));
        return roomId == null ? null : rooms.get(roomId);
    }

    public long countHostedRooms(UUID userId) {
        return rooms.values().stream()
                .filter(room -> !room.isClosed() && userId.equals(room.hostUserId()))
                .count();
    }

    public List<GameRoom> listPublicRooms(GameType filter) {
        return rooms.values().stream()
                .filter(room -> !room.isClosed()
                        && "PUBLIC".equals(room.visibility())
                        && (filter == null || room.gameType() == filter))
                .sorted(Comparator
                        .comparingInt((GameRoom r) -> statusOrder(r.status()))
                        .thenComparing(GameRoom::createdAt, Comparator.reverseOrder()))
                .toList();
    }

    public List<GameRoom> listAllActiveRooms() {
        return rooms.values().stream()
                .filter(room -> !room.isClosed())
                .sorted(Comparator
                        .comparingInt((GameRoom r) -> statusOrder(r.status()))
                        .thenComparing(GameRoom::createdAt, Comparator.reverseOrder()))
                .toList();
    }

    public int activeRoomCount() {
        return (int) rooms.values().stream().filter(room -> !room.isClosed()).count();
    }

    private static int statusOrder(GameRoomStatus status) {
        return switch (status) {
            case WAITING -> 0;
            case PLAYING -> 1;
            case FINISHED -> 2;
        };
    }

    public GameRoom createRoom(GameType gameType, GameMode mode, String name, String visibility,
                               int turnSeconds, Map<String, Object> config,
                               UUID hostUserId, String hostDisplayName) {
        return createRoom(gameType, mode, name, visibility, turnSeconds, config, hostUserId, hostDisplayName, 2);
    }

    public GameRoom createRoom(GameType gameType, GameMode mode, String name, String visibility,
                               int turnSeconds, Map<String, Object> config,
                               UUID hostUserId, String hostDisplayName, int maxPlayers) {
        if (rooms.size() >= MAX_ACTIVE_ROOMS) {
            pruneIdleRooms();
            if (rooms.size() >= MAX_ACTIVE_ROOMS) {
                return null;
            }
        }
        UUID roomId = UUID.randomUUID();
        String code = allocateInviteCode(roomId);
        GameRoom room = new GameRoom(roomId, gameType, mode, name, visibility, code, turnSeconds,
                config, hostUserId, hostDisplayName, clock.instant(), maxPlayers);
        rooms.put(roomId, room);
        return room;
    }

    public void closeRoom(GameRoom room) {
        room.markClosed();
        room.cancelAllTimers();
        rooms.remove(room.id(), room);
        inviteCodes.remove(room.inviteCode(), room.id());
    }

    public void pruneIdleRooms() {
        Instant now = clock.instant();
        for (GameRoom room : rooms.values()) {
            room.lock().lock();
            try {
                if (room.isClosed()) {
                    rooms.remove(room.id(), room);
                    inviteCodes.remove(room.inviteCode(), room.id());
                    continue;
                }
                Instant emptyAt = room.emptySince();
                if (emptyAt != null && !emptyAt.plus(IDLE_EXPIRY).isAfter(now)) {
                    closeRoom(room);
                }
            } finally {
                room.lock().unlock();
            }
        }
    }

    private String allocateInviteCode(UUID roomId) {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder(INVITE_LENGTH);
            for (int i = 0; i < INVITE_LENGTH; i++) {
                sb.append(INVITE_CHARS.charAt(random.nextInt(INVITE_CHARS.length())));
            }
            String candidate = sb.toString();
            if (inviteCodes.putIfAbsent(candidate, roomId) == null) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to allocate unique invite code");
    }
}
