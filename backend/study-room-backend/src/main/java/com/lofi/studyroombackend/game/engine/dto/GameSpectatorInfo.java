package com.lofi.studyroombackend.game.engine.dto;

import java.util.UUID;

public record GameSpectatorInfo(
        UUID userId,
        String displayName,
        String avatarKey
) {}
