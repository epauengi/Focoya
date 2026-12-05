package com.lofi.studyroombackend.realtime;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class RoomChatRegistryTest {
    private static final class MutableClock extends Clock {
        private Instant current;

        MutableClock(Instant initial) {
            this.current = initial;
        }

        void advance(Duration duration) {
            current = current.plus(duration);
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }

    private static PresenceRegistry.Member member(UUID userId, String name) {
        return new PresenceRegistry.Member(userId, name, "avatar-1", PresenceRegistry.Status.STUDYING);
    }

    @Test
    void historyBoundedAt50PreservesSequenceOrderingAndEvictsOldDedup() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-05T10:00:00Z"));
        RoomChatRegistry registry = new RoomChatRegistry(clock, 100, 100);
        UUID roomId = UUID.randomUUID();
        List<UUID> senderIds = new ArrayList<>();
        List<UUID> msgIds = new ArrayList<>();

        for (int i = 1; i <= 55; i++) {
            UUID senderId = UUID.randomUUID();
            UUID clientMsgId = UUID.randomUUID();
            senderIds.add(senderId);
            msgIds.add(clientMsgId);
            var outcome = registry.submit(roomId, member(senderId, "U" + i), clientMsgId, "msg-" + i, m -> {});
            assertThat(outcome.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
            assertThat(outcome.message().sequence()).isEqualTo(i);
        }

        List<RoomChatMessage> history = registry.history(roomId, list -> {});
        assertThat(history).hasSize(50);
        assertThat(history.getFirst().sequence()).isEqualTo(6);
        assertThat(history.getFirst().content()).isEqualTo("msg-6");
        assertThat(history.getLast().sequence()).isEqualTo(55);
        assertThat(history.getLast().content()).isEqualTo("msg-55");

        // Retained message #55 deduplicates
        var retainedDup = registry.submit(roomId, member(senderIds.get(54), "U55"), msgIds.get(54), "msg-55", m -> {});
        assertThat(retainedDup.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.DUPLICATE);
        assertThat(retainedDup.message().sequence()).isEqualTo(55);

        // Evicted message #1 is no longer in dedup index and becomes sequence #56
        var evictedRetry = registry.submit(roomId, member(senderIds.get(0), "U1"), msgIds.get(0), "msg-1", m -> {});
        assertThat(evictedRetry.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(evictedRetry.message().sequence()).isEqualTo(56);
    }

    @Test
    void dedupScopedBySenderRoomAndClientIdAndMismatchRejectedWithoutRateLimit() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-05T10:00:00Z"));
        RoomChatRegistry registry = new RoomChatRegistry(clock, 100, 100);
        UUID roomA = UUID.randomUUID();
        UUID roomB = UUID.randomUUID();
        UUID alice = UUID.randomUUID();
        UUID bob = UUID.randomUUID();
        UUID sharedClientId = UUID.randomUUID();
        List<RoomChatMessage> broadcasts = new ArrayList<>();

        var first = registry.submit(roomA, member(alice, "Alice"), sharedClientId, "hello", broadcasts::add);
        assertThat(first.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(broadcasts).hasSize(1);

        // Same sender + room + id + content -> DUPLICATE, no extra broadcast
        var dup = registry.submit(roomA, member(alice, "Alice"), sharedClientId, "hello", broadcasts::add);
        assertThat(dup.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.DUPLICATE);
        assertThat(dup.message()).isEqualTo(first.message());
        assertThat(broadcasts).hasSize(1);

        // Same sender + room + id + different content -> MISMATCH
        var mismatch = registry.submit(roomA, member(alice, "Alice"), sharedClientId, "tampered", broadcasts::add);
        assertThat(mismatch.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.MISMATCH);
        assertThat(broadcasts).hasSize(1);

        // Different sender same room + id -> ACCEPTED
        var bobMsg = registry.submit(roomA, member(bob, "Bob"), sharedClientId, "hello", broadcasts::add);
        assertThat(bobMsg.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(bobMsg.message().sequence()).isEqualTo(2);

        // Same sender different room same id -> ACCEPTED
        var roomBMsg = registry.submit(roomB, member(alice, "Alice"), sharedClientId, "hello", broadcasts::add);
        assertThat(roomBMsg.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(roomBMsg.message().sequence()).isEqualTo(1);
    }

    @Test
    void rateLimitEnforces5Per10SecondsAcrossRoomsAndAllowsDupRetriesWithoutQuota() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-05T10:00:00Z"));
        RoomChatRegistry registry = new RoomChatRegistry(clock, 100, 100);
        UUID roomA = UUID.randomUUID();
        UUID roomB = UUID.randomUUID();
        UUID alice = UUID.randomUUID();
        UUID lastAcceptedId = null;

        for (int i = 1; i <= 5; i++) {
            clock.advance(Duration.ofSeconds(1));
            lastAcceptedId = UUID.randomUUID();
            UUID targetRoom = (i % 2 == 0) ? roomB : roomA;
            var outcome = registry.submit(targetRoom, member(alice, "Alice"), lastAcceptedId, "m" + i, m -> {});
            assertThat(outcome.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        }

        // Duplicate retry at full quota still succeeds as DUPLICATE
        var dupAtFullQuota = registry.submit(roomA, member(alice, "Alice"), lastAcceptedId, "m5", m -> {});
        assertThat(dupAtFullQuota.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.DUPLICATE);

        // 6th new message within 10s window of 1st message (at t+5s -> oldest expires at t+11s -> 6s remaining)
        var limited = registry.submit(roomA, member(alice, "Alice"), UUID.randomUUID(), "m6", m -> {});
        assertThat(limited.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.RATE_LIMITED);
        assertThat(limited.retryAfterSeconds()).isBetween(1, 10);
        assertThat(limited.retryAfterSeconds()).isEqualTo(6);

        // Advance to t+11s (10s after 1st message sent at t+1s) -> quota opens
        clock.advance(Duration.ofSeconds(6));
        var allowedAgain = registry.submit(roomA, member(alice, "Alice"), UUID.randomUUID(), "m6", m -> {});
        assertThat(allowedAgain.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
    }

    @Test
    void idleRoomsExpireAt30MinutesAndHardCapsBoundMemoryFailClosedForActiveRateCounters() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-05T10:00:00Z"));
        RoomChatRegistry registry = new RoomChatRegistry(clock, 2, 2);
        UUID room1 = UUID.randomUUID();
        UUID room2 = UUID.randomUUID();
        UUID room3 = UUID.randomUUID();
        UUID u1 = UUID.randomUUID();
        UUID u2 = UUID.randomUUID();
        UUID u3 = UUID.randomUUID();

        assertThat(registry.submit(room1, member(u1, "U1"), UUID.randomUUID(), "r1", m -> {}).status())
                .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(registry.submit(room2, member(u2, "U2"), UUID.randomUUID(), "r2", m -> {}).status())
                .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(registry.trackedRoomCount()).isEqualTo(2);
        assertThat(registry.trackedRateLimitCount()).isEqualTo(2);

        // Rate cap fails closed while u1 and u2 are actively inside 10s window (does not evict live rate counters)
        var capBlocked = registry.submit(room3, member(u3, "U3"), UUID.randomUUID(), "r3-blocked", m -> {});
        assertThat(capBlocked.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.RATE_LIMITED);
        assertThat(capBlocked.retryAfterSeconds()).isBetween(1, 10);
        assertThat(registry.trackedRateLimitCount()).isEqualTo(2);
        // u1's live counter is still intact and still enforces 5/10s
        for (int i = 2; i <= 5; i++) {
            assertThat(registry.submit(room1, member(u1, "U1"), UUID.randomUUID(), "u1-" + i, m -> {}).status())
                    .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        }
        assertThat(registry.submit(room1, member(u1, "U1"), UUID.randomUUID(), "u1-6", m -> {}).status())
                .isEqualTo(RoomChatRegistry.OutcomeStatus.RATE_LIMITED);

        // After 10s rate window expires, expired counters are pruned and room3/u3 succeeds while room cap evicts LRU room2/room1
        clock.advance(Duration.ofSeconds(10));
        assertThat(registry.submit(room3, member(u3, "U3"), UUID.randomUUID(), "r3", m -> {}).status())
                .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(registry.trackedRoomCount()).isLessThanOrEqualTo(2);
        assertThat(registry.trackedRateLimitCount()).isLessThanOrEqualTo(2);
        assertThat(registry.history(room2, l -> {})).isEmpty();
        assertThat(registry.history(room3, l -> {})).hasSize(1);

        // Before 30m idle -> still present
        clock.advance(Duration.ofMinutes(29));
        registry.pruneExpired();
        assertThat(registry.history(room3, l -> {})).hasSize(1);

        // At 30m idle -> pruned
        clock.advance(Duration.ofMinutes(1));
        registry.pruneExpired();
        assertThat(registry.trackedRoomCount()).isZero();
        assertThat(registry.trackedRateLimitCount()).isZero();
        assertThat(registry.history(room3, l -> {})).isEmpty();
    }

    @Test
    void rateLimitedSubmitToNewRoomDoesNotAllocateOrEvictExistingRooms() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-05T10:00:00Z"));
        RoomChatRegistry registry = new RoomChatRegistry(clock, 2, 100);
        UUID room1 = UUID.randomUUID();
        UUID room2 = UUID.randomUUID();
        UUID newRoom = UUID.randomUUID();
        UUID spammer = UUID.randomUUID();
        UUID other = UUID.randomUUID();

        for (int i = 1; i <= 5; i++) {
            assertThat(registry.submit(room1, member(spammer, "Spammer"), UUID.randomUUID(), "s" + i, m -> {}).status())
                    .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        }
        assertThat(registry.submit(room2, member(other, "Other"), UUID.randomUUID(), "keep", m -> {}).status())
                .isEqualTo(RoomChatRegistry.OutcomeStatus.ACCEPTED);
        assertThat(registry.trackedRoomCount()).isEqualTo(2);

        // 6th message from spammer targeting newRoom is rate-limited BEFORE room allocation/eviction
        var rejected = registry.submit(newRoom, member(spammer, "Spammer"), UUID.randomUUID(), "evict-attempt", m -> {});
        assertThat(rejected.status()).isEqualTo(RoomChatRegistry.OutcomeStatus.RATE_LIMITED);
        assertThat(registry.trackedRoomCount()).isEqualTo(2);
        assertThat(registry.history(room1, l -> {})).hasSize(5);
        assertThat(registry.history(room2, l -> {})).hasSize(1);
        assertThat(registry.history(newRoom, l -> {})).isEmpty();
    }

    @Test
    void concurrentRoomSubmissionsMaintainStrictPerRoomAppendAndBroadcastOrder() throws Exception {
        RoomChatRegistry registry = new RoomChatRegistry(Clock.systemUTC(), 100, 100);
        UUID roomA = UUID.randomUUID();
        UUID roomB = UUID.randomUUID();
        List<RoomChatMessage> broadcastsA = new CopyOnWriteArrayList<>();
        List<RoomChatMessage> broadcastsB = new CopyOnWriteArrayList<>();
        CountDownLatch start = new CountDownLatch(1);
        int perRoomCount = 30;

        try (var executor = Executors.newFixedThreadPool(8)) {
            List<Callable<Void>> tasks = new ArrayList<>();
            for (int i = 0; i < perRoomCount; i++) {
                int idx = i;
                tasks.add(() -> {
                    assertThat(start.await(5, TimeUnit.SECONDS)).isTrue();
                    registry.submit(roomA, member(UUID.randomUUID(), "A" + idx),
                            UUID.randomUUID(), "a-" + idx, broadcastsA::add);
                    return null;
                });
                tasks.add(() -> {
                    assertThat(start.await(5, TimeUnit.SECONDS)).isTrue();
                    registry.submit(roomB, member(UUID.randomUUID(), "B" + idx),
                            UUID.randomUUID(), "b-" + idx, broadcastsB::add);
                    return null;
                });
            }
            var futures = tasks.stream().map(executor::submit).toList();
            start.countDown();
            for (var future : futures) {
                future.get(5, TimeUnit.SECONDS);
            }
        }

        assertThat(broadcastsA).hasSize(perRoomCount);
        assertThat(broadcastsB).hasSize(perRoomCount);
        for (int i = 0; i < perRoomCount; i++) {
            assertThat(broadcastsA.get(i).sequence()).isEqualTo(i + 1);
            assertThat(broadcastsA.get(i).roomId()).isEqualTo(roomA);
            assertThat(broadcastsB.get(i).sequence()).isEqualTo(i + 1);
            assertThat(broadcastsB.get(i).roomId()).isEqualTo(roomB);
        }
    }
}
