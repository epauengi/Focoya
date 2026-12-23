package com.lofi.studyroombackend.realtime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;

@Component
public class RoomChatRegistry {
    public static final int MAX_HISTORY_PER_ROOM = 50;
    public static final int RATE_LIMIT_MAX_MESSAGES = 5;
    public static final Duration RATE_LIMIT_WINDOW = Duration.ofSeconds(10);
    public static final Duration ROOM_IDLE_EXPIRY = Duration.ofMinutes(30);
    public static final int MAX_TRACKED_ROOMS = 2_000;
    public static final int MAX_RATE_LIMIT_USERS = 10_000;
    public static final Duration CLEANUP_INTERVAL = Duration.ofMinutes(5);

    private record DedupKey(UUID senderId, UUID clientMessageId) {}

    private static final class RoomBucket {
        private Instant lastActivityAt;
        private long nextSequence = 1L;
        private final Deque<RoomChatMessage> messages = new ArrayDeque<>(MAX_HISTORY_PER_ROOM);
        private final Map<DedupKey, RoomChatMessage> dedupIndex = new HashMap<>();

        private RoomBucket(Instant createdAt) {
            this.lastActivityAt = createdAt;
        }
    }

    private static final class UserRateBucket {
        private final Deque<Instant> acceptedAt = new ArrayDeque<>(RATE_LIMIT_MAX_MESSAGES);
    }

    public enum OutcomeStatus {
        ACCEPTED,
        DUPLICATE,
        MISMATCH,
        RATE_LIMITED
    }

    public record SendOutcome(OutcomeStatus status, RoomChatMessage message, int retryAfterSeconds) {
        static SendOutcome accepted(RoomChatMessage message) {
            return new SendOutcome(OutcomeStatus.ACCEPTED, message, 0);
        }

        static SendOutcome duplicate(RoomChatMessage message) {
            return new SendOutcome(OutcomeStatus.DUPLICATE, message, 0);
        }

        static SendOutcome mismatch() {
            return new SendOutcome(OutcomeStatus.MISMATCH, null, 0);
        }

        static SendOutcome rateLimited(int retryAfterSeconds) {
            return new SendOutcome(OutcomeStatus.RATE_LIMITED, null, retryAfterSeconds);
        }
    }

    // ponytail: single JVM only; replace with shared chat store/broker before scaling replicas.
    // Single lock keeps history, dedup, rate limiting, and append+broadcast ordering atomic without deadlock.
    private final Clock clock;
    private final int maxTrackedRooms;
    private final int maxRateLimitUsers;
    private final Map<UUID, RoomBucket> rooms = new LinkedHashMap<>(16, 0.75f, true);
    private final Map<UUID, UserRateBucket> rateLimits = new HashMap<>();

    @Autowired
    public RoomChatRegistry() {
        this(Clock.systemUTC(), MAX_TRACKED_ROOMS, MAX_RATE_LIMIT_USERS);
    }

    public RoomChatRegistry(Clock clock, int maxTrackedRooms, int maxRateLimitUsers) {
        if (maxTrackedRooms < 1 || maxRateLimitUsers < 1) {
            throw new IllegalArgumentException("Caps must be positive");
        }
        this.clock = Objects.requireNonNull(clock);
        this.maxTrackedRooms = maxTrackedRooms;
        this.maxRateLimitUsers = maxRateLimitUsers;
    }

    public synchronized SendOutcome submit(UUID roomId, PresenceRegistry.Member sender, UUID clientMessageId,
                                           String content, Consumer<RoomChatMessage> onAccepted) {
        Objects.requireNonNull(roomId);
        Objects.requireNonNull(sender);
        Objects.requireNonNull(clientMessageId);
        Objects.requireNonNull(content);
        Objects.requireNonNull(onAccepted);

        Instant now = clock.instant();
        RoomBucket bucket = rooms.get(roomId);
        if (bucket != null && isRoomExpired(bucket, now)) {
            rooms.remove(roomId);
            bucket = null;
        }

        if (bucket != null) {
            DedupKey dedupKey = new DedupKey(sender.userId(), clientMessageId);
            RoomChatMessage existing = bucket.dedupIndex.get(dedupKey);
            if (existing != null) {
                if (existing.content().equals(content)) {
                    return SendOutcome.duplicate(existing);
                }
                return SendOutcome.mismatch();
            }
        }

        int retryAfter = tryConsumeRateLimit(sender.userId(), now);
        if (retryAfter > 0) {
            return SendOutcome.rateLimited(retryAfter);
        }

        if (bucket == null) {
            bucket = createRoomBucket(roomId, now);
        }

        DedupKey dedupKey = new DedupKey(sender.userId(), clientMessageId);
        RoomChatMessage created = new RoomChatMessage(
                UUID.randomUUID(),
                roomId,
                sender.userId(),
                sender.displayName(),
                sender.avatarKey(),
                content,
                now,
                bucket.nextSequence++,
                clientMessageId
        );

        if (bucket.messages.size() >= MAX_HISTORY_PER_ROOM) {
            RoomChatMessage evicted = bucket.messages.removeFirst();
            bucket.dedupIndex.remove(new DedupKey(evicted.senderId(), evicted.clientMessageId()));
        }
        bucket.messages.addLast(created);
        bucket.dedupIndex.put(dedupKey, created);
        bucket.lastActivityAt = now;

        onAccepted.accept(created);
        return SendOutcome.accepted(created);
    }

