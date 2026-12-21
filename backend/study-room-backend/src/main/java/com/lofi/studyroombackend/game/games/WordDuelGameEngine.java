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

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Simultaneous 1v1 Wordle Duel inspired by o-ohst/mordle.
 * Hides each player's guessed letters from the opponent (only revealing color patterns).
 */
@Component
public class WordDuelGameEngine implements GameEngine {
    public static final int WORD_LENGTH = 5;
    public static final int MAX_ATTEMPTS = 6;
    public static final int DEFAULT_MATCH_SECONDS = 120;
    private static final Pattern WORD_PATTERN = Pattern.compile("^[A-Z]{5}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final List<String> WORD_BANK = List.of(
            "STUDY", "FOCUS", "BRAIN", "CLOCK", "LIGHT", "MUSIC", "PLANT", "WATER", "CLOUD", "DREAM",
            "OCEAN", "FLAME", "CROWN", "SMART", "MAGIC", "RIVER", "SPARK", "TIGER", "WORLD", "EARTH",
            "PEARL", "STONE", "QUEST", "SKILL", "THINK", "LEARN", "FLASH", "QUIET", "PEACE", "SMILE",
            "POWER", "GREEN", "AMBER", "AZURE", "CORAL", "GLASS", "METAL", "STEEL", "SPACE", "STARS",
            "SOLAR", "LUNAR", "COMET", "ORBIT", "PRISM", "CHESS", "SCORE", "ROUND", "MATCH", "PRIZE",
            "SPEED", "QUICK", "SWIFT", "SHARP", "CLEAR", "CLEAN", "FRESH", "CRISP", "SOLID", "PRIME",
            "ALPHA", "OMEGA", "DELTA", "GAMMA", "LOGIC", "PROOF", "GRAPH", "CHART", "NOTES", "PAPER",
            "BOOKS", "NOVEL", "STORY", "WRITE", "CRAFT", "BUILD", "SHAPE", "FRAME", "BOARD", "TABLE",
            "CHAIR", "HOUSE", "TOWER", "VAULT", "GUARD", "SPEAR", "SWORD", "ARROW",
            "BLADE", "ARMOR", "LANCE", "ROYAL", "NOBLE", "BRAVE", "HEART", "SOULS",
            "VOICE", "SOUND", "CHIME", "BELLS", "DRUMS", "PIANO", "FLUTE", "CHORD", "TEMPO", "PULSE",
            "BADGE", "DANCE", "STAGE", "SCENE", "DRAMA", "PAINT", "BRUSH", "COLOR",
            "SHADE", "FROST", "STORM", "WINDS", "RAINY", "SUNNY", "BLOOM", "PETAL", "LEAFS", "TREES",
            "WOODS", "TRAIL", "HILLS", "MOUNT", "CLIFF", "COAST", "BEACH", "WAVES", "SHELL", "DRIFT",
            "SAILS", "SHIPS", "FLEET", "RADAR", "SONAR", "PILOT", "PLANE", "WINGS", "TRACK", "ROUTE",
            "MAPLE", "CEDAR", "OLIVE", "LEMON", "BERRY", "APPLE", "GRAPE", "MANGO", "PEACH", "MELON",
            "HONEY", "SUGAR", "SPICE", "BREAD", "TOAST", "ROAST", "LATTE", "MOCHA", "COCOA", "CREAM",
            "STEAM", "EMBER", "GLOWS", "SHINE", "GLEAM", "BLINK", "TRACE", "SOLVE", "GUESS", "CODES",
            "TRUTH", "LEVEL", "BONUS", "UNITY", "TRUST", "FAITH", "GRACE", "CHARM",
            "HAPPY", "JOLLY", "MERRY", "LUCKY", "PROUD", "EAGER", "READY", "GRAND", "SUPER", "EXTRA",
            "VITAL", "ALIVE", "AWAKE", "AGILE", "ALERT", "CALMS", "STILL", "POISE", "GRIND"
    );

    // Ensure strictly 5-letter uppercase words at class load.
    private static final List<String> CLEAN_WORDS = WORD_BANK.stream()
            .filter(w -> WORD_PATTERN.matcher(w).matches())
            .distinct()
            .toList();

    public static List<String> wordBank() {
        return CLEAN_WORDS;
    }

    public record WordGuessEntry(String word, List<Integer> statuses) {}

    public static final class WordDuelState {
        private final String targetWord;
        private final List<WordGuessEntry> guessesP1 = new ArrayList<>();
        private final List<WordGuessEntry> guessesP2 = new ArrayList<>();
        private int bestScoreP1;
        private int bestScoreP2;
        private boolean finished;
        private final long deadlineEpochMs;

        public WordDuelState(String targetWord, Instant now, int matchSeconds) {
            this.targetWord = targetWord;
            this.deadlineEpochMs = now.plusSeconds(matchSeconds).toEpochMilli();
        }
    }

