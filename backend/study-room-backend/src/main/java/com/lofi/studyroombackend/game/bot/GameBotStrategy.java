package com.lofi.studyroombackend.game.bot;

import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;

import java.util.Map;
import java.util.Optional;
import java.util.random.RandomGenerator;

/**
 * Strategy contract for server-authoritative game bots.
 * Implementations receive strictly the per-viewer publicView to prevent hidden-state cheating.
 */
public interface GameBotStrategy {
    GameType type();

    Optional<BotDecision> decide(
            Map<String, Object> publicView,
            PlayerSlot botSlot,
            BotDifficulty difficulty,
            Map<String, Object> memory,
            RandomGenerator rng
    );
}
