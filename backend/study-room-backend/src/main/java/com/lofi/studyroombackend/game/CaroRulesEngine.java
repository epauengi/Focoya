package com.lofi.studyroombackend.game;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure stateless rules evaluator for 15x15 Caro / Gomoku.
 */
@Component
public class CaroRulesEngine {
    public static final int BOARD_SIZE = 15;
    private static final int WIN_LENGTH = 5;
    private static final int[][] AXES = {
            {0, 1},   // horizontal
            {1, 0},   // vertical
            {1, 1},   // main diagonal
            {1, -1}   // anti-diagonal
    };

    public record MoveEvaluation(boolean won, List<CaroCell> winningLine, boolean draw) {
        public MoveEvaluation {
            winningLine = winningLine == null ? List.of() : List.copyOf(winningLine);
        }
    }

    public MoveEvaluation evaluateMove(int[][] board, int row, int col, CaroMark mark, int totalMoves, CaroRule rule) {
        int piece = mark.value();
        int opponent = mark.opposite().value();

        for (int[] axis : AXES) {
            int dr = axis[0];
            int dc = axis[1];

            int startR = row;
            int startC = col;
            while (inBounds(startR - dr, startC - dc) && board[startR - dr][startC - dc] == piece) {
                startR -= dr;
                startC -= dc;
            }

            List<CaroCell> line = new ArrayList<>();
            int curR = startR;
            int curC = startC;
            while (inBounds(curR, curC) && board[curR][curC] == piece) {
                line.add(new CaroCell(curR, curC));
                curR += dr;
                curC += dc;
            }

            if (line.size() >= WIN_LENGTH) {
                if (rule == CaroRule.FREE_FIVE) {
                    return new MoveEvaluation(true, line, false);
                }
                int beforeR = startR - dr;
                int beforeC = startC - dc;
                int afterR = curR;
                int afterC = curC;

                boolean blockedBefore = inBounds(beforeR, beforeC) && board[beforeR][beforeC] == opponent;
                boolean blockedAfter = inBounds(afterR, afterC) && board[afterR][afterC] == opponent;
                if (!(blockedBefore && blockedAfter)) {
                    return new MoveEvaluation(true, line, false);
                }
            }
        }

        if (totalMoves >= BOARD_SIZE * BOARD_SIZE) {
            return new MoveEvaluation(false, List.of(), true);
        }
        return new MoveEvaluation(false, List.of(), false);
    }

    public static boolean inBounds(int row, int col) {
        return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
    }
}
