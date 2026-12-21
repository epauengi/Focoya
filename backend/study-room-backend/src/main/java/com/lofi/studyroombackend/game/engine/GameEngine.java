package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Contract for every mini-game plugged into the Shared Game Engine (2 to 4 players).
 */
public interface GameEngine {

    GameType type();

    GameCatalogEntry catalogEntry();

    Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig);

    Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now);

    default Object createInitialState(Map<String, Object> config, List<PlayerSlot> activePlayers,
                                        PlayerSlot startingPlayer, Instant now) {
        return createInitialState(config, startingPlayer, now);
    }

    default ScheduledTickRequest initialTick(Object state) {
        return null;
    }

    ActionResult applyAction(Object state, PlayerSlot actor, String actionType, JsonNode payload, Instant now);

    default ActionResult onPlayerEliminated(Object state, PlayerSlot eliminated, GameWinReason reason, Instant now) {
        return ActionResult.finished(eliminated.opposite(), reason);
    }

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

    default Map<PlayerSlot, Integer> inMatchScoresBySlot(Object state) {
        int[] raw = inMatchScores(state);
        if (raw == null || raw.length < 2) {
            return Map.of();
        }
        Map<PlayerSlot, Integer> map = new EnumMap<>(PlayerSlot.class);
        map.put(PlayerSlot.P1, raw[0]);
        map.put(PlayerSlot.P2, raw[1]);
        return map;
    }
}
