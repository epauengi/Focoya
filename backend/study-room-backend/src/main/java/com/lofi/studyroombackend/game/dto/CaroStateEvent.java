package com.lofi.studyroombackend.game.dto;

import com.lofi.studyroombackend.game.CaroCell;
import com.lofi.studyroombackend.game.CaroGameStatus;
import com.lofi.studyroombackend.game.CaroMark;
import com.lofi.studyroombackend.game.CaroRule;
import com.lofi.studyroombackend.game.CaroWinReason;

import java.util.List;
import java.util.UUID;

public record CaroStateEvent(
        String type,
        UUID roomId,
        long revision,
        String name,
        String visibility,
        String inviteCode,
        CaroRule rule,
        int turnSeconds,
        CaroGameStatus status,
        UUID hostUserId,
        CaroSeatInfo playerX,
        CaroSeatInfo playerO,
        List<CaroSpectatorInfo> spectators,
        int[][] board,
        int moveCount,
        CaroMark currentTurn,
        Long turnDeadlineEpochMs,
        CaroLastMove lastMove,
        CaroMark winner,
        CaroWinReason winReason,
        List<CaroCell> winningLine,
        int scoreX,
        int scoreO,
        int draws
) {
    public static final String TYPE = "CARO_STATE";

    public CaroStateEvent {
        spectators = spectators == null ? List.of() : List.copyOf(spectators);
        winningLine = winningLine == null ? List.of() : List.copyOf(winningLine);
    }
}
