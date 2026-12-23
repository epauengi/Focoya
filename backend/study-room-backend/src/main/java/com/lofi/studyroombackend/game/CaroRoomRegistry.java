package com.lofi.studyroombackend.game;

import com.lofi.studyroombackend.game.dto.CaroChatMessage;
import com.lofi.studyroombackend.game.dto.CaroLastMove;
import com.lofi.studyroombackend.game.dto.CaroRoomSummaryResponse;
import com.lofi.studyroombackend.game.dto.CaroSeatInfo;
import com.lofi.studyroombackend.game.dto.CaroSpectatorInfo;
import com.lofi.studyroombackend.game.dto.CaroStateEvent;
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
public class CaroRoomRegistry implements GameSessionMembership {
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

        public CaroSeatInfo toDto() {
            return new CaroSeatInfo(userId, displayName, avatarKey, ready, connected, rematchRequested);
        }
    }

    public static final class CaroRoom {
        private final ReentrantLock lock = new ReentrantLock();
        private final UUID id;
        private final String name;
        private final String visibility;
        private final String inviteCode;
        private final CaroRule rule;
        private final int turnSeconds;
        private final Instant createdAt;

        private volatile UUID hostUserId;
        private String hostDisplayName;
        private boolean hasEverJoined;
        private volatile boolean closed;
        private Instant emptySince;
        private long revision = 1L;
        private volatile CaroGameStatus status = CaroGameStatus.WAITING;
        private SeatState playerX;
        private SeatState playerO;
        private final Map<UUID, Participant> participants = new LinkedHashMap<>();
        private final List<UUID> spectators = new ArrayList<>();

        private int[][] board = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        private int moveCount;
        private CaroMark startingMark = CaroMark.X;
        private CaroMark currentTurn;
        private Long turnDeadlineEpochMs;
        private CaroLastMove lastMove;
        private CaroMark winner;
        private CaroWinReason winReason;
        private List<CaroCell> winningLine = List.of();
        private int scoreX;
        private int scoreO;
        private int draws;

        private ScheduledFuture<?> turnTimerFuture;
        private final Map<CaroMark, ScheduledFuture<?>> disconnectTimers = new HashMap<>();
        private final Deque<UUID> seenActionOrder = new ArrayDeque<>(MAX_ACTION_DEDUP);
        private final Set<UUID> seenActionIds = new HashSet<>();

        private long nextChatSeq = 1L;
        private final Deque<CaroChatMessage> chatHistory = new ArrayDeque<>(MAX_CHAT_HISTORY);
        private final Map<ChatDedupKey, CaroChatMessage> chatDedup = new HashMap<>();
        private final Map<UUID, Deque<Instant>> chatRateLimits = new HashMap<>();

        public CaroRoom(UUID id, String name, String visibility, String inviteCode, CaroRule rule,
                        int turnSeconds, UUID hostUserId, String hostDisplayName, Instant createdAt) {
            this.id = id;
            this.name = name;
            this.visibility = visibility;
            this.inviteCode = inviteCode;
            this.rule = rule;
            this.turnSeconds = turnSeconds;
            this.hostUserId = hostUserId;
            this.hostDisplayName = hostDisplayName;
            this.createdAt = createdAt;
            this.emptySince = createdAt;
        }

        public ReentrantLock lock() { return lock; }
        public UUID id() { return id; }
        public String name() { return name; }
        public String visibility() { return visibility; }
        public String inviteCode() { return inviteCode; }
        public CaroRule rule() { return rule; }
        public int turnSeconds() { return turnSeconds; }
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
        public CaroGameStatus status() { return status; }
        public void setStatus(CaroGameStatus status) { this.status = status; }
        public SeatState playerX() { return playerX; }
        public void setPlayerX(SeatState playerX) { this.playerX = playerX; }
        public SeatState playerO() { return playerO; }
        public void setPlayerO(SeatState playerO) { this.playerO = playerO; }
        public Map<UUID, Participant> participants() { return participants; }
        public List<UUID> spectators() { return spectators; }
        public int[][] board() { return board; }
        public void resetBoard() {
            this.board = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
            this.moveCount = 0;
            this.lastMove = null;
            this.winner = null;
            this.winReason = null;
            this.winningLine = List.of();
            this.seenActionOrder.clear();
            this.seenActionIds.clear();
        }
        public int moveCount() { return moveCount; }
        public void incrementMoveCount() { this.moveCount++; }
        public CaroMark startingMark() { return startingMark; }
        public void setStartingMark(CaroMark startingMark) { this.startingMark = startingMark; }
        public CaroMark currentTurn() { return currentTurn; }
        public void setCurrentTurn(CaroMark currentTurn) { this.currentTurn = currentTurn; }
        public Long turnDeadlineEpochMs() { return turnDeadlineEpochMs; }
        public void setTurnDeadlineEpochMs(Long turnDeadlineEpochMs) { this.turnDeadlineEpochMs = turnDeadlineEpochMs; }
        public CaroLastMove lastMove() { return lastMove; }
        public void setLastMove(CaroLastMove lastMove) { this.lastMove = lastMove; }
        public CaroMark winner() { return winner; }
        public void setWinner(CaroMark winner) { this.winner = winner; }
        public CaroWinReason winReason() { return winReason; }
        public void setWinReason(CaroWinReason winReason) { this.winReason = winReason; }
        public List<CaroCell> winningLine() { return winningLine; }
        public void setWinningLine(List<CaroCell> winningLine) { this.winningLine = winningLine == null ? List.of() : List.copyOf(winningLine); }
        public int scoreX() { return scoreX; }
        public void incrementScoreX() { this.scoreX++; }
        public int scoreO() { return scoreO; }
        public void incrementScoreO() { this.scoreO++; }
        public int draws() { return draws; }
        public void incrementDraws() { this.draws++; }
        public ScheduledFuture<?> turnTimerFuture() { return turnTimerFuture; }
        public void setTurnTimerFuture(ScheduledFuture<?> turnTimerFuture) { this.turnTimerFuture = turnTimerFuture; }
        public Map<CaroMark, ScheduledFuture<?>> disconnectTimers() { return disconnectTimers; }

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
            if (playerX != null && playerX.userId().equals(userId)) return playerX;
            if (playerO != null && playerO.userId().equals(userId)) return playerO;
            return null;
        }

        public CaroMark markOf(UUID userId) {
            if (playerX != null && playerX.userId().equals(userId)) return CaroMark.X;
            if (playerO != null && playerO.userId().equals(userId)) return CaroMark.O;
            return null;
        }

        public SeatState seatFor(CaroMark mark) {
            return mark == CaroMark.X ? playerX : playerO;
        }

        public void setSeatFor(CaroMark mark, SeatState state) {
            if (mark == CaroMark.X) {
                this.playerX = state;
            } else {
                this.playerO = state;
            }
        }

        public void cancelTurnTimer() {
            if (turnTimerFuture != null) {
                turnTimerFuture.cancel(false);
                turnTimerFuture = null;
            }
        }

        public void cancelDisconnectTimer(CaroMark mark) {
            ScheduledFuture<?> future = disconnectTimers.remove(mark);
            if (future != null) {
                future.cancel(false);
            }
        }

        public void cancelAllTimers() {
            cancelTurnTimer();
            for (ScheduledFuture<?> future : disconnectTimers.values()) {
                future.cancel(false);
            }
            disconnectTimers.clear();
        }

        public Deque<CaroChatMessage> chatHistory() { return chatHistory; }
        public Map<ChatDedupKey, CaroChatMessage> chatDedup() { return chatDedup; }
        public Map<UUID, Deque<Instant>> chatRateLimits() { return chatRateLimits; }
        public long nextChatSequence() { return nextChatSeq++; }

        public CaroRoomSummaryResponse toSummary(boolean includeInviteCode) {
            return new CaroRoomSummaryResponse(
                    id,
                    name,
                    visibility,
                    includeInviteCode ? inviteCode : null,
                    rule,
                    turnSeconds,
                    status,
                    hostUserId,
                    hostDisplayName,
                    playerX == null ? null : playerX.toDto(),
                    playerO == null ? null : playerO.toDto(),
                    spectators.size(),
                    scoreX,
                    scoreO,
                    draws,
                    createdAt
            );
        }

        public CaroStateEvent toStateEvent(boolean includeInviteCode) {
            int[][] boardCopy = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
            for (int r = 0; r < CaroRulesEngine.BOARD_SIZE; r++) {
                System.arraycopy(board[r], 0, boardCopy[r], 0, CaroRulesEngine.BOARD_SIZE);
            }
            List<CaroSpectatorInfo> spectatorDtos = new ArrayList<>(spectators.size());
            for (UUID specId : spectators) {
                Participant participant = participants.get(specId);
                if (participant != null) {
                    spectatorDtos.add(new CaroSpectatorInfo(participant.userId(), participant.displayName(), participant.avatarKey()));
                }
            }
            return new CaroStateEvent(
                    CaroStateEvent.TYPE,
                    id,
                    revision,
                    name,
                    visibility,
                    includeInviteCode ? inviteCode : null,
                    rule,
                    turnSeconds,
                    status,
                    hostUserId,
                    playerX == null ? null : playerX.toDto(),
                    playerO == null ? null : playerO.toDto(),
                    spectatorDtos,
                    boardCopy,
                    moveCount,
                    currentTurn,
                    turnDeadlineEpochMs,
                    lastMove,
                    winner,
                    winReason,
                    winningLine,
                    scoreX,
                    scoreO,
                    draws
            );
        }
    }

    private final Clock clock;
    private final SecureRandom random = new SecureRandom();
    private final ConcurrentMap<UUID, CaroRoom> rooms = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, UUID> inviteCodes = new ConcurrentHashMap<>();
    private final ConcurrentMap<String, SessionBinding> sessions = new ConcurrentHashMap<>();

    public CaroRoomRegistry() {
        this(Clock.systemUTC());
    }

    public CaroRoomRegistry(Clock clock) {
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

    public CaroRoom getRoom(UUID roomId) {
        return roomId == null ? null : rooms.get(roomId);
    }

    public CaroRoom findByInviteCode(String rawCode) {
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

    public int activeRoomCount() {
        return rooms.size();
    }

    public List<CaroRoom> listPublicRooms() {
        return rooms.values().stream()
                .filter(room -> !room.isClosed() && "PUBLIC".equals(room.visibility()))
                .sorted(Comparator
                        .comparingInt((CaroRoom r) -> statusOrder(r.status()))
                        .thenComparing(CaroRoom::createdAt, Comparator.reverseOrder()))
                .toList();
    }

    public List<CaroRoom> listAllActiveRooms() {
        return rooms.values().stream()
                .filter(room -> !room.isClosed())
                .sorted(Comparator
                        .comparingInt((CaroRoom r) -> statusOrder(r.status()))
                        .thenComparing(CaroRoom::createdAt, Comparator.reverseOrder()))
                .toList();
    }

    private static int statusOrder(CaroGameStatus status) {
        return switch (status) {
            case WAITING -> 0;
            case PLAYING -> 1;
            case FINISHED -> 2;
        };
    }

    public CaroRoom createRoom(String name, String visibility, CaroRule rule, int turnSeconds,
                               UUID hostUserId, String hostDisplayName) {
        if (rooms.size() >= MAX_ACTIVE_ROOMS) {
            pruneIdleRooms();
            if (rooms.size() >= MAX_ACTIVE_ROOMS) {
                return null;
            }
        }
        UUID roomId = UUID.randomUUID();
        String code = allocateInviteCode(roomId);
        CaroRoom room = new CaroRoom(roomId, name, visibility, code, rule, turnSeconds,
                hostUserId, hostDisplayName, clock.instant());
        rooms.put(roomId, room);
        return room;
    }

    public void closeRoom(CaroRoom room) {
        room.markClosed();
        room.cancelAllTimers();
        rooms.remove(room.id(), room);
        inviteCodes.remove(room.inviteCode(), room.id());
    }

    public void pruneIdleRooms() {
        Instant now = clock.instant();
        for (CaroRoom room : rooms.values()) {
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
