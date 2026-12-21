package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.WordDuelGameEngine;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;

@Configuration
public class DeductionBotStrategies {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int[][] ORTH_DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
    private static final List<String> ALL_BULLS_CODES = buildAllBullsCodes();

    private static List<String> buildAllBullsCodes() {
        List<String> codes = new ArrayList<>(5040);
        for (int a = 0; a <= 9; a++) {
            for (int b = 0; b <= 9; b++) {
                if (b == a) continue;
                for (int c = 0; c <= 9; c++) {
                    if (c == a || c == b) continue;
                    for (int d = 0; d <= 9; d++) {
                        if (d == a || d == b || d == c) continue;
                        codes.add("" + a + b + c + d);
                    }
                }
            }
        }
        return List.copyOf(codes);
    }

    @Bean
    public GameBotStrategy battleshipBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.BATTLESHIP;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                String phase = String.valueOf(view.getOrDefault("phase", ""));
                if ("SETUP".equals(phase)) {
                    String readyKey = botSlot == PlayerSlot.P1 ? "p1Ready" : "p2Ready";
                    if (Boolean.TRUE.equals(view.get(readyKey))) return Optional.empty();
                    return Optional.of(new BotDecision("AUTO_PLACE", MAPPER.createObjectNode(), 600L + rng.nextInt(400)));
                }
                if (!"BATTLE".equals(phase)) return Optional.empty();

                // Shoot at opponent's board
                String targetKey = botSlot == PlayerSlot.P1 ? "shotsOnP2" : "shotsOnP1";
                int[][] shots = GridBoardBotStrategies.toIntGrid(view.get(targetKey));
                if (shots.length == 0) return Optional.empty();
                int size = shots.length;

                List<int[]> unknown = new ArrayList<>();
                List<int[]> targets = new ArrayList<>();
                List<int[]> parityUnknown = new ArrayList<>();

                for (int r = 0; r < size; r++) {
                    for (int c = 0; c < size; c++) {
                        int val = shots[r][c];
                        if (val == 0) {
                            unknown.add(new int[]{r, c});
                            if ((r + c) % 2 == 0) parityUnknown.add(new int[]{r, c});
                        } else if (val == 2) {
                            // Hit cell: queue orthogonal unknown neighbors
                            for (int[] d : ORTH_DIRS) {
                                int nr = r + d[0];
                                int nc = c + d[1];
                                if (nr >= 0 && nr < size && nc >= 0 && nc < size && shots[nr][nc] == 0) {
                                    targets.add(new int[]{nr, nc});
                                }
                            }
                        }
                    }
                }
                if (unknown.isEmpty()) return Optional.empty();

