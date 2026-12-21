package com.lofi.studyroombackend.game.bot;

import java.util.Locale;

public enum BotDifficulty {
    EASY,
    MEDIUM,
    HARD;

    public static BotDifficulty fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return MEDIUM;
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "EASY" -> EASY;
            case "MEDIUM" -> MEDIUM;
            case "HARD" -> HARD;
            default -> throw new IllegalArgumentException("Độ khó Bot không hợp lệ (EASY, MEDIUM hoặc HARD).");
        };
    }
}
