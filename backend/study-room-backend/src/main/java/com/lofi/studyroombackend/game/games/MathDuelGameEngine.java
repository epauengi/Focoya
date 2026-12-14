package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameCatalogEntry;
import com.lofi.studyroombackend.game.engine.GameEngine;
import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.engine.ScheduledTickRequest;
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
 * Simultaneous 10-question Math Duel inspired by assishmoncs/battlebox.
 * Hides correctIndex during QUESTION phase via toPublicView().
 */
@Component
public class MathDuelGameEngine implements GameEngine {
    public static final int TOTAL_QUESTIONS = 10;
    public static final int TARGET_SCORE = 6;
    public static final int QUESTION_SECONDS = 12;
    private static final long RESULT_PAUSE_MS = 1200L;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record MathQuestion(String prompt, List<Integer> options, int correctIndex) {}

    public static final class MathDuelState {
        private final List<MathQuestion> questions;
        private int questionIndex = 0;
        private String phase = "QUESTION"; // QUESTION | ROUND_RESULT | FINISHED
        private Long questionDeadlineEpochMs;
        private Integer p1Choice;
        private Integer p2Choice;
        private String lastRoundWinner;
        private int scoreP1;
        private int scoreP2;
        private long tickToken = 1L;

        public MathDuelState(List<MathQuestion> questions, Instant now) {
            this.questions = questions;
            this.questionDeadlineEpochMs = now.plusSeconds(QUESTION_SECONDS).toEpochMilli();
        }
    }

    @Override
    public GameType type() {
        return GameType.MATH_DUEL;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.MATH_DUEL,
                "Đấu tính nhẩm",
                "Tốc độ",
                "Tranh tài tính nhanh 10 câu hỏi trắc nghiệm. Trả lời đúng trước để ghi điểm.",
                GameMode.SIMULTANEOUS,
                "1–2 phút",
                true,
                QUESTION_SECONDS,
                List.of(12),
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
        List<MathQuestion> qs = new ArrayList<>(TOTAL_QUESTIONS);
        for (int i = 0; i < TOTAL_QUESTIONS; i++) {
            qs.add(generateQuestion(i));
        }
        return new MathDuelState(qs, now);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        MathDuelState state = (MathDuelState) rawState;
        if (!"ANSWER".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (!"QUESTION".equals(state.phase)) {
            return ActionResult.rejected("ROUND_SETTLED", "Câu hỏi này đã kết thúc.");
        }
        if (payload == null || !payload.has("optionIndex") || !payload.get("optionIndex").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu đáp án lựa chọn.");
        }
        int choice = payload.get("optionIndex").asInt();
        if (choice < 0 || choice >= 4) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Đáp án không hợp lệ.");
        }

        if (actor == PlayerSlot.P1) {
            if (state.p1Choice != null) {
                return ActionResult.rejected("ALREADY_ANSWERED", "Bạn đã trả lời câu hỏi này rồi.");
            }
            state.p1Choice = choice;
        } else {
            if (state.p2Choice != null) {
                return ActionResult.rejected("ALREADY_ANSWERED", "Bạn đã trả lời câu hỏi này rồi.");
            }
            state.p2Choice = choice;
        }

        MathQuestion q = state.questions.get(state.questionIndex);
        if (choice == q.correctIndex()) {
            return settleQuestion(state, actor);
        }
        if (state.p1Choice != null && state.p2Choice != null) {
            return settleQuestion(state, null);
        }
        return ActionResult.ok(false);
    }

