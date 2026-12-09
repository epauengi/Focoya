package com.lofi.studyroombackend.game.engine;

public record ScheduledTickRequest(
        String tickType,
        long delayMs,
        long token
) {}
