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
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Hex (9x9) connection game with Pie Swap rule inspired by antfu/hex-game, michelebucelli/hex-game & dpearson/Hex.
 * P1 connects Top (row 0) <-> Bottom (row 8); P2 connects Left (col 0) <-> Right (col 8).
 */
@Component
public class HexGameEngine implements GameEngine {
    public static final int SIZE = 9;
    private static final int[][] HEX_DIRS = {
            {-1, 0}, {-1, 1},
            {0, -1}, {0, 1},
            {1, -1}, {1, 0}
    };

    public static final class HexState {
        private final int[][] board = new int[SIZE][SIZE];
        private PlayerSlot currentTurn;
        private int moveCount;
        private int firstMoveRow = -1;
        private int firstMoveCol = -1;
        private boolean swapped;
        private Map<String, Object> lastMove;
        private List<Map<String, Integer>> winningPath = List.of();

        public HexState(PlayerSlot startingPlayer) {
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.HEX;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.HEX,
                "Cờ Lục Giác (Hex 9×9)",
                "Chiến thuật",
                "Nối một dải quân liền mạch nối 2 cạnh đối diện cùng màu trên bàn tổ ong 9×9. Hỗ trợ luật đổi quân Pie.",
                GameMode.TURN_BASED,
                "3–5 phút",
                false,
                30,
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
        return new HexState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        HexState state = (HexState) rawState;
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }

        if ("SWAP".equals(actionType)) {
            if (state.moveCount != 1 || state.swapped || state.firstMoveRow < 0) {
                return ActionResult.rejected("SWAP_UNAVAILABLE", "Luật đổi quân chỉ áp dụng ngay ở nước thứ 2.");
            }
            int origRow = state.firstMoveRow;
            int origCol = state.firstMoveCol;
            state.board[origRow][origCol] = 0;
            int newRow = origCol;
            int newCol = origRow;
            state.board[newRow][newCol] = actor.value();
            state.swapped = true;
            state.moveCount++;
            state.lastMove = Map.of("row", newRow, "col", newCol, "slot", actor.name(), "swapped", true);
            state.currentTurn = actor.opposite();
            return ActionResult.ok(true);
        }

        if (!"MOVE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (payload == null || !payload.has("row") || !payload.has("col")
                || !payload.get("row").isInt() || !payload.get("col").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu tọa độ ô lục giác.");
        }

        int row = payload.get("row").asInt();
        int col = payload.get("col").asInt();
        if (!inBounds(row, col)) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Tọa độ ngoài bàn cờ.");
        }
        if (state.board[row][col] != 0) {
            return ActionResult.rejected("CELL_OCCUPIED", "Ô này đã có quân cờ.");
        }

        state.board[row][col] = actor.value();
        state.moveCount++;
        if (state.moveCount == 1) {
            state.firstMoveRow = row;
            state.firstMoveCol = col;
        }
        state.lastMove = Map.of("row", row, "col", col, "slot", actor.name());

        List<Map<String, Integer>> path = findWinningPath(state.board, actor);
        if (!path.isEmpty()) {
            state.winningPath = path;
            state.currentTurn = null;
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }

        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        HexState state = (HexState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        HexState state = (HexState) rawState;
        int[][] copy = new int[SIZE][SIZE];
        for (int r = 0; r < SIZE; r++) {
            System.arraycopy(state.board[r], 0, copy[r], 0, SIZE);
        }
        Map<String, Object> view = new HashMap<>();
        view.put("size", SIZE);
        view.put("board", copy);
        view.put("moveCount", state.moveCount);
        view.put("canSwap", state.moveCount == 1 && !state.swapped && state.currentTurn != null);
        view.put("lastMove", state.lastMove);
        view.put("winningPath", state.winningPath);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((HexState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        HexState state = (HexState) rawState;
        int p1 = 0;
        int p2 = 0;
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                if (state.board[r][c] == PlayerSlot.P1.value()) p1++;
                else if (state.board[r][c] == PlayerSlot.P2.value()) p2++;
            }
        }
        return new int[]{p1, p2};
    }

    private static List<Map<String, Integer>> findWinningPath(int[][] board, PlayerSlot slot) {
        int val = slot.value();
        boolean[][] visited = new boolean[SIZE][SIZE];
        int[][] parent = new int[SIZE][SIZE];
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                parent[r][c] = -1;
            }
        }
        Deque<Integer> queue = new ArrayDeque<>();

        if (slot == PlayerSlot.P1) {
            for (int c = 0; c < SIZE; c++) {
                if (board[0][c] == val) {
                    visited[0][c] = true;
                    queue.add(c);
                }
            }
        } else {
            for (int r = 0; r < SIZE; r++) {
                if (board[r][0] == val) {
                    visited[r][0] = true;
                    queue.add(r * SIZE);
                }
            }
        }

        int targetEncoded = -1;
        while (!queue.isEmpty()) {
            int cur = queue.poll();
            int r = cur / SIZE;
            int c = cur % SIZE;
            if ((slot == PlayerSlot.P1 && r == SIZE - 1) || (slot == PlayerSlot.P2 && c == SIZE - 1)) {
                targetEncoded = cur;
                break;
            }
            for (int[] d : HEX_DIRS) {
                int nr = r + d[0];
                int nc = c + d[1];
                if (inBounds(nr, nc) && !visited[nr][nc] && board[nr][nc] == val) {
                    visited[nr][nc] = true;
                    parent[nr][nc] = cur;
                    queue.add(nr * SIZE + nc);
                }
            }
        }

        if (targetEncoded < 0) {
            return List.of();
        }
        List<Map<String, Integer>> path = new ArrayList<>();
        int cur = targetEncoded;
        while (cur >= 0) {
            int r = cur / SIZE;
            int c = cur % SIZE;
            path.add(Map.of("row", r, "col", c));
            cur = parent[r][c];
        }
        Collections.reverse(path);
        return List.copyOf(path);
    }

    private static boolean inBounds(int r, int c) {
        return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
    }
}