                int[] pick;
                if (difficulty != BotDifficulty.EASY && !targets.isEmpty()) {
                    pick = targets.get(rng.nextInt(targets.size()));
                } else if (difficulty == BotDifficulty.HARD && !parityUnknown.isEmpty()) {
                    pick = parityUnknown.get(rng.nextInt(parityUnknown.size()));
                } else {
                    pick = unknown.get(rng.nextInt(unknown.size()));
                }

                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("row", pick[0]);
                payload.put("col", pick[1]);
                return Optional.of(new BotDecision("FIRE", payload, 560L + rng.nextInt(320)));
            }
        };
    }

    @Bean
    public GameBotStrategy bullsAndCowsBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.BULLS_AND_COWS;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                String phase = String.valueOf(view.getOrDefault("phase", ""));
                if ("SETUP".equals(phase)) {
                    String readyKey = botSlot == PlayerSlot.P1 ? "p1Ready" : "p2Ready";
                    if (Boolean.TRUE.equals(view.get(readyKey))) return Optional.empty();
                    return Optional.of(new BotDecision("AUTO_SECRET", MAPPER.createObjectNode(), 600L + rng.nextInt(350)));
                }
                if (!"GUESSING".equals(phase)) return Optional.empty();

                String myGuessesKey = botSlot == PlayerSlot.P1 ? "guessesP1" : "guessesP2";
                List<Map<String, Object>> history = (List<Map<String, Object>>) view.getOrDefault(myGuessesKey, List.of());

                String guess;
                if (history.isEmpty() || difficulty == BotDifficulty.EASY) {
                    guess = ALL_BULLS_CODES.get(rng.nextInt(ALL_BULLS_CODES.size()));
                } else {
                    int filterCount = difficulty == BotDifficulty.HARD ? history.size() : Math.min(2, history.size());
                    List<Map<String, Object>> clues = history.subList(history.size() - filterCount, history.size());
                    List<String> candidates = new ArrayList<>();
                    for (String cand : ALL_BULLS_CODES) {
                        boolean ok = true;
                        for (Map<String, Object> clue : clues) {
                            String prev = String.valueOf(clue.getOrDefault("code", ""));
                            int bulls = clue.get("bulls") instanceof Number n ? n.intValue() : 0;
                            int cows = clue.get("cows") instanceof Number n ? n.intValue() : 0;
                            if (!matchesBullsCows(cand, prev, bulls, cows)) {
                                ok = false;
                                break;
                            }
                        }
                        if (ok) candidates.add(cand);
                    }
                    guess = candidates.isEmpty()
                            ? ALL_BULLS_CODES.get(rng.nextInt(ALL_BULLS_CODES.size()))
                            : candidates.get(rng.nextInt(candidates.size()));
                }

                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("code", guess);
                return Optional.of(new BotDecision("GUESS", payload, 900L + rng.nextInt(450)));
            }
        };
    }

    @Bean
    public GameBotStrategy memoryMatchBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.MEMORY_MATCH;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                if (Boolean.TRUE.equals(view.get("resolving"))) {
                    return Optional.empty();
                }
                List<Map<String, Object>> cards = (List<Map<String, Object>>) view.get("cards");
                if (cards == null || cards.isEmpty()) return Optional.empty();

                int capacity = switch (difficulty) {
                    case EASY -> 3;
                    case MEDIUM -> 7;
                    case HARD -> 16;
                };
                LinkedHashMap<Integer, Integer> seen = (LinkedHashMap<Integer, Integer>) memory.computeIfAbsent(
                        "seenSymbols", ignored -> new LinkedHashMap<Integer, Integer>());

                List<Integer> openIndices = new ArrayList<>();
                List<Integer> closedIndices = new ArrayList<>();
                for (Map<String, Object> card : cards) {
                    int idx = card.get("index") instanceof Number n ? n.intValue() : 0;
                    int matchedBy = card.get("matchedBy") instanceof Number n ? n.intValue() : 0;
                    boolean revealed = Boolean.TRUE.equals(card.get("revealed"));
                    Object symObj = card.get("symbolId");
                    if (matchedBy != 0) {
                        seen.remove(idx);
                        continue;
                    }
                    if (revealed && symObj instanceof Number n) {
                        openIndices.add(idx);
                        seen.remove(idx);
                        seen.put(idx, n.intValue());
                        while (seen.size() > capacity) {
                            Integer first = seen.keySet().iterator().next();
                            seen.remove(first);
                        }
                    } else {
                        closedIndices.add(idx);
                    }
                }
                if (closedIndices.isEmpty()) return Optional.empty();

                int pick = -1;
                if (openIndices.size() == 1) {
                    int openIdx = openIndices.get(0);
                    Integer openSym = seen.get(openIdx);
                    if (openSym != null) {
                        for (int idx : closedIndices) {
                            if (openSym.equals(seen.get(idx))) {
                                pick = idx;
                                break;
                            }
                        }
                    }
                } else {
                    // Check if we know any complete unmatched pair in memory
                    Map<Integer, Integer> bySymbol = new HashMap<>();
                    for (int idx : closedIndices) {
                        Integer sym = seen.get(idx);
                        if (sym == null) continue;
                        if (bySymbol.containsKey(sym)) {
                            pick = idx;
                            break;
                        }
                        bySymbol.put(sym, idx);
                    }
                }

                if (pick < 0) {
                    List<Integer> unseen = closedIndices.stream().filter(i -> !seen.containsKey(i)).toList();
                    List<Integer> pool = unseen.isEmpty() ? closedIndices : unseen;
                    pick = pool.get(rng.nextInt(pool.size()));
                }

                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("index", pick);
                return Optional.of(new BotDecision("FLIP", payload, 580L + rng.nextInt(320)));
            }
        };
    }

    @Bean
    public GameBotStrategy wordDuelBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.WORD_DUEL;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                if (Boolean.TRUE.equals(view.get("finished"))) return Optional.empty();
                int maxAttempts = view.get("maxAttempts") instanceof Number n ? n.intValue() : 6;
                List<Map<String, Object>> myGuesses = (List<Map<String, Object>>) view.getOrDefault("myGuesses", List.of());
                if (myGuesses.size() >= maxAttempts) return Optional.empty();

                Set<String> already = new HashSet<>();
                for (Map<String, Object> g : myGuesses) {
                    Object w = g.get("word");
                    if (w != null) already.add(String.valueOf(w));
                    // If already solved, stop guessing
                    List<Integer> statuses = (List<Integer>) g.get("statuses");
                    if (statuses != null && !statuses.isEmpty() && statuses.stream().allMatch(s -> s == 2)) {
                        return Optional.empty();
                    }
                }

                List<String> bank = WordDuelGameEngine.wordBank();
                List<String> candidates = new ArrayList<>();
                for (String word : bank) {
                    if (already.contains(word)) continue;
                    if (difficulty == BotDifficulty.EASY || myGuesses.isEmpty()) {
                        candidates.add(word);
                        continue;
                    }
                    boolean ok = true;
                    for (Map<String, Object> g : myGuesses) {
                        String prev = String.valueOf(g.getOrDefault("word", ""));
                        List<Integer> st = (List<Integer>) g.get("statuses");
                        if (prev.length() == 5 && st != null && st.size() == 5) {
                            if (!matchesWordle(word, prev, st, difficulty == BotDifficulty.HARD)) {
                                ok = false;
                                break;
                            }
                        }
                    }
                    if (ok) candidates.add(word);
                }

                if (candidates.isEmpty()) {
                    candidates = bank.stream().filter(w -> !already.contains(w)).toList();
                }
                if (candidates.isEmpty()) return Optional.empty();

                String choice = candidates.get(rng.nextInt(candidates.size()));
                long delay = switch (difficulty) {
                    case EASY -> 5500L + rng.nextInt(2500);
                    case MEDIUM -> 3500L + rng.nextInt(1800);
                    case HARD -> 2200L + rng.nextInt(1400);
                };
                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("word", choice);
                return Optional.of(new BotDecision("GUESS", payload, delay));
            }
        };
    }

    private static boolean matchesBullsCows(String secret, String guess, int expectedBulls, int expectedCows) {
        if (secret.length() != 4 || guess.length() != 4) return true;
        int bulls = 0;
        int cows = 0;
        for (int i = 0; i < 4; i++) {
            char ch = guess.charAt(i);
            if (secret.charAt(i) == ch) {
                bulls++;
            } else if (secret.indexOf(ch) >= 0) {
                cows++;
            }
        }
        return bulls == expectedBulls && cows == expectedCows;
    }

    private static boolean matchesWordle(String candidate, String guess, List<Integer> statuses, boolean checkAbsent) {
        for (int i = 0; i < 5; i++) {
            char g = guess.charAt(i);
            int st = statuses.get(i);
            if (st == 2) {
                if (candidate.charAt(i) != g) return false;
            } else if (st == 1) {
                if (candidate.charAt(i) == g || candidate.indexOf(g) < 0) return false;
            } else if (checkAbsent) {
                // Only reject absent letter if it doesn't appear as exact/present elsewhere in the guess
                boolean usedElsewhere = false;
                for (int j = 0; j < 5; j++) {
                    if (guess.charAt(j) == g && statuses.get(j) > 0) {
                        usedElsewhere = true;
                        break;
                    }
                }
                if (!usedElsewhere && candidate.indexOf(g) >= 0) return false;
            }
        }
        return true;
    }
}
