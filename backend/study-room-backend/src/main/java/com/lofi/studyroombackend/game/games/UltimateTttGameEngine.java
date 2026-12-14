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
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ultimate Tic-Tac-Toe (Meta 3x3) inspired by isstiaung/MetaTicTacToe & plss12/pyplai-web.
 */
@Component
public class UltimateTttGameEngine implements GameEngine {
    public static final int BOARDS = 9;
    public static final int CELLS = 9;
    private static final int[][] LINES = {
            {0, 1, 2}, {3, 4, 5}, {6, 7, 8},
            {0, 3, 6}, {1, 4, 7}, {2, 5, 8},
            {0, 4, 8}, {2, 4, 6}
    };

    public static final class UltimateTttState {
        private final int[][] boards = new int[BOARDS][CELLS];
        private final int[] macro = new int[BOARDS]; // 0 open, 1 P1, 2 P2, 3 draw/full
        private int activeBoard = -1;
        private PlayerSlot currentTurn;
        private Map<String, Object> lastMove;
        private List<Integer> winningMacroLine = List.of();

        public UltimateTttState(PlayerSlot startingPlayer) {
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.ULTIMATE_TTT;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.ULTIMATE_TTT,
                "Caro Siêu Cấp (Ultimate 3×3)",
                "Chiến thuật",
                "9 bàn cờ nhỏ lồng trong 1 bàn lớn. Nước đi của bạn quyết định bàn nhỏ tiếp theo đối thủ phải đánh.",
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
        return new UltimateTttState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        UltimateTttState state = (UltimateTttState) rawState;
        if (!"MOVE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("board") || !payload.has("cell")
                || !payload.get("board").isInt() || !payload.get("cell").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu tọa độ bàn và ô cờ.");
        }

        int boardIdx = payload.get("board").asInt();
        int cellIdx = payload.get("cell").asInt();
        if (boardIdx < 0 || boardIdx >= BOARDS || cellIdx < 0 || cellIdx >= CELLS) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Vị trí ô cờ không hợp lệ.");
        }
        if (state.macro[boardIdx] != 0) {
            return ActionResult.rejected("BOARD_CLOSED", "Bàn nhỏ này đã phân định thắng thua.");
        }
        if (state.activeBoard != -1 && state.activeBoard != boardIdx) {
            return ActionResult.rejected("WRONG_BOARD", "Bạn phải đánh vào bàn nhỏ đang được chỉ định.");
        }
        if (state.boards[boardIdx][cellIdx] != 0) {
            return ActionResult.rejected("CELL_OCCUPIED", "Ô này đã được đánh.");
        }

        state.boards[boardIdx][cellIdx] = actor.value();
        state.lastMove = Map.of("board", boardIdx, "cell", cellIdx, "slot", actor.name());

        if (findWinningLine(state.boards[boardIdx], actor.value()) != null) {
            state.macro[boardIdx] = actor.value();
        } else if (isMiniBoardFull(state.boards[boardIdx])) {
            state.macro[boardIdx] = 3;
        }

        List<Integer> macroWin = findWinningLine(state.macro, actor.value());
        if (macroWin != null) {
            state.winningMacroLine = macroWin;
            state.activeBoard = -1;
            state.currentTurn = null;
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }

        if (isMacroFull(state.macro)) {
            state.activeBoard = -1;
            state.currentTurn = null;
            int[] counts = countMacroWins(state.macro);
            if (counts[0] > counts[1]) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (counts[1] > counts[0]) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.activeBoard = state.macro[cellIdx] == 0 ? cellIdx : -1;
        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        UltimateTttState state = (UltimateTttState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        UltimateTttState state = (UltimateTttState) rawState;
        int[][] boardsCopy = new int[BOARDS][CELLS];
        for (int b = 0; b < BOARDS; b++) {
            System.arraycopy(state.boards[b], 0, boardsCopy[b], 0, CELLS);
        }
        int[] macroCopy = new int[BOARDS];
        System.arraycopy(state.macro, 0, macroCopy, 0, BOARDS);

        Map<String, Object> view = new HashMap<>();
        view.put("boards", boardsCopy);
        view.put("macro", macroCopy);
        view.put("activeBoard", state.activeBoard);
        view.put("lastMove", state.lastMove);
        view.put("winningMacroLine", state.winningMacroLine);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((UltimateTttState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        return countMacroWins(((UltimateTttState) rawState).macro);
    }

    private static List<Integer> findWinningLine(int[] cells, int playerValue) {
        for (int[] line : LINES) {
            if (cells[line[0]] == playerValue && cells[line[1]] == playerValue && cells[line[2]] == playerValue) {
                return List.of(line[0], line[1], line[2]);
            }
        }
        return null;
    }

    private static boolean isMiniBoardFull(int[] cells) {
        for (int c : cells) {
            if (c == 0) return false;
        }
        return true;
    }

    private static boolean isMacroFull(int[] macro) {
        for (int m : macro) {
            if (m == 0) return false;
        }
        return true;
    }

    private static int[] countMacroWins(int[] macro) {
        int p1 = 0;
        int p2 = 0;
        for (int m : macro) {
            if (m == PlayerSlot.P1.value()) p1++;
            else if (m == PlayerSlot.P2.value()) p2++;
        }
        return new int[]{p1, p2};
    }
}
