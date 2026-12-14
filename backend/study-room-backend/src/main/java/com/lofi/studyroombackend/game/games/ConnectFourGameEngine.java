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
import java.util.Map;

/**
 * Connect Four (6 rows x 7 cols) inspired by kenrick95/c4.
 */
@Component
public class ConnectFourGameEngine implements GameEngine {
    public static final int ROWS = 6;
    public static final int COLS = 7;
    private static final int WIN_LEN = 4;
    private static final int[][] AXES = {{0, 1}, {1, 0}, {1, 1}, {1, -1}};

    public static final class ConnectFourState {
        private final int[][] board = new int[ROWS][COLS];
        private int moveCount;
        private PlayerSlot currentTurn;
        private Map<String, Object> lastMove;
        private List<Map<String, Integer>> winningLine = List.of();

        public ConnectFourState(PlayerSlot startingPlayer) {
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.CONNECT_FOUR;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.CONNECT_FOUR,
                "Nối 4 (Connect Four)",
                "Chiến thuật",
                "Thả quân theo cột 7×6, người nối được 4 quân thẳng hàng trước sẽ thắng.",
                GameMode.TURN_BASED,
                "2–3 phút",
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
        return new ConnectFourState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        ConnectFourState state = (ConnectFourState) rawState;
        if (!"DROP".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("col") || !payload.get("col").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu cột thả quân.");
        }
        int col = payload.get("col").asInt();
        if (col < 0 || col >= COLS) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Cột không hợp lệ.");
        }

        int targetRow = -1;
        for (int r = ROWS - 1; r >= 0; r--) {
            if (state.board[r][col] == 0) {
                targetRow = r;
                break;
            }
        }
        if (targetRow == -1) {
            return ActionResult.rejected("COLUMN_FULL", "Cột này đã đầy.");
        }

        state.board[targetRow][col] = actor.value();
        state.moveCount++;
        state.lastMove = Map.of("row", targetRow, "col", col, "slot", actor.name());

        List<Map<String, Integer>> winLine = findWinLine(state.board, targetRow, col, actor.value());
        if (!winLine.isEmpty()) {
            state.currentTurn = null;
            state.winningLine = winLine;
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }
        if (state.moveCount >= ROWS * COLS) {
            state.currentTurn = null;
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        ConnectFourState state = (ConnectFourState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        ConnectFourState state = (ConnectFourState) rawState;
        int[][] copy = new int[ROWS][COLS];
        for (int r = 0; r < ROWS; r++) {
            System.arraycopy(state.board[r], 0, copy[r], 0, COLS);
        }
        Map<String, Object> view = new HashMap<>();
        view.put("rows", ROWS);
        view.put("cols", COLS);
        view.put("board", copy);
        view.put("moveCount", state.moveCount);
        view.put("lastMove", state.lastMove);
        view.put("winningLine", state.winningLine);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((ConnectFourState) rawState).currentTurn;
    }

    private static List<Map<String, Integer>> findWinLine(int[][] board, int row, int col, int piece) {
        for (int[] axis : AXES) {
            int dr = axis[0];
            int dc = axis[1];
            int sr = row;
            int sc = col;
            while (inBounds(sr - dr, sc - dc) && board[sr - dr][sc - dc] == piece) {
                sr -= dr;
                sc -= dc;
            }
            List<Map<String, Integer>> line = new ArrayList<>();
            int cr = sr;
            int cc = sc;
            while (inBounds(cr, cc) && board[cr][cc] == piece) {
                line.add(Map.of("row", cr, "col", cc));
                cr += dr;
                cc += dc;
            }
            if (line.size() >= WIN_LEN) {
                return List.copyOf(line);
            }
        }
        return List.of();
    }

    private static boolean inBounds(int r, int c) {
        return r >= 0 && r < ROWS && c >= 0 && c < COLS;
    }
}
