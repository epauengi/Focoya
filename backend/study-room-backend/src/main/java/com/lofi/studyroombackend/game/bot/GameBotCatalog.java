package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.game.engine.GameType;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

@Component
public class GameBotCatalog {
    private final Map<GameType, GameBotStrategy> strategies = new EnumMap<>(GameType.class);

    public GameBotCatalog(List<GameBotStrategy> registeredStrategies) {
        for (GameBotStrategy strategy : registeredStrategies) {
            GameBotStrategy prev = strategies.put(strategy.type(), strategy);
            if (prev != null) {
                throw new IllegalStateException("Duplicate bot strategy registered for " + strategy.type());
            }
        }
    }

    public GameBotStrategy get(GameType type) {
        return type == null ? null : strategies.get(type);
    }

    public boolean supports(GameType type) {
        return get(type) != null;
    }

    public int count() {
        return strategies.size();
    }
}
