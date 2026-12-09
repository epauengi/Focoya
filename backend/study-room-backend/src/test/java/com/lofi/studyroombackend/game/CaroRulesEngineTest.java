package com.lofi.studyroombackend.game;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class CaroRulesEngineTest {

    private final CaroRulesEngine engine = new CaroRulesEngine();

    @Test
    void detectsFiveInRowAcrossAllFourAxes() {
        // Horizontal
        int[][] horizontal = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int c = 3; c <= 7; c++) horizontal[4][c] = CaroMark.X.value();
        CaroRulesEngine.MoveEvaluation hEval = engine.evaluateMove(horizontal, 4, 7, CaroMark.X, 9, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(hEval.won()).isTrue();
        assertThat(hEval.draw()).isFalse();
        assertThat(hEval.winningLine()).containsExactly(
                new CaroCell(4, 3), new CaroCell(4, 4), new CaroCell(4, 5), new CaroCell(4, 6), new CaroCell(4, 7)
        );

        // Vertical
        int[][] vertical = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int r = 2; r <= 6; r++) vertical[r][10] = CaroMark.O.value();
        CaroRulesEngine.MoveEvaluation vEval = engine.evaluateMove(vertical, 4, 10, CaroMark.O, 10, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(vEval.won()).isTrue();
        assertThat(vEval.winningLine()).hasSize(5);

        // Main diagonal
        int[][] mainDiag = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int i = 0; i < 5; i++) mainDiag[3 + i][3 + i] = CaroMark.X.value();
        CaroRulesEngine.MoveEvaluation mdEval = engine.evaluateMove(mainDiag, 5, 5, CaroMark.X, 9, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(mdEval.won()).isTrue();
        assertThat(mdEval.winningLine()).hasSize(5);

        // Anti-diagonal
        int[][] antiDiag = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int i = 0; i < 5; i++) antiDiag[2 + i][10 - i] = CaroMark.O.value();
        CaroRulesEngine.MoveEvaluation adEval = engine.evaluateMove(antiDiag, 6, 6, CaroMark.O, 10, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(adEval.won()).isTrue();
        assertThat(adEval.winningLine()).hasSize(5);
    }

    @Test
    void vnBlockTwoEndsBlocksWhenBothEndsOccupiedByOpponentAndAllowsOneEndOrEdge() {
        // Blocked both ends -> not a win
        int[][] blockedBoth = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        blockedBoth[7][2] = CaroMark.O.value();
        for (int c = 3; c <= 7; c++) blockedBoth[7][c] = CaroMark.X.value();
        blockedBoth[7][8] = CaroMark.O.value();
        CaroRulesEngine.MoveEvaluation blockedEval = engine.evaluateMove(
                blockedBoth, 7, 5, CaroMark.X, 11, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(blockedEval.won()).isFalse();
        assertThat(blockedEval.winningLine()).isEmpty();

        // Blocked only one end -> win
        int[][] blockedOne = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        blockedOne[7][2] = CaroMark.O.value();
        for (int c = 3; c <= 7; c++) blockedOne[7][c] = CaroMark.X.value();
        CaroRulesEngine.MoveEvaluation oneEndEval = engine.evaluateMove(
                blockedOne, 7, 7, CaroMark.X, 10, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(oneEndEval.won()).isTrue();
        assertThat(oneEndEval.winningLine()).hasSize(5);

        // Against board edge + opponent blocking the other end -> win (edge is not opponent block)
        int[][] edgeAndBlocked = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        for (int c = 0; c <= 4; c++) edgeAndBlocked[0][c] = CaroMark.X.value();
        edgeAndBlocked[0][5] = CaroMark.O.value();
        CaroRulesEngine.MoveEvaluation edgeEval = engine.evaluateMove(
                edgeAndBlocked, 0, 2, CaroMark.X, 9, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(edgeEval.won()).isTrue();
        assertThat(edgeEval.winningLine()).hasSize(5);

        // Six in a row blocked both ends -> not a win; open one end -> win
        int[][] sixBlockedBoth = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        sixBlockedBoth[9][1] = CaroMark.O.value();
        for (int c = 2; c <= 7; c++) sixBlockedBoth[9][c] = CaroMark.X.value();
        sixBlockedBoth[9][8] = CaroMark.O.value();
        assertThat(engine.evaluateMove(sixBlockedBoth, 9, 4, CaroMark.X, 14, CaroRule.VN_BLOCK_TWO_ENDS).won()).isFalse();

        sixBlockedBoth[9][8] = 0;
        CaroRulesEngine.MoveEvaluation sixOpenEval = engine.evaluateMove(
                sixBlockedBoth, 9, 4, CaroMark.X, 13, CaroRule.VN_BLOCK_TWO_ENDS);
        assertThat(sixOpenEval.won()).isTrue();
        assertThat(sixOpenEval.winningLine()).hasSize(6);
    }

    @Test
    void freeFiveWinsEvenWhenBlockedOnBothEnds() {
        int[][] board = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        board[6][2] = CaroMark.O.value();
        for (int c = 3; c <= 7; c++) board[6][c] = CaroMark.X.value();
        board[6][8] = CaroMark.O.value();

        CaroRulesEngine.MoveEvaluation eval = engine.evaluateMove(board, 6, 5, CaroMark.X, 11, CaroRule.FREE_FIVE);
        assertThat(eval.won()).isTrue();
        assertThat(eval.draw()).isFalse();
        assertThat(eval.winningLine()).hasSize(5);
    }

    @Test
    void detectsDrawWhenBoardIsFullWithoutWinningLine() {
        int[][] board = new int[CaroRulesEngine.BOARD_SIZE][CaroRulesEngine.BOARD_SIZE];
        // Pair-alternating rows with column parity shifts keeps every run length <= 2
        for (int r = 0; r < CaroRulesEngine.BOARD_SIZE; r++) {
            for (int c = 0; c < CaroRulesEngine.BOARD_SIZE; c++) {
                boolean flip = ((r / 2) + c) % 2 == 0;
                board[r][c] = flip ? CaroMark.X.value() : CaroMark.O.value();
            }
        }
        CaroRulesEngine.MoveEvaluation eval = engine.evaluateMove(
                board, 14, 14, CaroMark.X, CaroRulesEngine.BOARD_SIZE * CaroRulesEngine.BOARD_SIZE, CaroRule.FREE_FIVE);
        assertThat(eval.won()).isFalse();
        assertThat(eval.draw()).isTrue();
        assertThat(eval.winningLine()).isEqualTo(List.of());
    }
}
