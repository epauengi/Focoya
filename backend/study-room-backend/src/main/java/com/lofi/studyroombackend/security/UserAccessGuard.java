package com.lofi.studyroombackend.security;

import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import com.lofi.studyroombackend.repository.UserRepository;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@Component
public class UserAccessGuard {

    private static final Duration CACHE_TTL = Duration.ofSeconds(60);

    public enum Status {
        ALLOWED,
        NOT_FOUND,
        SUSPENDED,
        REVOKED
    }

    public record AccessDecision(Status status, UserRole role, String reason, Instant suspendedUntil) {
        public boolean allowed() {
            return status == Status.ALLOWED;
        }
    }

    private record Snapshot(
            UserRole role,
            UserStatus status,
            Instant suspendedUntil,
            String suspensionReason,
            int tokenVersion,
            Instant cachedAt
    ) {}

    private final UserRepository userRepository;
    private final ConcurrentMap<UUID, Snapshot> cache = new ConcurrentHashMap<>();

    public UserAccessGuard(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public AccessDecision validate(UUID userId, Integer tokenVersionClaim) {
        if (userId == null) {
            return new AccessDecision(Status.NOT_FOUND, null, "Tài khoản không hợp lệ", null);
        }
        Instant now = Instant.now();
        Snapshot snapshot = cache.get(userId);
        if (snapshot == null || snapshot.cachedAt().plus(CACHE_TTL).isBefore(now)) {
            Optional<UserEntity> found = userRepository.findById(userId);
            if (found.isEmpty()) {
                cache.remove(userId);
                return new AccessDecision(Status.NOT_FOUND, null, "Tài khoản không còn tồn tại", null);
            }
            UserEntity user = found.get();
            snapshot = new Snapshot(
                    user.getRole(),
                    user.getStatus(),
                    user.getSuspendedUntil(),
                    user.getSuspensionReason(),
                    user.getTokenVersion(),
                    now
            );
            cache.put(userId, snapshot);
        }

        if (snapshot.status() == UserStatus.SUSPENDED) {
            if (snapshot.suspendedUntil() == null || snapshot.suspendedUntil().isAfter(now)) {
                return new AccessDecision(
                        Status.SUSPENDED,
                        snapshot.role(),
                        snapshot.suspensionReason(),
                        snapshot.suspendedUntil()
                );
            }
        }

        if (tokenVersionClaim != null && tokenVersionClaim != snapshot.tokenVersion()) {
            return new AccessDecision(Status.REVOKED, snapshot.role(), "Phiên đăng nhập đã bị thu hồi", null);
        }

        return new AccessDecision(Status.ALLOWED, snapshot.role(), null, null);
    }

    public void evict(UUID userId) {
        if (userId != null) {
            cache.remove(userId);
        }
    }

    public void clearCache() {
        cache.clear();
    }
}
