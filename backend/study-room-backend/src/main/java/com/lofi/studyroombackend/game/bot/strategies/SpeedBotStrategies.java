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

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.random.RandomGenerator;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Configuration
public class SpeedBotStrategies {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Pattern MATH_PROMPT = Pattern.compile("^\\s*(\\d+)\\s*([+\\-−×*])\\s*(\\d+)\\s*=\\s*\\?\\s*$");

    @Bean
    public GameBotStrategy numberRaceBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.NUMBER_RACE;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                List<Integer> board = (List<Integer>) view.get("board");
                if (board == null || board.isEmpty()) return Optional.empty();
                int target = view.get("target") instanceof Number n ? n.intValue() : 25;
                String key = botSlot == PlayerSlot.P1 ? "progressP1" : "progressP2";
                int progress = view.get(key) instanceof Number n ? n.intValue() : 0;
                int nextNum = progress + 1;
                if (nextNum > target) return Optional.empty();
                int index = board.indexOf(nextNum);
                if (index < 0) return Optional.empty();
                long delay = switch (difficulty) {
                    case EASY -> 1150L + rng.nextInt(450);
                    case MEDIUM -> 750L + rng.nextInt(320);
                    case HARD -> 480L + rng.nextInt(240);
                };
                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("index", index);
                return Optional.of(new BotDecision("TAP", payload, delay));
            }
        };
    }

    @Bean
    public GameBotStrategy reactionBattleBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.REACTION_BATTLE;
            }

            @Override
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                String phase = String.valueOf(view.getOrDefault("phase", ""));
                if ("WAITING".equals(phase)) {
                    if (difficulty == BotDifficulty.EASY && rng.nextDouble() < 0.08) {
                        return Optional.of(new BotDecision("REACT", null, 1100L + rng.nextInt(500)));
                    }
                    return Optional.empty();
                }
                if ("GO".equals(phase)) {
                    long delay = switch (difficulty) {
                        case EASY -> 380L + rng.nextInt(170);
                        case MEDIUM -> 250L + rng.nextInt(115);
                        case HARD -> 185L + rng.nextInt(70);
                    };
                    return Optional.of(new BotDecision("REACT", null, delay));
                }
                return Optional.empty();
            }
        };
    }

    @Bean
    public GameBotStrategy mathDuelBotStrategy() {
        return new GameBotStrategy() {
            @Override
            public GameType type() {
                return GameType.MATH_DUEL;
            }

            @Override
            @SuppressWarnings("unchecked")
            public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                                BotDifficulty difficulty, Map<String, Object> memory,
                                                RandomGenerator rng) {
                if (!"QUESTION".equals(String.valueOf(view.getOrDefault("phase", "")))) {
                    return Optional.empty();
                }
                String answeredKey = botSlot == PlayerSlot.P1 ? "p1Answered" : "p2Answered";
                if (Boolean.TRUE.equals(view.get(answeredKey))) {
                    return Optional.empty();
                }
                List<Integer> options = (List<Integer>) view.get("options");
                String prompt = String.valueOf(view.getOrDefault("prompt", ""));
                if (options == null || options.isEmpty()) return Optional.empty();

                int correctIdx = solvePromptIndex(prompt, options);
                double accuracy = switch (difficulty) {
                    case EASY -> 0.65;
                    case MEDIUM -> 0.82;
                    case HARD -> 0.94;
                };
                int choice;
                if (correctIdx >= 0 && rng.nextDouble() < accuracy) {
                    choice = correctIdx;
                } else {
                    List<Integer> wrong = new ArrayList<>();
                    for (int i = 0; i < options.size(); i++) {
                        if (i != correctIdx) wrong.add(i);
                    }
                    choice = wrong.isEmpty() ? 0 : wrong.get(rng.nextInt(wrong.size()));
                }

                long delay = switch (difficulty) {
                    case EASY -> 3500L + rng.nextInt(2200);
                    case MEDIUM -> 2200L + rng.nextInt(1600);
                    case HARD -> 1250L + rng.nextInt(1100);
                };
                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("optionIndex", choice);
                return Optional.of(new BotDecision("ANSWER", payload, delay));
            }
        };
    }

    private static int solvePromptIndex(String prompt, List<Integer> options) {
        Matcher m = MATH_PROMPT.matcher(prompt);
        if (!m.matches()) return -1;
        int a = Integer.parseInt(m.group(1));
        String op = m.group(2);
        int b = Integer.parseInt(m.group(3));
        int ans = switch (op) {
            case "+" -> a + b;
            case "-", "−" -> a - b;
            case "*", "×" -> a * b;
            default -> Integer.MIN_VALUE;
        };
        return options.indexOf(ans);
    }
}