    @Override
    public GameType type() {
        return GameType.WORD_DUEL;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.WORD_DUEL,
                "Đấu Chữ (Wordle 1v1)",
                "Trí nhớ & Suy luận",
                "Cùng giải một từ tiếng Anh 5 chữ cái trong tối đa 6 lượt. Ai tìm ra trước hoặc điểm gợi ý cao hơn thắng.",
                GameMode.SIMULTANEOUS,
                "2–3 phút",
                true,
                DEFAULT_MATCH_SECONDS,
                List.of(90, 120, 180),
                Map.of()
        );
    }

    @Override
    public boolean hasHiddenState() {
        return true;
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        int matchSeconds = DEFAULT_MATCH_SECONDS;
        if (config != null && config.get("turnSeconds") instanceof Number num) {
            int candidate = num.intValue();
            if (candidate >= 60 && candidate <= 300) {
                matchSeconds = candidate;
            }
        }
        String secret = CLEAN_WORDS.get(RANDOM.nextInt(CLEAN_WORDS.size()));
        return new WordDuelState(secret, now, matchSeconds);
    }

    public Object createInitialStateWithSecretForTest(String secretWord, Instant now, int matchSeconds) {
        return new WordDuelState(secretWord.toUpperCase(Locale.ROOT), now, matchSeconds);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        WordDuelState state = (WordDuelState) rawState;
        if (state.finished) {
            return ActionResult.rejected("MATCH_FINISHED", "Trận đấu đã kết thúc.");
        }
        if (!"GUESS".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (payload == null || !payload.has("word") || !payload.get("word").isTextual()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Vui lòng nhập từ gồm 5 chữ cái.");
        }

        String guess = payload.get("word").asText().trim().toUpperCase(Locale.ROOT);
        if (!WORD_PATTERN.matcher(guess).matches()) {
            return ActionResult.rejected("INVALID_WORD", "Từ đoán phải gồm đúng 5 chữ cái A–Z.");
        }

        List<WordGuessEntry> targetList = actor == PlayerSlot.P1 ? state.guessesP1 : state.guessesP2;
        if (targetList.size() >= MAX_ATTEMPTS) {
            return ActionResult.rejected("NO_ATTEMPTS_LEFT", "Bạn đã dùng hết 6 lượt đoán.");
        }

        List<Integer> statuses = evaluateWordleGuess(guess, state.targetWord);
        targetList.add(new WordGuessEntry(guess, statuses));

        int greens = 0;
        int yellows = 0;
        for (int st : statuses) {
            if (st == 2) greens++;
            else if (st == 1) yellows++;
        }
        int score = greens * 3 + yellows;
        if (actor == PlayerSlot.P1) {
            state.bestScoreP1 = Math.max(state.bestScoreP1, score);
        } else {
            state.bestScoreP2 = Math.max(state.bestScoreP2, score);
        }

        if (guess.equals(state.targetWord)) {
            state.finished = true;
            return ActionResult.finished(actor, GameWinReason.CODE_CRACKED);
        }

        if (state.guessesP1.size() >= MAX_ATTEMPTS && state.guessesP2.size() >= MAX_ATTEMPTS) {
            state.finished = true;
            if (state.bestScoreP1 > state.bestScoreP2) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (state.bestScoreP2 > state.bestScoreP1) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        return ActionResult.ok(false);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        WordDuelState state = (WordDuelState) rawState;
        if (state.finished) {
            return ActionResult.noop();
        }
        state.finished = true;
        if (state.bestScoreP1 > state.bestScoreP2) {
            return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
        }
        if (state.bestScoreP2 > state.bestScoreP1) {
            return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
        }
        return ActionResult.finished(null, GameWinReason.DRAW);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        WordDuelState state = (WordDuelState) rawState;
        List<Map<String, Object>> myGuesses = List.of();
        List<List<Integer>> oppPatterns = List.of();

        if (viewer == PlayerSlot.P1) {
            myGuesses = state.guessesP1.stream().map(WordDuelGameEngine::toGuessDto).toList();
            oppPatterns = state.guessesP2.stream().map(WordGuessEntry::statuses).toList();
        } else if (viewer == PlayerSlot.P2) {
            myGuesses = state.guessesP2.stream().map(WordDuelGameEngine::toGuessDto).toList();
            oppPatterns = state.guessesP1.stream().map(WordGuessEntry::statuses).toList();
        }

        Map<String, Object> view = new HashMap<>();
        view.put("wordLength", WORD_LENGTH);
        view.put("maxAttempts", MAX_ATTEMPTS);
        view.put("myGuesses", myGuesses);
        view.put("oppPatterns", oppPatterns);
        view.put("p1Patterns", state.guessesP1.stream().map(WordGuessEntry::statuses).toList());
        view.put("p2Patterns", state.guessesP2.stream().map(WordGuessEntry::statuses).toList());
        view.put("p1Attempts", state.guessesP1.size());
        view.put("p2Attempts", state.guessesP2.size());
        view.put("finished", state.finished);
        view.put("revealedWord", state.finished ? state.targetWord : null);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return null;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        return ((WordDuelState) rawState).deadlineEpochMs;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        WordDuelState state = (WordDuelState) rawState;
        return new int[]{state.bestScoreP1, state.bestScoreP2};
    }

    public static List<Integer> evaluateWordleGuess(String guess, String target) {
        int[] result = new int[WORD_LENGTH];
        int[] remaining = new int[26];
        for (int i = 0; i < WORD_LENGTH; i++) {
            char g = guess.charAt(i);
            char t = target.charAt(i);
            if (g == t) {
                result[i] = 2;
            } else {
                remaining[t - 'A']++;
            }
        }
        for (int i = 0; i < WORD_LENGTH; i++) {
            if (result[i] == 2) continue;
            int idx = guess.charAt(i) - 'A';
            if (remaining[idx] > 0) {
                result[i] = 1;
                remaining[idx]--;
            }
        }
        List<Integer> list = new ArrayList<>(WORD_LENGTH);
        for (int s : result) {
            list.add(s);
        }
        return List.copyOf(list);
    }

    private static Map<String, Object> toGuessDto(WordGuessEntry entry) {
        return Map.of("word", entry.word(), "statuses", entry.statuses());
    }
}
