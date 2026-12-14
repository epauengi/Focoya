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
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Bulls and Cows (4 unique digits) inspired by tridpt/TwoPlayerGames.
 * Protects each player's secret code via per-viewer projection.
 */
@Component
public class BullsAndCowsGameEngine implements GameEngine {
    public static final int CODE_LENGTH = 4;
    public static final int MAX_TURNS = 10;
    public static final int SETUP_SECONDS = 45;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record GuessEntry(int turn, String code, int bulls, int cows) {}

    public static final class BullsAndCowsState {
        private String phase = "SETUP";
        private Long setupDeadlineEpochMs;
        private String secretP1;
        private String secretP2;
        private final PlayerSlot startingPlayer;
        private PlayerSlot currentTurn;
        private final List<GuessEntry> guessesP1 = new ArrayList<>();
        private final List<GuessEntry> guessesP2 = new ArrayList<>();

        public BullsAndCowsState(PlayerSlot startingPlayer, Instant now) {
            this.startingPlayer = startingPlayer;
            this.setupDeadlineEpochMs = now.plusSeconds(SETUP_SECONDS).toEpochMilli();
        }
    }

    @Override
    public GameType type() {
        return GameType.BULLS_AND_COWS;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.BULLS_AND_COWS,
                "Đoán mã số",
                "Trí nhớ & Suy luận",
                "Đặt mật mã 4 chữ số khác nhau và giải mã đối thủ bằng gợi ý Bull & Cow.",
                GameMode.TURN_BASED,
                "3–5 phút",
                true,
                30,
                List.of(20, 30, 45, 60),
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
        return new BullsAndCowsState(startingPlayer, now);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        BullsAndCowsState state = (BullsAndCowsState) rawState;
        if ("SETUP".equals(state.phase)) {
            String code;
            if ("AUTO_SECRET".equals(actionType)) {
                code = generateRandomSecret();
            } else if ("SET_SECRET".equals(actionType)) {
                if (payload == null || !payload.has("code") || !payload.get("code").isTextual()) {
                    return ActionResult.rejected("INVALID_CODE", "Mã bí mật phải gồm 4 chữ số khác nhau.");
                }
                code = payload.get("code").asText().trim();
                if (!isValidSecret(code)) {
                    return ActionResult.rejected("INVALID_CODE", "Mã bí mật phải gồm đúng 4 chữ số khác nhau đôi một.");
                }
            } else {
                return ActionResult.rejected("INVALID_PHASE", "Hãy hoàn tất đặt mã bí mật trước khi đoán.");
            }

            if (actor == PlayerSlot.P1) {
                if (state.secretP1 != null) {
                    return ActionResult.rejected("ALREADY_SET", "Bạn đã khóa mã bí mật.");
                }
                state.secretP1 = code;
            } else {
                if (state.secretP2 != null) {
                    return ActionResult.rejected("ALREADY_SET", "Bạn đã khóa mã bí mật.");
                }
                state.secretP2 = code;
            }

            if (state.secretP1 != null && state.secretP2 != null) {
                beginGuessing(state);
                return ActionResult.ok(true);
            }
            return ActionResult.ok(false);
        }

        if (!"GUESSING".equals(state.phase) || !"GUESS".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Thao tác không hợp lệ ở giai đoạn hiện tại.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt đoán của bạn.");
        }
        if (payload == null || !payload.has("code") || !payload.get("code").isTextual()) {
            return ActionResult.rejected("INVALID_CODE", "Vui lòng nhập 4 chữ số khác nhau.");
        }
        String guess = payload.get("code").asText().trim();
        if (!isValidSecret(guess)) {
            return ActionResult.rejected("INVALID_CODE", "Lượt đoán phải gồm đúng 4 chữ số khác nhau.");
        }

        String targetSecret = actor == PlayerSlot.P1 ? state.secretP2 : state.secretP1;
        int bulls = 0;
        int cows = 0;
        for (int i = 0; i < CODE_LENGTH; i++) {
            char ch = guess.charAt(i);
            if (ch == targetSecret.charAt(i)) {
                bulls++;
            } else if (targetSecret.indexOf(ch) >= 0) {
                cows++;
            }
        }

        List<GuessEntry> targetList = actor == PlayerSlot.P1 ? state.guessesP1 : state.guessesP2;
        targetList.add(new GuessEntry(targetList.size() + 1, guess, bulls, cows));

        if (bulls == CODE_LENGTH) {
            state.phase = "FINISHED";
            state.currentTurn = null;
            return ActionResult.finished(actor, GameWinReason.CODE_CRACKED);
        }
        if (state.guessesP1.size() >= MAX_TURNS && state.guessesP2.size() >= MAX_TURNS) {
            state.phase = "FINISHED";
            state.currentTurn = null;
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        BullsAndCowsState state = (BullsAndCowsState) rawState;
        if ("SETUP".equals(state.phase)) {
            if (state.secretP1 == null) state.secretP1 = generateRandomSecret();
            if (state.secretP2 == null) state.secretP2 = generateRandomSecret();
            beginGuessing(state);
            return ActionResult.ok(true);
        }
        if ("GUESSING".equals(state.phase) && state.currentTurn != null) {
            PlayerSlot winner = state.currentTurn.opposite();
            state.phase = "FINISHED";
            state.currentTurn = null;
            return ActionResult.finished(winner, GameWinReason.TIMEOUT);
        }
        return ActionResult.noop();
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        BullsAndCowsState state = (BullsAndCowsState) rawState;
        boolean finished = "FINISHED".equals(state.phase);
        Map<String, Object> view = new HashMap<>();
        view.put("phase", state.phase);
        view.put("maxTurns", MAX_TURNS);
        view.put("p1Ready", state.secretP1 != null);
        view.put("p2Ready", state.secretP2 != null);
        view.put("guessesP1", List.copyOf(state.guessesP1));
        view.put("guessesP2", List.copyOf(state.guessesP2));
        view.put("mySecret", viewer == PlayerSlot.P1 ? state.secretP1 : viewer == PlayerSlot.P2 ? state.secretP2 : null);
        view.put("secretP1", finished ? state.secretP1 : null);
        view.put("secretP2", finished ? state.secretP2 : null);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((BullsAndCowsState) rawState).currentTurn;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        BullsAndCowsState state = (BullsAndCowsState) rawState;
        return "SETUP".equals(state.phase) ? state.setupDeadlineEpochMs : null;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        BullsAndCowsState state = (BullsAndCowsState) rawState;
        return new int[]{state.guessesP1.size(), state.guessesP2.size()};
    }

    private static void beginGuessing(BullsAndCowsState state) {
        state.phase = "GUESSING";
        state.setupDeadlineEpochMs = null;
        state.currentTurn = state.startingPlayer;
    }

    public static boolean isValidSecret(String code) {
        if (code == null || code.length() != CODE_LENGTH) {
            return false;
        }
        Set<Character> seen = new HashSet<>();
        for (int i = 0; i < CODE_LENGTH; i++) {
            char ch = code.charAt(i);
            if (ch < '0' || ch > '9' || !seen.add(ch)) {
                return false;
            }
        }
        return true;
    }

    public static String generateRandomSecret() {
        List<Character> digits = new ArrayList<>(10);
        for (char c = '0'; c <= '9'; c++) {
            digits.add(c);
        }
        Collections.shuffle(digits, RANDOM);
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            sb.append(digits.get(i));
        }
        return sb.toString();
    }
}
