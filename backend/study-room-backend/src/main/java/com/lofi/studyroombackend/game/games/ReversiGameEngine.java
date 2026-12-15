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
 * Reversi / Othello (8x8) inspired by tridpt/TwoPlayerGames.
 */
@Component
public class ReversiGameEngine implements GameEngine {
    public static final int SIZE = 8;
    private static final int[][] DIRS = {
            {-1, -1}, {-1, 0}, {-1, 1},
            {0, -1},           {0, 1},
            {1, -1},  {1, 0},  {1, 1}
    };

    public static final class ReversiState {
        private final int[][] board = new int[SIZE][SIZE];
        private PlayerSlot currentTurn;
        private Map<String, Object> lastMove;
        private List<Map<String, Integer>> lastFlipped = List.of();
        private String passedSlot;

        public ReversiState(PlayerSlot startingPlayer) {
            board[3][3] = PlayerSlot.P2.value();
            board[3][4] = PlayerSlot.P1.value();
            board[4][3] = PlayerSlot.P1.value();
            board[4][4] = PlayerSlot.P2.value();
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.REVERSI;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.REVERSI,
                "Cờ lật (Reversi)",
                "Chiến thuật",
                "Kẹp quân đối thủ trên bàn 8×8 để lật thành màu của bạn. Nhiều quân nhất sẽ thắng.",
                GameMode.TURN_BASED,
                "4–6 phút",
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
        return new ReversiState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        ReversiState state = (ReversiState) rawState;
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
        if (!inBounds(row, col)) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Tọa độ ngoài bàn cờ.");
        }
        if (state.board[row][col] != 0) {
            return ActionResult.rejected("CELL_OCCUPIED", "Ô này đã có quân cờ.");
        }

        List<int[]> flips = collectFlips(state.board, row, col, actor);
        if (flips.isEmpty()) {
            return ActionResult.rejected("INVALID_MOVE", "Nước đi phải lật được ít nhất 1 quân đối thủ.");
        }

        state.board[row][col] = actor.value();
        List<Map<String, Integer>> flippedDtos = new ArrayList<>(flips.size());
        for (int[] cell : flips) {
            state.board[cell[0]][cell[1]] = actor.value();
            flippedDtos.add(Map.of("row", cell[0], "col", cell[1]));
        }
        state.lastMove = Map.of("row", row, "col", col, "slot", actor.name());
        state.lastFlipped = List.copyOf(flippedDtos);
        state.passedSlot = null;

        PlayerSlot next = actor.opposite();
        if (!validMoves(state.board, next).isEmpty()) {
            state.currentTurn = next;
            return ActionResult.ok(true);
        }
        if (!validMoves(state.board, actor).isEmpty()) {
            state.currentTurn = actor;
            state.passedSlot = next.name();
            return ActionResult.ok(true);
        }

        state.currentTurn = null;
        int[] counts = countDiscs(state.board);
        if (counts[0] > counts[1]) {
            return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
        }
        if (counts[1] > counts[0]) {
            return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
        }
        return ActionResult.finished(null, GameWinReason.DRAW);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        ReversiState state = (ReversiState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        ReversiState state = (ReversiState) rawState;
        int[][] copy = new int[SIZE][SIZE];
        for (int r = 0; r < SIZE; r++) {
            System.arraycopy(state.board[r], 0, copy[r], 0, SIZE);
        }
        List<Map<String, Integer>> valid = state.currentTurn == null
                ? List.of()
                : validMoves(state.board, state.currentTurn);

        Map<String, Object> view = new HashMap<>();
        view.put("size", SIZE);
        view.put("board", copy);
        view.put("validMoves", valid);
        view.put("lastMove", state.lastMove);
        view.put("lastFlipped", state.lastFlipped);
        view.put("passedSlot", state.passedSlot);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((ReversiState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        return countDiscs(((ReversiState) rawState).board);
    }

    private static List<Map<String, Integer>> validMoves(int[][] board, PlayerSlot slot) {
        List<Map<String, Integer>> moves = new ArrayList<>();
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                if (board[r][c] == 0 && !collectFlips(board, r, c, slot).isEmpty()) {
                    moves.add(Map.of("row", r, "col", c));
                }
            }
        }
        return moves;
    }

    private static List<int[]> collectFlips(int[][] board, int row, int col, PlayerSlot slot) {
        int me = slot.value();
        int opp = slot.opposite().value();
        List<int[]> result = new ArrayList<>();
        for (int[] dir : DIRS) {
            int cr = row + dir[0];
            int cc = col + dir[1];
            List<int[]> line = new ArrayList<>();
            while (inBounds(cr, cc) && board[cr][cc] == opp) {
                line.add(new int[]{cr, cc});
                cr += dir[0];
                cc += dir[1];
            }
            if (!line.isEmpty() && inBounds(cr, cc) && board[cr][cc] == me) {
                result.addAll(line);
            }
        }
        return result;
    }

    private static int[] countDiscs(int[][] board) {
        int p1 = 0;
        int p2 = 0;
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                if (board[r][c] == PlayerSlot.P1.value()) p1++;
                else if (board[r][c] == PlayerSlot.P2.value()) p2++;
            }
        }
        return new int[]{p1, p2};
    }

    private static boolean inBounds(int r, int c) {
        return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
    }
}
