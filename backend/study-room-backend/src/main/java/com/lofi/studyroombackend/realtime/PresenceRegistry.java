package com.lofi.studyroombackend.realtime;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Component
public class PresenceRegistry {
    public enum Status { STUDYING, BREAK, IDLE }

    public record Member(UUID userId, String displayName, String avatarKey, Status status) {}
    public record Snapshot(UUID roomId, long revision, List<Member> users) {
        public Snapshot {
            users = List.copyOf(users);
        }
    }

    private record Location(UUID roomId, UUID userId) {}

    private static class Entry {
        private Member member;
        private final Set<String> sessions = new HashSet<>();

        private Entry(Member member) {
            this.member = member;
        }
    }

    // ponytail: single JVM only; use shared presence + broker before adding replicas.
    // One lock makes unique-user capacity checks and session cleanup atomic.
    private final Map<UUID, Map<UUID, Entry>> rooms = new HashMap<>();
    private final Map<String, Location> sessions = new HashMap<>();
    private long revision;

    public synchronized Snapshot join(String sessionId, UUID roomId, UUID userId,
                                      String displayName, String avatarKey, int maxSlots) {
        Objects.requireNonNull(sessionId);
        Objects.requireNonNull(roomId);
        Objects.requireNonNull(userId);
        Location current = sessions.get(sessionId);
        if (current != null) {
            if (!current.equals(new Location(roomId, userId))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "ALREADY_IN_ROOM");
            }
            return snapshot(roomId);
        }
        Map<UUID, Entry> members = rooms.get(roomId);
        if ((members == null || !members.containsKey(userId))
                && (members == null ? 0 : members.size()) >= maxSlots) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "ROOM_FULL");
        }
        members = rooms.computeIfAbsent(roomId, ignored -> new HashMap<>());
        Entry entry = members.computeIfAbsent(userId,
                ignored -> new Entry(new Member(userId, displayName, avatarKey, Status.IDLE)));
        entry.sessions.add(sessionId);
        sessions.put(sessionId, new Location(roomId, userId));
        revision++;
        return snapshot(roomId);
    }

    public synchronized Snapshot leave(String sessionId, UUID roomId) {
        Location location = sessions.get(sessionId);
        if (location == null || !location.roomId().equals(roomId)) {
            return null;
        }
        sessions.remove(sessionId);
        Map<UUID, Entry> members = rooms.get(roomId);
        Entry entry = members.get(location.userId());
        entry.sessions.remove(sessionId);
        if (entry.sessions.isEmpty()) {
            members.remove(location.userId());
        }
        if (members.isEmpty()) {
            rooms.remove(roomId);
        }
        revision++;
        return snapshot(roomId);
    }

    public synchronized Snapshot disconnect(String sessionId) {
        Location location = sessions.get(sessionId);
        return location == null ? null : leave(sessionId, location.roomId());
    }

    public synchronized Snapshot updateStatus(String sessionId, UUID roomId, Status status) {
        Objects.requireNonNull(status);
        if (!contains(sessionId, roomId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_JOINED");
        }
        Entry entry = rooms.get(roomId).get(sessions.get(sessionId).userId());
        Member previous = entry.member;
        if (previous.status() != status) {
            entry.member = new Member(previous.userId(), previous.displayName(), previous.avatarKey(), status);
            revision++;
        }
        return snapshot(roomId);
    }

    public synchronized List<Snapshot> updateAvatarKey(UUID userId, String avatarKey) {
        if (userId == null) {
            return List.of();
        }
        List<Snapshot> updated = new java.util.ArrayList<>();
        for (Map.Entry<UUID, Map<UUID, Entry>> roomEntry : rooms.entrySet()) {
            Entry entry = roomEntry.getValue().get(userId);
            if (entry != null && !Objects.equals(entry.member.avatarKey(), avatarKey)) {
                Member previous = entry.member;
                entry.member = new Member(previous.userId(), previous.displayName(), avatarKey, previous.status());
                revision++;
                updated.add(snapshot(roomEntry.getKey()));
            }
        }
        return updated;
    }

    public synchronized boolean contains(String sessionId, UUID roomId) {
        Location location = sessions.get(sessionId);
        return location != null && location.roomId().equals(roomId);
    }

    public synchronized Optional<Member> member(String sessionId, UUID roomId, UUID expectedUserId) {
        if (sessionId == null || roomId == null || expectedUserId == null) {
            return Optional.empty();
        }
        Location location = sessions.get(sessionId);
        if (location == null || !location.roomId().equals(roomId) || !location.userId().equals(expectedUserId)) {
            return Optional.empty();
        }
        Map<UUID, Entry> members = rooms.get(roomId);
        Entry entry = members == null ? null : members.get(location.userId());
        return entry == null ? Optional.empty() : Optional.of(entry.member);
    }

    public synchronized boolean containsUser(UUID roomId, UUID userId) {
        if (roomId == null || userId == null) {
            return false;
        }
        Map<UUID, Entry> members = rooms.get(roomId);
        return members != null && members.containsKey(userId);
    }

    public record RemovalResult(List<Snapshot> snapshots, Set<String> sessionIds) {}

    public synchronized int totalOnlineUsers() {
        int total = 0;
        for (Map<UUID, Entry> members : rooms.values()) {
            total += members.size();
        }
        return total;
    }

    public synchronized int activeRoomCount() {
        return rooms.size();
    }

    public synchronized Map<UUID, Integer> onlineCountByRoom() {
        Map<UUID, Integer> result = new HashMap<>();
        for (Map.Entry<UUID, Map<UUID, Entry>> entry : rooms.entrySet()) {
            result.put(entry.getKey(), entry.getValue().size());
        }
        return result;
    }

    public synchronized RemovalResult removeUserFromRoom(UUID roomId, UUID userId) {
        if (roomId == null || userId == null) {
            return new RemovalResult(List.of(), Set.of());
        }
        Map<UUID, Entry> members = rooms.get(roomId);
        if (members == null) {
            return new RemovalResult(List.of(), Set.of());
        }
        Entry removed = members.remove(userId);
        if (removed == null) {
            return new RemovalResult(List.of(), Set.of());
        }
        Set<String> removedSessions = new HashSet<>(removed.sessions);
        for (String sid : removedSessions) {
            sessions.remove(sid);
        }
        if (members.isEmpty()) {
            rooms.remove(roomId);
        }
        revision++;
        return new RemovalResult(List.of(snapshot(roomId)), removedSessions);
    }

    public synchronized RemovalResult removeUserFromAllRooms(UUID userId) {
        if (userId == null) {
            return new RemovalResult(List.of(), Set.of());
        }
        List<Snapshot> updated = new java.util.ArrayList<>();
        Set<String> removedSessions = new HashSet<>();
        java.util.Iterator<Map.Entry<UUID, Map<UUID, Entry>>> it = rooms.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<UUID, Map<UUID, Entry>> roomEntry = it.next();
            Entry removed = roomEntry.getValue().remove(userId);
            if (removed != null) {
                removedSessions.addAll(removed.sessions);
                for (String sid : removed.sessions) {
                    sessions.remove(sid);
                }
                if (roomEntry.getValue().isEmpty()) {
                    it.remove();
                }
                revision++;
                updated.add(snapshot(roomEntry.getKey()));
            }
        }
        return new RemovalResult(updated, removedSessions);
    }

    public synchronized RemovalResult clearRoom(UUID roomId) {
        if (roomId == null) {
            return new RemovalResult(List.of(), Set.of());
        }
        Map<UUID, Entry> removedMembers = rooms.remove(roomId);
        if (removedMembers == null || removedMembers.isEmpty()) {
            return new RemovalResult(List.of(), Set.of());
        }
        Set<String> removedSessions = new HashSet<>();
        for (Entry entry : removedMembers.values()) {
            removedSessions.addAll(entry.sessions);
            for (String sid : entry.sessions) {
                sessions.remove(sid);
            }
        }
        revision++;
        return new RemovalResult(List.of(new Snapshot(roomId, revision, List.of())), removedSessions);
    }

    public synchronized int countOnline(UUID roomId) {
        Map<UUID, Entry> members = rooms.get(roomId);
        return members == null ? 0 : members.size();
    }

    public synchronized Snapshot snapshot(UUID roomId) {
        Map<UUID, Entry> members = rooms.get(roomId);
        List<Member> users = members == null ? List.of() : members.values().stream()
                .map(entry -> entry.member)
                .sorted(java.util.Comparator.comparing(Member::userId))
                .toList();
        return new Snapshot(roomId, revision, users);
    }
}
