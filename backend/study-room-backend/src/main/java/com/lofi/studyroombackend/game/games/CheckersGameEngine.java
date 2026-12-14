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
 * American Checkers / English Draughts (8x8) inspired by SeanPrice13/CheckersJS & Thiveyan/Checkers.
 * Cell values: 0 empty, 1 P1 Man, 2 P2 Man, 3 P1 King, 4 P2 King.
 */
@Component
public class CheckersGameEngine implements GameEngine {
    public static final int SIZE = 8;
    public static final int TOTAL_PIECES = 12;
    public static final int DRAW_PLY_LIMIT = 80;

    public record LegalMove(int fromRow, int fromCol, int toRow, int toCol, boolean jump) {
        Map<String, Object> toDto() {
            return Map.of(
                    "fromRow", fromRow,
                    "fromCol", fromCol,
                    "toRow", toRow,
                    "toCol", toCol,
                    "jump", jump
            );
        }
    }

    public static final class CheckersState {
        private final int[][] board = new int[SIZE][SIZE];
        private PlayerSlot currentTurn;
        private int chainRow = -1;
        private int chainCol = -1;
        private Map<String, Object> lastMove;
        private int movesWithoutProgress;
        private int capturedP1;
        private int capturedP2;

        public CheckersState(PlayerSlot startingPlayer) {
            for (int r = 0; r < 3; r++) {
                for (int c = 0; c < SIZE; c++) {
                    if ((r + c) % 2 == 1) {
                        board[r][c] = 2; // P2 Man moves downward (+1)
                    }
                }
            }
            for (int r = 5; r < SIZE; r++) {
                for (int c = 0; c < SIZE; c++) {
                    if ((r + c) % 2 == 1) {
                        board[r][c] = 1; // P1 Man moves upward (-1)
                    }
                }
            }
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.CHECKERS;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.CHECKERS,
                "Cờ Đam (Checkers)",
                "Chiến thuật",
                "Di chuyển chéo trên bàn 8×8, bắt buộc nhảy ăn quân khi có thể và phong Vua ở hàng cuối.",
                GameMode.TURN_BASED,
                "4–7 phút",
                false,
                30,
                List.of(15, 30, 45, 60),
                Map.of()
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return new CheckersState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        CheckersState state = (CheckersState) rawState;
        if (!"MOVE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null
                || !payload.has("fromRow") || !payload.has("fromCol")
                || !payload.has("toRow") || !payload.has("toCol")
                || !payload.get("fromRow").isInt() || !payload.get("fromCol").isInt()
                || !payload.get("toRow").isInt() || !payload.get("toCol").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu tọa độ nước đi.");
        }

        int fromRow = payload.get("fromRow").asInt();
        int fromCol = payload.get("fromCol").asInt();
        int toRow = payload.get("toRow").asInt();
        int toCol = payload.get("toCol").asInt();

        List<LegalMove> legalMoves = computeLegalMoves(state, actor);
        LegalMove chosen = null;
        for (LegalMove m : legalMoves) {
            if (m.fromRow == fromRow && m.fromCol == fromCol && m.toRow == toRow && m.toCol == toCol) {
                chosen = m;
                break;
            }
        }
        if (chosen == null) {
            boolean mustJump = !legalMoves.isEmpty() && legalMoves.get(0).jump;
            return ActionResult.rejected(
                    mustJump ? "MUST_JUMP" : "INVALID_MOVE",
                    mustJump ? "Bạn bắt buộc phải nhảy ăn quân đối thủ." : "Nước đi không hợp lệ."
            );
        }

        int piece = state.board[fromRow][fromCol];
        state.board[fromRow][fromCol] = 0;
        state.board[toRow][toCol] = piece;

        boolean wasMan = piece == 1 || piece == 2;
        if (chosen.jump) {
            int midRow = (fromRow + toRow) / 2;
            int midCol = (fromCol + toCol) / 2;
            state.board[midRow][midCol] = 0;
            if (actor == PlayerSlot.P1) {
                state.capturedP1++;
            } else {
                state.capturedP2++;
            }
            state.movesWithoutProgress = 0;
        } else if (wasMan) {
            state.movesWithoutProgress = 0;
        } else {
            state.movesWithoutProgress++;
        }

        boolean promoted = false;
        if (piece == 1 && toRow == 0) {
            state.board[toRow][toCol] = 3;
            promoted = true;
        } else if (piece == 2 && toRow == SIZE - 1) {
            state.board[toRow][toCol] = 4;
            promoted = true;
        }

        state.lastMove = Map.of(
                "fromRow", fromRow,
                "fromCol", fromCol,
                "toRow", toRow,
                "toCol", toCol,
                "jump", chosen.jump,
                "slot", actor.name()
        );

        if (chosen.jump && !promoted) {
            List<LegalMove> followUpJumps = jumpsFrom(state.board, toRow, toCol, actor);
            if (!followUpJumps.isEmpty()) {
                state.chainRow = toRow;
                state.chainCol = toCol;
                state.currentTurn = actor;
                return ActionResult.ok(true);
            }
        }

        state.chainRow = -1;
        state.chainCol = -1;

        if (state.movesWithoutProgress >= DRAW_PLY_LIMIT) {
            state.currentTurn = null;
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        PlayerSlot next = actor.opposite();
        if (countPieces(state.board, next) == 0 || computeLegalMovesForSlot(state.board, next).isEmpty()) {
            state.currentTurn = null;
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }

        state.currentTurn = next;
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        CheckersState state = (CheckersState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        CheckersState state = (CheckersState) rawState;
        int[][] copy = new int[SIZE][SIZE];
        for (int r = 0; r < SIZE; r++) {
            System.arraycopy(state.board[r], 0, copy[r], 0, SIZE);
        }
        List<LegalMove> legal = state.currentTurn == null
                ? List.of()
                : computeLegalMoves(state, state.currentTurn);
        boolean mustJump = !legal.isEmpty() && legal.get(0).jump;

        Map<String, Object> view = new HashMap<>();
        view.put("size", SIZE);
        view.put("board", copy);
        view.put("legalMoves", legal.stream().map(LegalMove::toDto).toList());
        view.put("mustJump", mustJump);
        view.put("chainPiece", state.chainRow >= 0 ? Map.of("row", state.chainRow, "col", state.chainCol) : null);
        view.put("lastMove", state.lastMove);
        view.put("capturedP1", state.capturedP1);
        view.put("capturedP2", state.capturedP2);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((CheckersState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        CheckersState state = (CheckersState) rawState;
        return new int[]{
                TOTAL_PIECES - countPieces(state.board, PlayerSlot.P2),
                TOTAL_PIECES - countPieces(state.board, PlayerSlot.P1)
        };
    }

    private static List<LegalMove> computeLegalMoves(CheckersState state, PlayerSlot slot) {
        if (state.chainRow >= 0) {
            return jumpsFrom(state.board, state.chainRow, state.chainCol, slot);
        }
        return computeLegalMovesForSlot(state.board, slot);
    }

    private static List<LegalMove> computeLegalMovesForSlot(int[][] board, PlayerSlot slot) {
        List<LegalMove> jumps = new ArrayList<>();
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                if (belongsTo(board[r][c], slot)) {
                    jumps.addAll(jumpsFrom(board, r, c, slot));
                }
            }
        }
        if (!jumps.isEmpty()) {
            return jumps;
        }
        List<LegalMove> steps = new ArrayList<>();
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                int piece = board[r][c];
                if (!belongsTo(piece, slot)) continue;
                for (int dr : rowDirections(piece)) {
                    for (int dc : new int[]{-1, 1}) {
                        int nr = r + dr;
                        int nc = c + dc;
                        if (inBounds(nr, nc) && board[nr][nc] == 0) {
                            steps.add(new LegalMove(r, c, nr, nc, false));
                        }
                    }
                }
            }
        }
        return steps;
    }

