package com.lofi.studyroombackend.game.engine.dto;

import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameRoomStatus;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record GameStateEvent(
        String type,
        UUID roomId,
        GameType gameType,
        long revision,
        String name,
        String visibility,
        String inviteCode,
        boolean hiddenState,
        GameMode mode,
        int turnSeconds,
        Map<String, Object> config,
        GameRoomStatus status,
        UUID hostUserId,
        GameSeatInfo player1,
        GameSeatInfo player2,
        List<GameSpectatorInfo> spectators,
        PlayerSlot currentTurn,
        Long turnDeadlineEpochMs,
        PlayerSlot winner,
        GameWinReason winReason,
        int scoreP1,
        int scoreP2,
        int draws,
        int inMatchScoreP1,
        int inMatchScoreP2,
        Map<String, Object> state,
        int maxPlayers,
        Map<String, GameSeatInfo> seats,
        Map<String, Integer> scores,
        Map<String, Integer> inMatchScores
) {
    public static final String TYPE = "GAME_STATE";

    public GameStateEvent {
        config = config == null ? Map.of() : Map.copyOf(config);
        spectators = spectators == null ? List.of() : List.copyOf(spectators);
        state = state == null ? Map.of() : state;
        seats = seats == null ? Map.of() : Collections.unmodifiableMap(new LinkedHashMap<>(seats));
        scores = scores == null ? Map.of() : Map.copyOf(scores);
        inMatchScores = inMatchScores == null ? Map.of() : Map.copyOf(inMatchScores);
        if (maxPlayers < 2) {
            maxPlayers = 2;
        }
    }
}