    @Override
    public ActionResult onScheduledTick(Object rawState, String tickType, long token, Instant now) {
        MathDuelState state = (MathDuelState) rawState;
        if (!"NEXT_QUESTION".equals(tickType) || !"ROUND_RESULT".equals(state.phase) || state.tickToken != token) {
            return ActionResult.noop();
        }
        state.questionIndex++;
        state.phase = "QUESTION";
        state.p1Choice = null;
        state.p2Choice = null;
        state.lastRoundWinner = null;
        state.questionDeadlineEpochMs = now.plusSeconds(QUESTION_SECONDS).toEpochMilli();
        state.tickToken++;
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        MathDuelState state = (MathDuelState) rawState;
        if (!"QUESTION".equals(state.phase)) {
            return ActionResult.noop();
        }
        return settleQuestion(state, null);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        MathDuelState state = (MathDuelState) rawState;
        MathQuestion q = state.questions.get(state.questionIndex);
        boolean revealAnswer = !"QUESTION".equals(state.phase);

        Map<String, Object> view = new HashMap<>();
        view.put("questionNumber", state.questionIndex + 1);
        view.put("totalQuestions", TOTAL_QUESTIONS);
        view.put("targetScore", TARGET_SCORE);
        view.put("phase", state.phase);
        view.put("prompt", q.prompt());
        view.put("options", q.options());
        view.put("correctIndex", revealAnswer ? q.correctIndex() : null);
        view.put("p1Answered", state.p1Choice != null);
        view.put("p2Answered", state.p2Choice != null);
        view.put("myChoice", viewer == PlayerSlot.P1 ? state.p1Choice : viewer == PlayerSlot.P2 ? state.p2Choice : null);
        view.put("lastRoundWinner", state.lastRoundWinner);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return null;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        MathDuelState state = (MathDuelState) rawState;
        return "QUESTION".equals(state.phase) ? state.questionDeadlineEpochMs : null;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        MathDuelState state = (MathDuelState) rawState;
        return new int[]{state.scoreP1, state.scoreP2};
    }

    private static ActionResult settleQuestion(MathDuelState state, PlayerSlot winner) {
        state.questionDeadlineEpochMs = null;
        if (winner == PlayerSlot.P1) {
            state.scoreP1++;
        } else if (winner == PlayerSlot.P2) {
            state.scoreP2++;
        }
        state.lastRoundWinner = winner == null ? null : winner.name();

        boolean matchOver = state.scoreP1 >= TARGET_SCORE
                || state.scoreP2 >= TARGET_SCORE
                || state.questionIndex + 1 >= TOTAL_QUESTIONS;

        if (matchOver) {
            state.phase = "FINISHED";
            state.tickToken++;
            if (state.scoreP1 > state.scoreP2) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (state.scoreP2 > state.scoreP1) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.phase = "ROUND_RESULT";
        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("NEXT_QUESTION", RESULT_PAUSE_MS, state.tickToken));
    }

    private static MathQuestion generateQuestion(int index) {
        int tier = index / 3; // 0..3 gentle difficulty ramp
        int op = RANDOM.nextInt(3);
        int a;
        int b;
        int answer;
        String prompt;

        if (op == 0) {
            int max = 25 + tier * 20;
            a = 8 + RANDOM.nextInt(max);
            b = 7 + RANDOM.nextInt(max);
            answer = a + b;
            prompt = a + " + " + b + " = ?";
        } else if (op == 1) {
            int max = 30 + tier * 22;
            b = 5 + RANDOM.nextInt(max / 2);
            answer = 5 + RANDOM.nextInt(max / 2);
            a = b + answer;
            prompt = a + " − " + b + " = ?";
        } else {
            int maxFactor = 9 + tier * 3;
            a = 3 + RANDOM.nextInt(maxFactor);
            b = 3 + RANDOM.nextInt(Math.min(12, maxFactor));
            answer = a * b;
            prompt = a + " × " + b + " = ?";
        }

        Set<Integer> unique = new HashSet<>();
        unique.add(answer);
        int[] offsets = {-10, -4, -3, -2, -1, 1, 2, 3, 4, 10};
        while (unique.size() < 4) {
            int delta = offsets[RANDOM.nextInt(offsets.length)];
            int candidate = answer + delta;
            if (candidate >= 0) {
                unique.add(candidate);
            }
        }
        List<Integer> options = new ArrayList<>(unique);
        Collections.shuffle(options, RANDOM);
        return new MathQuestion(prompt, List.copyOf(options), options.indexOf(answer));
    }
}