    public synchronized List<RoomChatMessage> history(UUID roomId, Consumer<List<RoomChatMessage>> onHistory) {
        Objects.requireNonNull(roomId);
        Objects.requireNonNull(onHistory);

        Instant now = clock.instant();
        RoomBucket bucket = rooms.get(roomId);
        if (bucket == null) {
            onHistory.accept(List.of());
            return List.of();
        }
        if (isRoomExpired(bucket, now)) {
            rooms.remove(roomId);
            onHistory.accept(List.of());
            return List.of();
        }
        List<RoomChatMessage> snapshot = List.copyOf(bucket.messages);
        onHistory.accept(snapshot);
        return snapshot;
    }

    public synchronized void pruneExpired() {
        Instant now = clock.instant();
        pruneRoomsLocked(now);
        pruneRateLimitsLocked(now);
    }

    public synchronized int trackedRoomCount() {
        return rooms.size();
    }

    public synchronized List<RoomChatMessage> peekMessages(UUID roomId) {
        if (roomId == null) {
            return List.of();
        }
        Instant now = clock.instant();
        RoomBucket bucket = rooms.get(roomId);
        if (bucket == null) {
            return List.of();
        }
        if (isRoomExpired(bucket, now)) {
            rooms.remove(roomId);
            return List.of();
        }
        return List.copyOf(bucket.messages);
    }

    public synchronized int clearRoom(UUID roomId) {
        if (roomId == null) {
            return 0;
        }
        RoomBucket removed = rooms.remove(roomId);
        return removed == null ? 0 : removed.messages.size();
    }

    public synchronized int trackedRateLimitCount() {
        return rateLimits.size();
    }

    private RoomBucket createRoomBucket(UUID roomId, Instant now) {
        if (rooms.size() >= maxTrackedRooms) {
            pruneRoomsLocked(now);
            while (rooms.size() >= maxTrackedRooms && !rooms.isEmpty()) {
                Iterator<Map.Entry<UUID, RoomBucket>> lru = rooms.entrySet().iterator();
                lru.next();
                lru.remove();
            }
        }

        RoomBucket created = new RoomBucket(now);
        rooms.put(roomId, created);
        return created;
    }

    private int tryConsumeRateLimit(UUID userId, Instant now) {
        UserRateBucket bucket = rateLimits.get(userId);
        if (bucket != null) {
            pruneUserTimestamps(bucket, now);
            if (bucket.acceptedAt.size() >= RATE_LIMIT_MAX_MESSAGES) {
                return retryAfterSeconds(bucket.acceptedAt.peekFirst(), now);
            }
            bucket.acceptedAt.addLast(now);
            return 0;
        }

        if (rateLimits.size() >= maxRateLimitUsers) {
            pruneRateLimitsLocked(now);
            if (rateLimits.size() >= maxRateLimitUsers) {
                // Fail closed when all slots are actively within window so attackers cannot bypass limits by rotating IDs.
                return (int) RATE_LIMIT_WINDOW.toSeconds();
            }
        }

        UserRateBucket created = new UserRateBucket();
        created.acceptedAt.addLast(now);
        rateLimits.put(userId, created);
        return 0;
    }

    private void pruneRoomsLocked(Instant now) {
        Iterator<Map.Entry<UUID, RoomBucket>> it = rooms.entrySet().iterator();
        while (it.hasNext()) {
            if (isRoomExpired(it.next().getValue(), now)) {
                it.remove();
            }
        }
    }

    private void pruneRateLimitsLocked(Instant now) {
        Iterator<Map.Entry<UUID, UserRateBucket>> it = rateLimits.entrySet().iterator();
        while (it.hasNext()) {
            UserRateBucket bucket = it.next().getValue();
            pruneUserTimestamps(bucket, now);
            if (bucket.acceptedAt.isEmpty()) {
                it.remove();
            }
        }
    }

    private static void pruneUserTimestamps(UserRateBucket bucket, Instant now) {
        while (!bucket.acceptedAt.isEmpty()
                && !bucket.acceptedAt.peekFirst().plus(RATE_LIMIT_WINDOW).isAfter(now)) {
            bucket.acceptedAt.removeFirst();
        }
    }

    private static int retryAfterSeconds(Instant oldestAccepted, Instant now) {
        long remainingMillis = Duration.between(now, oldestAccepted.plus(RATE_LIMIT_WINDOW)).toMillis();
        return (int) Math.max(1L, Math.min(10L, (remainingMillis + 999L) / 1000L));
    }

    private static boolean isRoomExpired(RoomBucket bucket, Instant now) {
        return !bucket.lastActivityAt.plus(ROOM_IDLE_EXPIRY).isAfter(now);
    }
}
