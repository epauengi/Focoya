package com.lofi.studyroombackend.game.engine.dto;

import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameRoomStatus;
import com.lofi.studyroombackend.game.engine.GameType;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record GameRoomSummaryResponse(
        UUID id,
        GameType gameType,
        GameMode mode,
        String name,
        String visibility,
        String inviteCode,
        int turnSeconds,
        Map<String, Object> config,
        GameRoomStatus status,
        UUID hostUserId,
        String hostDisplayName,
        GameSeatInfo player1,
        GameSeatInfo player2,
        int spectatorCount,
        int scoreP1,
        int scoreP2,
        int draws,
        Instant createdAt
) {
    public GameRoomSummaryResponse {
        config = config == null ? Map.of() : Map.copyOf(config);
    }
}
