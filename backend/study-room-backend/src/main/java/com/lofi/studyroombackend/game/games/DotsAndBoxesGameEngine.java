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

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Dots and Boxes on a 5x5 dot grid (4x4 = 16 boxes) inspired by kaokai-ui/dots-and-boxes.
 */
@Component
public class DotsAndBoxesGameEngine implements GameEngine {
    public static final int BOXES = 4;

    public static final class DotsAndBoxesState {
        private final int[][] horizontal = new int[BOXES + 1][BOXES];
        private final int[][] vertical = new int[BOXES][BOXES + 1];
        private final int[][] boxes = new int[BOXES][BOXES];
        private int scoreP1;
        private int scoreP2;
        private PlayerSlot currentTurn;
        private Map<String, Object> lastEdge;
        private List<Map<String, Integer>> lastClaimedBoxes = List.of();

        public DotsAndBoxesState(PlayerSlot startingPlayer) {
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.DOTS_AND_BOXES;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.DOTS_AND_BOXES,
                "Nối ô vuông",
                "Chiến thuật",
                "Nối các cạnh trên lưới 5×5 điểm. Hoàn thành ô vuông để ghi điểm và đi tiếp.",
                GameMode.TURN_BASED,
                "2–4 phút",
                false,
                20,
                List.of(15, 20, 30, 45),
                Map.of()
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return new DotsAndBoxesState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        DotsAndBoxesState state = (DotsAndBoxesState) rawState;
        if (!"CLAIM_EDGE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("orientation") || !payload.has("row") || !payload.has("col")
                || !payload.get("orientation").isTextual()
                || !payload.get("row").isInt() || !payload.get("col").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu thông tin cạnh cần nối.");
        }

        String orientation = payload.get("orientation").asText().trim().toUpperCase(Locale.ROOT);
        int row = payload.get("row").asInt();
        int col = payload.get("col").asInt();

        if ("H".equals(orientation)) {
            if (row < 0 || row > BOXES || col < 0 || col >= BOXES) {
                return ActionResult.rejected("OUT_OF_BOUNDS", "Cạnh ngang không hợp lệ.");
            }
            if (state.horizontal[row][col] != 0) {
                return ActionResult.rejected("EDGE_TAKEN", "Cạnh này đã được nối.");
            }
            state.horizontal[row][col] = actor.value();
        } else if ("V".equals(orientation)) {
            if (row < 0 || row >= BOXES || col < 0 || col > BOXES) {
                return ActionResult.rejected("OUT_OF_BOUNDS", "Cạnh dọc không hợp lệ.");
            }
            if (state.vertical[row][col] != 0) {
                return ActionResult.rejected("EDGE_TAKEN", "Cạnh này đã được nối.");
            }
            state.vertical[row][col] = actor.value();
        } else {
            return ActionResult.rejected("INVALID_PAYLOAD", "Hướng cạnh phải là H hoặc V.");
        }

        state.lastEdge = Map.of("orientation", orientation, "row", row, "col", col, "slot", actor.name());

        List<Map<String, Integer>> claimed = new ArrayList<>();
        if ("H".equals(orientation)) {
            if (row > 0 && claimBoxIfComplete(state, row - 1, col, actor)) {
                claimed.add(Map.of("row", row - 1, "col", col));
            }
            if (row < BOXES && claimBoxIfComplete(state, row, col, actor)) {
                claimed.add(Map.of("row", row, "col", col));
            }
        } else {
            if (col > 0 && claimBoxIfComplete(state, row, col - 1, actor)) {
                claimed.add(Map.of("row", row, "col", col - 1));
            }
            if (col < BOXES && claimBoxIfComplete(state, row, col, actor)) {
                claimed.add(Map.of("row", row, "col", col));
            }
        }
        state.lastClaimedBoxes = List.copyOf(claimed);

        if (state.scoreP1 + state.scoreP2 >= BOXES * BOXES) {
            state.currentTurn = null;
            if (state.scoreP1 > state.scoreP2) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (state.scoreP2 > state.scoreP1) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        if (claimed.isEmpty()) {
            state.currentTurn = actor.opposite();
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        DotsAndBoxesState state = (DotsAndBoxesState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        DotsAndBoxesState state = (DotsAndBoxesState) rawState;
        Map<String, Object> view = new HashMap<>();
        view.put("size", BOXES);
        view.put("horizontal", copyGrid(state.horizontal));
        view.put("vertical", copyGrid(state.vertical));
        view.put("boxes", copyGrid(state.boxes));
        view.put("lastEdge", state.lastEdge);
        view.put("lastClaimedBoxes", state.lastClaimedBoxes);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((DotsAndBoxesState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        DotsAndBoxesState state = (DotsAndBoxesState) rawState;
        return new int[]{state.scoreP1, state.scoreP2};
    }

    private static boolean claimBoxIfComplete(DotsAndBoxesState state, int br, int bc, PlayerSlot actor) {
        if (state.boxes[br][bc] != 0) {
            return false;
        }
        boolean complete = state.horizontal[br][bc] != 0
                && state.horizontal[br + 1][bc] != 0
                && state.vertical[br][bc] != 0
                && state.vertical[br][bc + 1] != 0;
        if (!complete) {
            return false;
        }
        state.boxes[br][bc] = actor.value();
        if (actor == PlayerSlot.P1) {
            state.scoreP1++;
        } else {
            state.scoreP2++;
        }
        return true;
    }

    private static int[][] copyGrid(int[][] src) {
        int[][] copy = new int[src.length][];
        for (int i = 0; i < src.length; i++) {
            copy[i] = src[i].clone();
        }
        return copy;
    }
}
