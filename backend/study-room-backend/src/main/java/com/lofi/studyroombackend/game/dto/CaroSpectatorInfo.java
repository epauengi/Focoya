package com.lofi.studyroombackend.game.dto;

import java.util.UUID;

public record CaroSpectatorInfo(
        UUID userId,
        String displayName,
        String avatarKey
) {}
