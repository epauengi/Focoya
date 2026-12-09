package com.lofi.studyroombackend.game.engine;

import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

@Component
public class GameEngineCatalog {

    private final Map<GameType, GameEngine> engines = new EnumMap<>(GameType.class);

    public GameEngineCatalog(List<GameEngine> registeredEngines) {
        for (GameEngine engine : registeredEngines) {
            GameEngine previous = engines.put(engine.type(), engine);
            if (previous != null) {
                throw new IllegalStateException("Duplicate game engine registered for " + engine.type());
            }
        }
    }

    public GameEngine get(GameType type) {
        return type == null ? null : engines.get(type);
    }

    public List<GameCatalogEntry> listCatalog() {
        return engines.values().stream()
                .map(GameEngine::catalogEntry)
                .sorted(Comparator.comparingInt(entry -> entry.id().ordinal()))
                .toList();
    }
}
