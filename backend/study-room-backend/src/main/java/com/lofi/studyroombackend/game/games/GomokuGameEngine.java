package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.lofi.studyroombackend.game.CaroCell;
import com.lofi.studyroombackend.game.CaroMark;
import com.lofi.studyroombackend.game.CaroRule;
import com.lofi.studyroombackend.game.CaroRulesEngine;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameCatalogEntry;
import com.lofi.studyroombackend.game.engine.GameEngine;
import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class GomokuGameEngine implements GameEngine {

    private final CaroRulesEngine rulesEngine;

    public GomokuGameEngine(CaroRulesEngine rulesEngine) {
        this.rulesEngine = rulesEngine;
    }

    public static final class GomokuState {
        private final CaroRule rule;
        private final int[][] board = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        private int moveCount;
        private PlayerSlot currentTurn;
        private Map<String, Object> lastMove;
        private List<Map<String, Integer>> winningLine = List.of();

        public GomokuState(CaroRule rule, PlayerSlot startingPlayer) {
            this.rule = rule;
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.GOMOKU;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.GOMOKU,
                "Cờ Caro 15×15",
                "Chiến thuật",
                "Xếp 5 quân liên tiếp trên bàn gỗ 15×15 với luật chặn 2 đầu hoặc tự do.",
                GameMode.TURN_BASED,
                "3–5 phút",
                false,
                30,
                List.of(15, 30, 45, 60),
                Map.of("rule", CaroRule.VN_BLOCK_TWO_ENDS.name())
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        CaroRule rule = CaroRule.VN_BLOCK_TWO_ENDS;
        if (rawConfig != null && rawConfig.get("rule") != null) {
            String rawRule = String.valueOf(rawConfig.get("rule")).trim().toUpperCase(Locale.ROOT);
            try {
                rule = CaroRule.valueOf(rawRule);
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Luật Caro không hợp lệ");
            }
        }
        return Map.of("rule", rule.name());
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        CaroRule rule = CaroRule.VN_BLOCK_TWO_ENDS;
        if (config != null && config.get("rule") != null) {
            rule = CaroRule.valueOf(String.valueOf(config.get("rule")));
        }
        return new GomokuState(rule, startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        GomokuState state = (GomokuState) rawState;
        if (!"MOVE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("row") || !payload.has("col")
                || !payload.get("row").isInt() || !payload.get("col").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu tọa độ nước đi.");
        }

        int row = payload.get("row").asInt();
        int col = payload.get("col").asInt();
        if (!CaroRulesEngine.inBounds(row, col)) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Tọa độ nước đi ngoài bàn cờ.");
        }
        if (state.board[row][col] != 0) {
            return ActionResult.rejected("CELL_OCCUPIED", "Ô này đã có quân cờ.");
        }

        CaroMark mark = actor == PlayerSlot.P1 ? CaroMark.X : CaroMark.O;
        state.board[row][col] = mark.value();
        state.moveCount++;
        state.lastMove = Map.of(
                "row", row,
                "col", col,
                "mark", mark.name(),
                "moveNumber", state.moveCount,
                "playedAt", now.toString()
        );

        CaroRulesEngine.MoveEvaluation eval = rulesEngine.evaluateMove(
                state.board, row, col, mark, state.moveCount, state.rule);
        if (eval.won()) {
            state.currentTurn = null;
            state.winningLine = eval.winningLine().stream()
                    .map(cell -> Map.of("row", cell.row(), "col", cell.col()))
                    .toList();
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }
        if (eval.draw()) {
            state.currentTurn = null;
            state.winningLine = List.of();
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        GomokuState state = (GomokuState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        GomokuState state = (GomokuState) rawState;
        int[][] boardCopy = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int r = 0; r < CaroRulesEngine.BOARD_SIZE; r++) {
            System.arraycopy(state.board[r], 0, boardCopy[r], 0, CaroRulesEngine.BOARD_SIZE);
        }
        Map<String, Object> view = new HashMap<>();
        view.put("rule", state.rule.name());
        view.put("board", boardCopy);
        view.put("moveCount", state.moveCount);
        view.put("lastMove", state.lastMove);
        view.put("winningLine", state.winningLine);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((GomokuState) rawState).currentTurn;
    }
}
