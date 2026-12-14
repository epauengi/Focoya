package com.lofi.studyroombackend.game.dto;

import com.lofi.studyroombackend.game.CaroGameStatus;
import com.lofi.studyroombackend.game.CaroRule;

import java.time.Instant;
import java.util.UUID;

public record CaroRoomSummaryResponse(
        UUID id,
        String name,
        String visibility,
        String inviteCode,
        CaroRule rule,
        int turnSeconds,
        CaroGameStatus status,
        UUID hostUserId,
        String hostDisplayName,
        CaroSeatInfo playerX,
        CaroSeatInfo playerO,
        int spectatorCount,
        int scoreX,
        int scoreO,
        int draws,
        Instant createdAt
) {}
