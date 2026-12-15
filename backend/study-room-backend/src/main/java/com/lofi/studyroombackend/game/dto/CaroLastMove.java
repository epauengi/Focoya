package com.lofi.studyroombackend.game.dto;

import com.lofi.studyroombackend.game.CaroMark;

import java.time.Instant;

public record CaroLastMove(
        int row,
        int col,
        CaroMark mark,
        int moveNumber,
        Instant playedAt
) {}
