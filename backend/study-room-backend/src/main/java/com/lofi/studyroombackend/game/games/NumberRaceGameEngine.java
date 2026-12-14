package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameCatalogEntry;
import com.lofi.studyroombackend.game.engine.GameEngine;
import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Simultaneous 1-25 Schulte-table race inspired by off-border/schulte.
 */
@Component
public class NumberRaceGameEngine implements GameEngine {
    public static final int GRID_CELLS = 25;
    public static final int MATCH_SECONDS = 90;
    private static final SecureRandom RANDOM = new SecureRandom();

    public static final class NumberRaceState {
        private final List<Integer> board = new ArrayList<>(GRID_CELLS);
        private int progressP1 = 0;
        private int progressP2 = 0;
        private long deadlineEpochMs;

        public NumberRaceState(Instant now) {
            this(now, MATCH_SECONDS);
        }

        public NumberRaceState(Instant now, int matchSeconds) {
            for (int n = 1; n <= GRID_CELLS; n++) {
                board.add(n);
            }
            Collections.shuffle(board, RANDOM);
            this.deadlineEpochMs = now.plusSeconds(matchSeconds).toEpochMilli();
        }
    }

    @Override
    public GameType type() {
        return GameType.NUMBER_RACE;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.NUMBER_RACE,
                "Đua tìm số 1–25",
                "Tốc độ",
                "Cùng tìm và bấm theo thứ tự từ 1 đến 25 trên bảng Schulte 5×5 nhanh hơn đối thủ.",
                GameMode.SIMULTANEOUS,
                "1–2 phút",
                false,
                MATCH_SECONDS,
                List.of(60, 90, 120),
                Map.of()
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        int matchSeconds = MATCH_SECONDS;
        if (config != null && config.get("turnSeconds") instanceof Number num) {
            int candidate = num.intValue();
            if (candidate >= 30 && candidate <= 300) {
                matchSeconds = candidate;
            }
        }
        return new NumberRaceState(now, matchSeconds);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        NumberRaceState state = (NumberRaceState) rawState;
        if (!"TAP".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (payload == null || !payload.has("index") || !payload.get("index").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu vị trí ô số.");
        }
        int index = payload.get("index").asInt();
        if (index < 0 || index >= GRID_CELLS) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Vị trí ô không hợp lệ.");
        }

        int number = state.board.get(index);
        int expected = (actor == PlayerSlot.P1 ? state.progressP1 : state.progressP2) + 1;
        if (number != expected) {
            return ActionResult.rejected("WRONG_NUMBER", "Cần bấm đúng số " + expected + ".");
        }

        if (actor == PlayerSlot.P1) {
            state.progressP1 = expected;
        } else {
            state.progressP2 = expected;
        }

        if (expected >= GRID_CELLS) {
            return ActionResult.finished(actor, GameWinReason.COMPLETED_FIRST);
        }
        return ActionResult.ok(false);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        NumberRaceState state = (NumberRaceState) rawState;
        if (state.progressP1 > state.progressP2) {
            return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
        }
        if (state.progressP2 > state.progressP1) {
            return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
        }
        return ActionResult.finished(null, GameWinReason.DRAW);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        NumberRaceState state = (NumberRaceState) rawState;
        Map<String, Object> view = new HashMap<>();
        view.put("board", List.copyOf(state.board));
        view.put("progressP1", state.progressP1);
        view.put("progressP2", state.progressP2);
        view.put("target", GRID_CELLS);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return null;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        return ((NumberRaceState) rawState).deadlineEpochMs;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        NumberRaceState state = (NumberRaceState) rawState;
        return new int[]{state.progressP1, state.progressP2};
    }
}
