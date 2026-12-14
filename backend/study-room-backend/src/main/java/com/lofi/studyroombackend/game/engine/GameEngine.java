package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Map;

/**
 * Contract for every 1v1 mini-game plugged into the Shared Game Engine.
 */
public interface GameEngine {

    GameType type();

    GameCatalogEntry catalogEntry();

    Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig);

    Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now);

    default ScheduledTickRequest initialTick(Object state) {
        return null;
    }

    ActionResult applyAction(Object state, PlayerSlot actor, String actionType, JsonNode payload, Instant now);

    default ActionResult onScheduledTick(Object state, String tickType, long token, Instant now) {
        return ActionResult.noop();
    }

    ActionResult onTimeout(Object state, Instant now);

    Map<String, Object> toPublicView(Object state, PlayerSlot viewer);

    default boolean hasHiddenState() {
        return false;
    }

    PlayerSlot currentTurn(Object state);

    default Long customDeadlineEpochMs(Object state) {
        return null;
    }

    default int[] inMatchScores(Object state) {
        return null;
    }
}
