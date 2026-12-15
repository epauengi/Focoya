package com.lofi.studyroombackend.game.engine.dto;

import java.util.UUID;

public record GameSeatInfo(
        UUID userId,
        String displayName,
        String avatarKey,
        boolean ready,
        boolean connected,
        boolean rematchRequested
) {}
