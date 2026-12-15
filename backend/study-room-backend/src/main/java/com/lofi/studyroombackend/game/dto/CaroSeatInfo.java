package com.lofi.studyroombackend.game.dto;

import java.util.UUID;

public record CaroSeatInfo(
        UUID userId,
        String displayName,
        String avatarKey,
        boolean ready,
        boolean connected,
        boolean rematchRequested
) {}
