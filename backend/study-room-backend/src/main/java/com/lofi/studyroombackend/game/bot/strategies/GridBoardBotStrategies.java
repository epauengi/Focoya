package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.random.RandomGenerator;

@Configuration
public class GridBoardBotStrategies {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int[][] GOMOKU_DIRS = {{1, 0}, {0, 1}, {1, 1}, {1, -1}};
    private static final int[][] HEX_DIRS = {{-1, 0}, {-1, 1}, {0, -1}, {0, 1}, {1, -1}, {1, 0}};
    private static final int[][] TTT_LINES = {
            {0, 1, 2}, {3, 4, 5}, {6, 7, 8},
            {0, 3, 6}, {1, 4, 7}, {2, 5, 8},
            {0, 4, 8}, {2, 4, 6}
    };

    private static ObjectNode rowCol(int row, int col) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("row", row);
        node.put("col", col);
        return node;
    }

    // -------------------------------------------------------------------------
    // 1. Gomoku 15x15
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy gomokuBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.GOMOKU;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                int[][] board = toIntGrid(view.get("board"));
                if (board.length == 0) return Optional.empty();
                int size = board.length;
                int me = botSlot.value();
                int opp = botSlot.opposite().value();

                List<int[]> candidates = new ArrayList<>();
                boolean hasStone = false;
                for (int r = 0; r < size; r++) {
                    for (int c = 0; c < size; c++) {
                        if (board[r][c] != 0) {
                            hasStone = true;
                        }
                    }
                }
                if (!hasStone) {
                    return Optional.of(new BotDecision("MOVE", rowCol(size / 2, size / 2), 520L));
                }

                for (int r = 0; r < size; r++) {
                    for (int c = 0; c < size; c++) {
                        if (board[r][c] != 0) continue;
                        if (hasNeighbor(board, r, c, 2)) {
                            candidates.add(new int[]{r, c});
                        }
                    }
                }
                if (candidates.isEmpty()) return Optional.empty();

                record Scored(int r, int c, int score) {}
                List<Scored> scored = new ArrayList<>(candidates.size());
                for (int[] cell : candidates) {
                    int off = scoreGomokuCell(board, cell[0], cell[1], me);
                    int def = scoreGomokuCell(board, cell[0], cell[1], opp);
                    int centerBias = 14 - (Math.abs(cell[0] - size / 2) + Math.abs(cell[1] - size / 2));
                    int noise = difficulty == BotDifficulty.EASY ? rng.nextInt(120) : 0;
                    int score = (int) (off * 1.12 + def + centerBias + noise);
                    scored.add(new Scored(cell[0], cell[1], score));
                }
                scored.sort(Comparator.comparingInt(Scored::score).reversed());
                int pool = switch (difficulty) {
                    case EASY -> Math.min(5, scored.size());
                    case MEDIUM -> Math.min(2, scored.size());
                    case HARD -> 1;
                };
                Scored pick = scored.get(rng.nextInt(pool));
                return Optional.of(new BotDecision("MOVE", rowCol(pick.r, pick.c), 520L + rng.nextInt(260)));
            }
        };
    }

    private static boolean hasNeighbor(int[][] board, int r, int c, int dist) {
        int size = board.length;
        for (int dr = -dist; dr <= dist; dr++) {
            for (int dc = -dist; dc <= dist; dc++) {
                if (dr == 0 && dc == 0) continue;
                int nr = r + dr;
                int nc = c + dc;
                if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] != 0) {
                    return true;
                }
            }
        }
        return false;
    }

    private static int scoreGomokuCell(int[][] board, int r, int c, int player) {
        int size = board.length;
        int total = 0;
        for (int[] dir : GOMOKU_DIRS) {
            int count = 1;
            int openEnds = 0;
            for (int s : new int[]{-1, 1}) {
                int nr = r + dir[0] * s;
                int nc = c + dir[1] * s;
                while (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] == player) {
                    count++;
                    nr += dir[0] * s;
                    nc += dir[1] * s;
                }
                if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] == 0) {
                    openEnds++;
                }
            }
            if (count >= 5) total += 100_000;
            else if (count == 4 && openEnds == 2) total += 25_000;
            else if (count == 4 && openEnds == 1) total += 4_500;
            else if (count == 3 && openEnds == 2) total += 3_200;
            else if (count == 3 && openEnds == 1) total += 420;
            else if (count == 2 && openEnds == 2) total += 260;
            else total += count * 18;
        }
        return total;
    }

    // -------------------------------------------------------------------------
    // 2. Connect Four 6x7
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy connectFourBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.CONNECT_FOUR;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                int[][] board = toIntGrid(view.get("board"));
                if (board.length == 0) return Optional.empty();
                int cols = board[0].length;
                int me = botSlot.value();
                int opp = botSlot.opposite().value();

                List<Integer> legalCols = new ArrayList<>();
                for (int c = 0; c < cols; c++) {
                    if (board[0][c] == 0) legalCols.add(c);
                }
                if (legalCols.isEmpty()) return Optional.empty();

                int bestCol = legalCols.get(0);
                if (difficulty == BotDifficulty.EASY) {
                    // Check immediate win only, otherwise random
                    for (int c : legalCols) {
                        int r = c4DropRow(board, c);
                        board[r][c] = me;
                        boolean win = c4HasFour(board, r, c, me);
                        board[r][c] = 0;
                        if (win) {
                            bestCol = c;
                            ObjectNode p = MAPPER.createObjectNode();
                            p.put("col", bestCol);
                            return Optional.of(new BotDecision("DROP", p, 520L));
                        }
                    }
                    bestCol = legalCols.get(rng.nextInt(legalCols.size()));
                } else {
                    int depth = difficulty == BotDifficulty.HARD ? 4 : 2;
                    int bestScore = Integer.MIN_VALUE;
                    for (int c : legalCols) {
                        int r = c4DropRow(board, c);
                        board[r][c] = me;
                        int score = c4HasFour(board, r, c, me)
                                ? 100_000
                                : c4Minimax(board, depth - 1, false, me, opp, Integer.MIN_VALUE, Integer.MAX_VALUE);
                        board[r][c] = 0;
                        if (score > bestScore) {
                            bestScore = score;
                            bestCol = c;
                        }
                    }
                }
                ObjectNode p = MAPPER.createObjectNode();
                p.put("col", bestCol);
                return Optional.of(new BotDecision("DROP", p, 520L + rng.nextInt(260)));
            }
        };
    }

    private static int c4DropRow(int[][] board, int col) {
        for (int r = board.length - 1; r >= 0; r--) {
            if (board[r][col] == 0) return r;
        }
        return -1;
    }

    private static boolean c4HasFour(int[][] board, int r, int c, int player) {
        int rows = board.length;
        int cols = board[0].length;
        for (int[] dir : GOMOKU_DIRS) {
            int count = 1;
            for (int s : new int[]{-1, 1}) {
                int nr = r + dir[0] * s;
                int nc = c + dir[1] * s;
                while (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc] == player) {
                    count++;
                    nr += dir[0] * s;
                    nc += dir[1] * s;
                }
            }
            if (count >= 4) return true;
        }
        return false;
    }

    private static int c4Minimax(int[][] board, int depth, boolean maximizing, int me, int opp, int alpha, int beta) {
        if (depth == 0) return c4Eval(board, me, opp);
        int cols = board[0].length;
        int best = maximizing ? Integer.MIN_VALUE : Integer.MAX_VALUE;
        boolean moved = false;
        for (int c : new int[]{3, 2, 4, 1, 5, 0, 6}) {
            if (c >= cols) continue;
            int r = c4DropRow(board, c);
            if (r < 0) continue;
            moved = true;
            int p = maximizing ? me : opp;
            board[r][c] = p;
            int val;
            if (c4HasFour(board, r, c, p)) {
                val = maximizing ? 50_000 + depth : -50_000 - depth;
            } else {
                val = c4Minimax(board, depth - 1, !maximizing, me, opp, alpha, beta);
            }
            board[r][c] = 0;
            if (maximizing) {
                best = Math.max(best, val);
                alpha = Math.max(alpha, val);
            } else {
                best = Math.min(best, val);
                beta = Math.min(beta, val);
            }
            if (beta <= alpha) break;
        }
        return moved ? best : 0;
    }

    private static int c4Eval(int[][] board, int me, int opp) {
        int score = 0;
        int center = board[0].length / 2;
        for (int[] row : board) {
            if (row[center] == me) score += 6;
            else if (row[center] == opp) score -= 6;
        }
        return score;
    }

    // -------------------------------------------------------------------------
    // 3. Reversi / Othello 8x8
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy reversiBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.REVERSI;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                List<Map<String, Object>> validMoves = (List<Map<String, Object>>) view.get("validMoves");
                if (validMoves == null || validMoves.isEmpty()) return Optional.empty();
                if (difficulty == BotDifficulty.EASY) {
                    Map<String, Object> pick = validMoves.get(rng.nextInt(validMoves.size()));
                    return Optional.of(new BotDecision("MOVE", rowCol(asInt(pick.get("row")), asInt(pick.get("col"))), 560L));
                }
                Map<String, Object> best = validMoves.get(0);
                int bestScore = Integer.MIN_VALUE;
                for (Map<String, Object> m : validMoves) {
                    int r = asInt(m.get("row"));
                    int c = asInt(m.get("col"));
                    int score = reversiPosScore(r, c);
                    if (difficulty == BotDifficulty.MEDIUM) score += rng.nextInt(8);
                    if (score > bestScore) {
                        bestScore = score;
                        best = m;
                    }
                }
                return Optional.of(new BotDecision("MOVE", rowCol(asInt(best.get("row")), asInt(best.get("col"))), 540L + rng.nextInt(260)));
            }
        };
    }

    private static int reversiPosScore(int r, int c) {
        boolean corner = (r == 0 || r == 7) && (c == 0 || c == 7);
        if (corner) return 120;
        boolean xSquare = (r == 1 || r == 6) && (c == 1 || c == 6);
        if (xSquare) return -45;
        boolean edge = r == 0 || r == 7 || c == 0 || c == 7;
        if (edge) return 18;
        return 2;
    }

    // -------------------------------------------------------------------------
    // 4. Checkers 8x8
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy checkersBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.CHECKERS;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                List<Map<String, Object>> legal = (List<Map<String, Object>>) view.get("legalMoves");
                if (legal == null || legal.isEmpty()) return Optional.empty();
                Map<String, Object> best = legal.get(rng.nextInt(legal.size()));
                if (difficulty != BotDifficulty.EASY) {
                    int bestScore = Integer.MIN_VALUE;
                    for (Map<String, Object> m : legal) {
                        int fromRow = asInt(m.get("fromRow"));
                        int toRow = asInt(m.get("toRow"));
                        int toCol = asInt(m.get("toCol"));
                        boolean isJump = Math.abs(toRow - fromRow) == 2;
                        boolean promotes = (botSlot == PlayerSlot.P1 && toRow == 0) || (botSlot == PlayerSlot.P2 && toRow == 7);
                        int advance = botSlot == PlayerSlot.P1 ? (fromRow - toRow) : (toRow - fromRow);
                        int edge = (toCol == 0 || toCol == 7) ? 8 : 0;
                        int score = (isJump ? 45 : 0) + (promotes ? 80 : 0) + advance * 5 + edge + (difficulty == BotDifficulty.MEDIUM ? rng.nextInt(6) : 0);
                        if (score > bestScore) {
                            bestScore = score;
                            best = m;
                        }
                    }
                }
                ObjectNode p = MAPPER.createObjectNode();
                p.put("fromRow", asInt(best.get("fromRow")));
                p.put("fromCol", asInt(best.get("fromCol")));
                p.put("toRow", asInt(best.get("toRow")));
                p.put("toCol", asInt(best.get("toCol")));
                return Optional.of(new BotDecision("MOVE", p, 600L + rng.nextInt(280)));
            }
        };
    }

    // -------------------------------------------------------------------------
    // 5. Mancala (Kalah-6)
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy mancalaBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.MANCALA;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                List<Integer> rawPits = (List<Integer>) view.get("pits");
                if (rawPits == null || rawPits.size() != 14) return Optional.empty();
                int start = botSlot == PlayerSlot.P1 ? 0 : 7;
                int ownStore = botSlot == PlayerSlot.P1 ? 6 : 13;
                int oppStore = botSlot == PlayerSlot.P1 ? 13 : 6;
                List<Integer> valid = new ArrayList<>();
                for (int i = start; i < start + 6; i++) {
                    if (rawPits.get(i) > 0) valid.add(i);
                }
                if (valid.isEmpty()) return Optional.empty();

                int bestPit = valid.get(rng.nextInt(valid.size()));
                if (difficulty != BotDifficulty.EASY) {
                    int bestScore = Integer.MIN_VALUE;
                    for (int pit : valid) {
                        int stones = rawPits.get(pit);
                        int[] sim = new int[14];
                        for (int i = 0; i < 14; i++) sim[i] = rawPits.get(i);
                        sim[pit] = 0;
                        int idx = pit;
                        while (stones > 0) {
                            idx = (idx + 1) % 14;
                            if (idx == oppStore) continue;
                            sim[idx]++;
                            stones--;
                        }
                        int score = sim[ownStore] * 4;
                        if (idx == ownStore) score += 60;
                        if (idx >= start && idx < start + 6 && sim[idx] == 1 && sim[12 - idx] > 0) {
                            score += 45 + sim[12 - idx] * 5;
                        }
                        if (score > bestScore) {
                            bestScore = score;
                            bestPit = pit;
                        }
                    }
                }
                ObjectNode p = MAPPER.createObjectNode();
                p.put("pit", bestPit);
                return Optional.of(new BotDecision("SOW", p, 560L + rng.nextInt(260)));
            }
        };
    }

    // -------------------------------------------------------------------------
    // 6. Dots and Boxes 4x4 boxes
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy dotsAndBoxesBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.DOTS_AND_BOXES;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                int[][] h = toIntGrid(view.get("horizontal"));
                int[][] v = toIntGrid(view.get("vertical"));
                int size = view.get("size") instanceof Number n ? n.intValue() : 4;
                if (h.length == 0 || v.length == 0) return Optional.empty();

                List<Object[]> free = new ArrayList<>();
                List<Object[]> scoring = new ArrayList<>();
                List<Object[]> safe = new ArrayList<>();

                for (int r = 0; r <= size; r++) {
                    for (int c = 0; c < size; c++) {
                        if (h[r][c] == 0) {
                            Object[] edge = {"H", r, c};
                            free.add(edge);
                            int adjMax = maxAdjacentSides(h, v, size, "H", r, c);
                            if (adjMax == 3) scoring.add(edge);
                            else if (adjMax <= 1) safe.add(edge);
                        }
                    }
                }
                for (int r = 0; r < size; r++) {
                    for (int c = 0; c <= size; c++) {
                        if (v[r][c] == 0) {
                            Object[] edge = {"V", r, c};
                            free.add(edge);
                            int adjMax = maxAdjacentSides(h, v, size, "V", r, c);
                            if (adjMax == 3) scoring.add(edge);
                            else if (adjMax <= 1) safe.add(edge);
                        }
                    }
                }
                if (free.isEmpty()) return Optional.empty();

                Object[] pick;
                if (difficulty == BotDifficulty.EASY) {
                    pick = (!scoring.isEmpty() && rng.nextDouble() < 0.6)
                            ? scoring.get(rng.nextInt(scoring.size()))
                            : free.get(rng.nextInt(free.size()));
                } else {
                    if (!scoring.isEmpty()) pick = scoring.get(rng.nextInt(scoring.size()));
                    else if (!safe.isEmpty()) pick = safe.get(rng.nextInt(safe.size()));
                    else pick = free.get(rng.nextInt(free.size()));
                }

                ObjectNode p = MAPPER.createObjectNode();
                p.put("orientation", (String) pick[0]);
                p.put("row", (Integer) pick[1]);
                p.put("col", (Integer) pick[2]);
                return Optional.of(new BotDecision("CLAIM_EDGE", p, 520L + rng.nextInt(260)));
            }
        };
    }

    private static int maxAdjacentSides(int[][] h, int[][] v, int size, String ori, int r, int c) {
        int max = 0;
        if ("H".equals(ori)) {
            if (r > 0) max = Math.max(max, boxSides(h, v, r - 1, c));
            if (r < size) max = Math.max(max, boxSides(h, v, r, c));
        } else {
            if (c > 0) max = Math.max(max, boxSides(h, v, r, c - 1));
            if (c < size) max = Math.max(max, boxSides(h, v, r, c));
        }
        return max;
    }

    private static int boxSides(int[][] h, int[][] v, int br, int bc) {
        int s = 0;
        if (h[br][bc] != 0) s++;
        if (h[br + 1][bc] != 0) s++;
        if (v[br][bc] != 0) s++;
        if (v[br][bc + 1] != 0) s++;
        return s;
    }

    // -------------------------------------------------------------------------
    // 7. Ultimate Tic-Tac-Toe
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy ultimateTttBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.ULTIMATE_TTT;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                int[][] boards = toIntGrid(view.get("boards"));
                int[] macro = toIntArray(view.get("macro"));
                Integer activeBoard = view.get("activeBoard") instanceof Number n ? n.intValue() : null;
                if (boards.length == 0 || macro.length == 0) return Optional.empty();
                int me = botSlot.value();
                int opp = botSlot.opposite().value();

                List<int[]> legal = new ArrayList<>();
                for (int b = 0; b < 9; b++) {
                    if (activeBoard != null && activeBoard >= 0 && activeBoard != b) continue;
                    if (macro[b] != 0) continue;
                    for (int c = 0; c < 9; c++) {
                        if (boards[b][c] == 0) legal.add(new int[]{b, c});
                    }
                }
                if (legal.isEmpty()) return Optional.empty();

                int[] pick = legal.get(rng.nextInt(legal.size()));
                if (difficulty != BotDifficulty.EASY) {
                    int bestScore = Integer.MIN_VALUE;
                    for (int[] m : legal) {
                        int b = m[0];
                        int c = m[1];
                        int score = 0;
                        if (tttWinsSub(boards[b], c, me)) score += 200;
                        if (tttWinsSub(boards[b], c, opp)) score += 140;
                        if (c == 4) score += 18;
                        else if (c == 0 || c == 2 || c == 6 || c == 8) score += 8;
                        if (macro[c] != 0) score -= 25;
                        score += rng.nextInt(difficulty == BotDifficulty.HARD ? 3 : 10);
                        if (score > bestScore) {
                            bestScore = score;
                            pick = m;
                        }
                    }
                }
                ObjectNode p = MAPPER.createObjectNode();
                p.put("board", pick[0]);
                p.put("cell", pick[1]);
                return Optional.of(new BotDecision("MOVE", p, 520L + rng.nextInt(260)));
            }
        };
    }

    private static boolean tttWinsSub(int[] sub, int cell, int player) {
        for (int[] line : TTT_LINES) {
            int cnt = 0;
            boolean contains = false;
            for (int idx : line) {
                if (idx == cell) {
                    contains = true;
                    cnt++;
                } else if (sub[idx] == player) {
                    cnt++;
                }
            }
            if (contains && cnt == 3) return true;
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // 8. Hex 9x9
    // -------------------------------------------------------------------------
    @Bean
    public GameBotStrategy hexBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.HEX;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                int[][] board = toIntGrid(view.get("board"));
                if (board.length == 0) return Optional.empty();
                int size = board.length;
                boolean canSwap = Boolean.TRUE.equals(view.get("canSwap"));
                if (canSwap && difficulty == BotDifficulty.HARD) {
                    for (int r = 3; r <= 5; r++) {
                        for (int c = 3; c <= 5; c++) {
                            if (board[r][c] != 0) {
                                return Optional.of(new BotDecision("SWAP", MAPPER.createObjectNode(), 600L));
                            }
                        }
                    }
                }

                List<int[]> empty = new ArrayList<>();
                for (int r = 0; r < size; r++) {
                    for (int c = 0; c < size; c++) {
                        if (board[r][c] == 0) empty.add(new int[]{r, c});
                    }
                }
                if (empty.isEmpty()) return Optional.empty();
                if (difficulty == BotDifficulty.EASY) {
                    int[] pick = empty.get(rng.nextInt(empty.size()));
                    return Optional.of(new BotDecision("MOVE", rowCol(pick[0], pick[1]), 520L));
                }

                int me = botSlot.value();
                int bestDist = Integer.MAX_VALUE;
                int[] best = empty.get(0);
                for (int[] cell : empty) {
                    int dist = hexShortestDist(board, cell[0], cell[1], me);
                    int centerTie = Math.abs(cell[0] - size / 2) + Math.abs(cell[1] - size / 2);
                    int score = dist * 20 + centerTie + (difficulty == BotDifficulty.MEDIUM ? rng.nextInt(10) : 0);
                    if (score < bestDist) {
                        bestDist = score;
                        best = cell;
                    }
                }
                return Optional.of(new BotDecision("MOVE", rowCol(best[0], best[1]), 540L + rng.nextInt(260)));
            }
        };
    }

    private static int hexShortestDist(int[][] board, int putR, int putC, int player) {
        int n = board.length;
        int[][] dist = new int[n][n];
        for (int[] row : dist) Arrays.fill(row, 999);
        Deque<int[]> dq = new ArrayDeque<>();
        int opp = player == 1 ? 2 : 1;

        for (int i = 0; i < n; i++) {
            int r = player == 1 ? 0 : i;
            int c = player == 1 ? i : 0;
            int v = (r == putR && c == putC) ? player : board[r][c];
            if (v == opp) continue;
            int cost = (v == player) ? 0 : 1;
            dist[r][c] = cost;
            if (cost == 0) dq.addFirst(new int[]{r, c});
            else dq.addLast(new int[]{r, c});
        }

        while (!dq.isEmpty()) {
            int[] cur = dq.pollFirst();
            int r = cur[0];
            int c = cur[1];
            if ((player == 1 && r == n - 1) || (player == 2 && c == n - 1)) {
                return dist[r][c];
            }
            for (int[] d : HEX_DIRS) {
                int nr = r + d[0];
                int nc = c + d[1];
                if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
                int v = (nr == putR && nc == putC) ? player : board[nr][nc];
                if (v == opp) continue;
                int step = (v == player) ? 0 : 1;
                int nd = dist[r][c] + step;
                if (nd < dist[nr][nc]) {
                    dist[nr][nc] = nd;
                    if (step == 0) dq.addFirst(new int[]{nr, nc});
                    else dq.addLast(new int[]{nr, nc});
                }
            }
        }
        return 999;
    }

    @SuppressWarnings("unchecked")
    static int[][] toIntGrid(Object raw) {
        if (raw instanceof int[][] arr) {
            int[][] copy = new int[arr.length][];
            for (int i = 0; i < arr.length; i++) {
                copy[i] = arr[i] == null ? new int[0] : Arrays.copyOf(arr[i], arr[i].length);
            }
            return copy;
        }
        if (raw instanceof List<?> rows) {
            int[][] copy = new int[rows.size()][];
            for (int i = 0; i < rows.size(); i++) {
                List<Number> row = (List<Number>) rows.get(i);
                copy[i] = new int[row.size()];
                for (int j = 0; j < row.size(); j++) {
                    copy[i][j] = row.get(j).intValue();
                }
            }
            return copy;
        }
        return new int[0][];
    }

    static int[] toIntArray(Object raw) {
        if (raw instanceof int[] arr) {
            return Arrays.copyOf(arr, arr.length);
        }
        if (raw instanceof List<?> list) {
            int[] copy = new int[list.size()];
            for (int i = 0; i < list.size(); i++) {
                copy[i] = ((Number) list.get(i)).intValue();
            }
            return copy;
        }
        return new int[0];
    }

    private static int asInt(Object v) {
        return v instanceof Number n ? n.intValue() : 0;
    }
}
