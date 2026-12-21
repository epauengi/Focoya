package com.lofi.studyroombackend.game.engine.dto;

import java.util.UUID;

public record GameSeatInfo(
        UUID userId,
        String displayName,
        String avatarKey,
        boolean ready,
        boolean connected,
        boolean rematchRequested,
        boolean bot,
        String botDifficulty
) {
    public GameSeatInfo(
            UUID userId,
            String displayName,
            String avatarKey,
            boolean ready,
            boolean connected,
            boolean rematchRequested
    ) {
        this(userId, displayName, avatarKey, ready, connected, rematchRequested, false, null);
    }
}