    private static List<LegalMove> jumpsFrom(int[][] board, int r, int c, PlayerSlot slot) {
        int piece = board[r][c];
        if (!belongsTo(piece, slot)) {
            return List.of();
        }
        PlayerSlot opp = slot.opposite();
        List<LegalMove> jumps = new ArrayList<>();
        for (int dr : rowDirections(piece)) {
            for (int dc : new int[]{-1, 1}) {
                int mr = r + dr;
                int mc = c + dc;
                int jr = r + 2 * dr;
                int jc = c + 2 * dc;
                if (inBounds(jr, jc) && board[jr][jc] == 0 && belongsTo(board[mr][mc], opp)) {
                    jumps.add(new LegalMove(r, c, jr, jc, true));
                }
            }
        }
        return jumps;
    }

    private static int[] rowDirections(int piece) {
        return switch (piece) {
            case 1 -> new int[]{-1};
            case 2 -> new int[]{1};
            case 3, 4 -> new int[]{-1, 1};
            default -> new int[0];
        };
    }

    private static boolean belongsTo(int piece, PlayerSlot slot) {
        return slot == PlayerSlot.P1 ? (piece == 1 || piece == 3) : (piece == 2 || piece == 4);
    }

    private static int countPieces(int[][] board, PlayerSlot slot) {
        int count = 0;
        for (int r = 0; r < SIZE; r++) {
            for (int c = 0; c < SIZE; c++) {
                if (belongsTo(board[r][c], slot)) count++;
            }
        }
        return count;
    }

    private static boolean inBounds(int r, int c) {
        return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
    }
}
