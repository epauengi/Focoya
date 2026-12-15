package com.lofi.studyroombackend.game.engine;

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

        public SeatState(UUID userId, String displayName, String avatarKey, boolean connected) {
            this.userId = userId;
            this.displayName = displayName;
            this.avatarKey = avatarKey;
            this.connected = connected;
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

        public void syncProfile(String displayName, String avatarKey) {
            this.displayName = displayName;
            this.avatarKey = avatarKey;
        }

        public GameSeatInfo toDto() {
            return new GameSeatInfo(userId, displayName, avatarKey, ready, connected, rematchRequested);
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
        private SeatState player1;
        private SeatState player2;
        private final Map<UUID, Participant> participants = new LinkedHashMap<>();
        private final List<UUID> spectators = new ArrayList<>();

        private Object gameState;
        private PlayerSlot startingSlot = PlayerSlot.P1;
        private Long turnDeadlineEpochMs;
        private PlayerSlot winner;
        private GameWinReason winReason;
        private int scoreP1;
        private int scoreP2;
        private int draws;

        private long turnGeneration;
        private ScheduledFuture<?> turnTimerFuture;
        private ScheduledFuture<?> engineTickFuture;
        private final Map<PlayerSlot, ScheduledFuture<?>> disconnectTimers = new HashMap<>();
        private final Deque<UUID> seenActionOrder = new ArrayDeque<>(MAX_ACTION_DEDUP);
        private final Set<UUID> seenActionIds = new HashSet<>();

        private long nextChatSeq = 1L;
        private final Deque<GameChatMessage> chatHistory = new ArrayDeque<>(MAX_CHAT_HISTORY);
        private final Map<ChatDedupKey, GameChatMessage> chatDedup = new HashMap<>();
        private final Map<UUID, Deque<Instant>> chatRateLimits = new HashMap<>();

        public GameRoom(UUID id, GameType gameType, GameMode mode, String name, String visibility,
                        String inviteCode, int turnSeconds, Map<String, Object> config,
                        UUID hostUserId, String hostDisplayName, Instant createdAt) {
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
        public SeatState player1() { return player1; }
        public void setPlayer1(SeatState player1) { this.player1 = player1; }
        public SeatState player2() { return player2; }
        public void setPlayer2(SeatState player2) { this.player2 = player2; }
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
        }
        public PlayerSlot startingSlot() { return startingSlot; }
        public void setStartingSlot(PlayerSlot startingSlot) { this.startingSlot = startingSlot; }
        public Long turnDeadlineEpochMs() { return turnDeadlineEpochMs; }
        public void setTurnDeadlineEpochMs(Long turnDeadlineEpochMs) { this.turnDeadlineEpochMs = turnDeadlineEpochMs; }
        public PlayerSlot winner() { return winner; }
        public void setWinner(PlayerSlot winner) { this.winner = winner; }
        public GameWinReason winReason() { return winReason; }
        public void setWinReason(GameWinReason winReason) { this.winReason = winReason; }
        public int scoreP1() { return scoreP1; }
        public void incrementScoreP1() { this.scoreP1++; }
        public int scoreP2() { return scoreP2; }
        public void incrementScoreP2() { this.scoreP2++; }
        public int draws() { return draws; }
        public void incrementDraws() { this.draws++; }
        public long turnGeneration() { return turnGeneration; }
        public long nextTurnGeneration() { return ++turnGeneration; }
        public void setTurnTimerFuture(ScheduledFuture<?> turnTimerFuture) { this.turnTimerFuture = turnTimerFuture; }
        public void setEngineTickFuture(ScheduledFuture<?> engineTickFuture) { this.engineTickFuture = engineTickFuture; }
        public Map<PlayerSlot, ScheduledFuture<?>> disconnectTimers() { return disconnectTimers; }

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
            if (player1 != null && player1.userId().equals(userId)) return player1;
            if (player2 != null && player2.userId().equals(userId)) return player2;
            return null;
        }

        public PlayerSlot slotOf(UUID userId) {
            if (player1 != null && player1.userId().equals(userId)) return PlayerSlot.P1;
            if (player2 != null && player2.userId().equals(userId)) return PlayerSlot.P2;
            return null;
        }

        public SeatState seatFor(PlayerSlot slot) {
            return slot == PlayerSlot.P1 ? player1 : player2;
        }

        public void setSeatFor(PlayerSlot slot, SeatState state) {
            if (slot == PlayerSlot.P1) {
                this.player1 = state;
            } else {
                this.player2 = state;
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
            for (ScheduledFuture<?> future : disconnectTimers.values()) {
                future.cancel(false);
            }
            disconnectTimers.clear();
        }

        public Deque<GameChatMessage> chatHistory() { return chatHistory; }
        public Map<ChatDedupKey, GameChatMessage> chatDedup() { return chatDedup; }
        public Map<UUID, Deque<Instant>> chatRateLimits() { return chatRateLimits; }
        public long nextChatSequence() { return nextChatSeq++; }

        public GameRoomSummaryResponse toSummary(boolean includeInviteCode) {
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
                    player1 == null ? null : player1.toDto(),
                    player2 == null ? null : player2.toDto(),
                    spectators.size(),
                    scoreP1,
                    scoreP2,
                    draws,
                    createdAt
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
            int[] inMatch = gameState == null ? null : engine.inMatchScores(gameState);
            int inMatchP1 = inMatch != null && inMatch.length >= 2 ? inMatch[0] : 0;
            int inMatchP2 = inMatch != null && inMatch.length >= 2 ? inMatch[1] : 0;
            Map<String, Object> publicState = gameState == null
                    ? Map.of()
                    : engine.toPublicView(gameState, viewerSlot);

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
                    player1 == null ? null : player1.toDto(),
                    player2 == null ? null : player2.toDto(),
                    spectatorDtos,
                    turn,
                    turnDeadlineEpochMs,
                    winner,
                    winReason,
                    scoreP1,
                    scoreP2,
                    draws,
                    inMatchP1,
                    inMatchP2,
                    publicState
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
        if (rooms.size() >= MAX_ACTIVE_ROOMS) {
            pruneIdleRooms();
            if (rooms.size() >= MAX_ACTIVE_ROOMS) {
                return null;
            }
        }
        UUID roomId = UUID.randomUUID();
        String code = allocateInviteCode(roomId);
        GameRoom room = new GameRoom(roomId, gameType, mode, name, visibility, code, turnSeconds,
                config, hostUserId, hostDisplayName, clock.instant());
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
