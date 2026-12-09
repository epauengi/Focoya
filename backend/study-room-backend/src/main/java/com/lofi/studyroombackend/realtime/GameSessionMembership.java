package com.lofi.studyroombackend.realtime;

import java.util.UUID;

/**
 * Allows STOMP security interceptors in {@code realtime} to verify membership in
 * game rooms without creating a compile-time dependency on the {@code game} package.
 */
public interface GameSessionMembership {
    boolean containsSession(String sessionId, UUID roomId);
}
