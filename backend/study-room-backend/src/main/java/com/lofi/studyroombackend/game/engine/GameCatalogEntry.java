package com.lofi.studyroombackend.game.engine;

import java.util.List;
import java.util.Map;

public record GameCatalogEntry(
        GameType id,
        String name,
        String category,
        String shortDescription,
        GameMode mode,
        String estimatedDuration,
        boolean hasHiddenState,
        int defaultTurnSeconds,
        List<Integer> allowedTurnSeconds,
        Map<String, Object> defaultConfig
) {
    public GameCatalogEntry {
        allowedTurnSeconds = allowedTurnSeconds == null ? List.of() : List.copyOf(allowedTurnSeconds);
        defaultConfig = defaultConfig == null ? Map.of() : Map.copyOf(defaultConfig);
    }
}
