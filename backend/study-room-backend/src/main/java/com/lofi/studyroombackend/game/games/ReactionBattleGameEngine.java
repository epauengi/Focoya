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
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Best-of-5 Reaction Battle inspired by assishmoncs/battlebox.
 * Server schedules the randomized signal delay so clients cannot predict GO timing.
 */
@Component
public class ReactionBattleGameEngine implements GameEngine {
    public static final int TARGET_POINTS = 3;
    public static final int MAX_ROUNDS = 5;
    private static final long MIN_WAIT_MS = 1600L;
    private static final long MAX_WAIT_MS = 4200L;
    private static final long ROUND_TIMEOUT_MS = 5000L;
    private static final long BETWEEN_ROUNDS_MS = 1800L;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record RoundSummary(int round, String winnerSlot, String note, Long reactionMs) {}

    public static final class ReactionState {
        private int round = 1;
        private String phase = "WAITING"; // WAITING | GO | ROUND_RESULT | FINISHED
        private int pointsP1;
        private int pointsP2;
        private long tickToken = 1L;
        private Instant goAt;
        private String lastRoundWinner;
        private String lastRoundNote;
        private Long lastReactionMs;
        private final List<RoundSummary> history = new ArrayList<>();

        public long initialDelayMs() {
            return MIN_WAIT_MS + RANDOM.nextInt((int) (MAX_WAIT_MS - MIN_WAIT_MS + 1));
        }
    }

    @Override
    public GameType type() {
        return GameType.REACTION_BATTLE;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.REACTION_BATTLE,
                "Đấu phản xạ",
                "Tốc độ",
                "Chờ tín hiệu xanh bật sáng rồi nhấn nhanh nhất qua 5 hiệp (chạm 3 thắng).",
                GameMode.SIMULTANEOUS,
                "1–2 phút",
                false,
                15,
                List.of(15),
                Map.of()
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return new ReactionState();
    }

    @Override
    public ScheduledTickRequest initialTick(Object rawState) {
        ReactionState state = (ReactionState) rawState;
        return new ScheduledTickRequest("GO", state.initialDelayMs(), state.tickToken);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        ReactionState state = (ReactionState) rawState;
        if (!"REACT".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if ("ROUND_RESULT".equals(state.phase) || "FINISHED".equals(state.phase)) {
            return ActionResult.rejected("ROUND_SETTLED", "Hiệp này đã có kết quả, hãy chờ hiệp mới.");
        }

        if ("WAITING".equals(state.phase)) {
            // False start: opponent wins the round
            PlayerSlot roundWinner = actor.opposite();
            return settleRound(state, roundWinner, "FALSE_START", null);
        }

        if ("GO".equals(state.phase)) {
            long reactionMs = state.goAt == null ? 0L : Math.max(0L, Duration.between(state.goAt, now).toMillis());
            return settleRound(state, actor, "FASTEST", reactionMs);
        }

        return ActionResult.rejected("INVALID_PHASE", "Không thể phản xạ lúc này.");
    }

    @Override
    public ActionResult onScheduledTick(Object rawState, String tickType, long token, Instant now) {
        ReactionState state = (ReactionState) rawState;
        if (state.tickToken != token || "FINISHED".equals(state.phase)) {
            return ActionResult.noop();
        }
        if ("GO".equals(tickType) && "WAITING".equals(state.phase)) {
            state.phase = "GO";
            state.goAt = now;
            state.tickToken++;
            return ActionResult.ok(false, new ScheduledTickRequest("ROUND_TIMEOUT", ROUND_TIMEOUT_MS, state.tickToken));
        }
        if ("ROUND_TIMEOUT".equals(tickType) && "GO".equals(state.phase)) {
            return settleRound(state, null, "NO_RESPONSE", null);
        }
        if ("NEXT_ROUND".equals(tickType) && "ROUND_RESULT".equals(state.phase)) {
            state.round++;
            state.phase = "WAITING";
            state.goAt = null;
            state.lastRoundWinner = null;
            state.lastRoundNote = null;
            state.lastReactionMs = null;
            state.tickToken++;
            return ActionResult.ok(false, new ScheduledTickRequest("GO", state.initialDelayMs(), state.tickToken));
        }
        return ActionResult.noop();
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        return ActionResult.noop();
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        ReactionState state = (ReactionState) rawState;
        Map<String, Object> view = new HashMap<>();
        view.put("round", state.round);
        view.put("maxRounds", MAX_ROUNDS);
        view.put("targetPoints", TARGET_POINTS);
        view.put("phase", state.phase);
        view.put("lastRoundWinner", state.lastRoundWinner);
        view.put("lastRoundNote", state.lastRoundNote);
        view.put("lastReactionMs", state.lastReactionMs);
        view.put("history", List.copyOf(state.history));
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return null;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        ReactionState state = (ReactionState) rawState;
        return new int[]{state.pointsP1, state.pointsP2};
    }

    private static ActionResult settleRound(ReactionState state, PlayerSlot winner, String note, Long reactionMs) {
        if (winner == PlayerSlot.P1) {
            state.pointsP1++;
        } else if (winner == PlayerSlot.P2) {
            state.pointsP2++;
        }
        state.lastRoundWinner = winner == null ? null : winner.name();
        state.lastRoundNote = note;
        state.lastReactionMs = reactionMs;
        state.history.add(new RoundSummary(state.round, state.lastRoundWinner, note, reactionMs));

        boolean matchOver = state.pointsP1 >= TARGET_POINTS
                || state.pointsP2 >= TARGET_POINTS
                || state.round >= MAX_ROUNDS;

        if (matchOver) {
            state.phase = "FINISHED";
            state.tickToken++;
            if (state.pointsP1 > state.pointsP2) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (state.pointsP2 > state.pointsP1) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        state.phase = "ROUND_RESULT";
        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("NEXT_ROUND", BETWEEN_ROUNDS_MS, state.tickToken));
    }
}
