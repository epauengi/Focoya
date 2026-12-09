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
import java.util.List;
import java.util.Map;

/**
 * 4x4 Memory Match (8 pairs) inspired by assishmoncs/battlebox.
 * Protects unflipped card symbols via toPublicView().
 */
@Component
public class MemoryMatchGameEngine implements GameEngine {
    public static final int TOTAL_CARDS = 16;
    public static final int TOTAL_PAIRS = 8;
    public static final long MISMATCH_REVEAL_MS = 950L;
    private static final SecureRandom RANDOM = new SecureRandom();

    public static final class MemoryMatchState {
        private final int[] symbols = new int[TOTAL_CARDS];
        private final int[] matchedBy = new int[TOTAL_CARDS];
        private final List<Integer> openIndices = new ArrayList<>(2);
        private boolean resolving;
        private boolean finished;
        private long tickToken;
        private int pairsP1;
        private int pairsP2;
        private PlayerSlot currentTurn;

        public MemoryMatchState(PlayerSlot startingPlayer) {
            List<Integer> deck = new ArrayList<>(TOTAL_CARDS);
            for (int pair = 0; pair < TOTAL_PAIRS; pair++) {
                deck.add(pair);
                deck.add(pair);
            }
            Collections.shuffle(deck, RANDOM);
            for (int i = 0; i < TOTAL_CARDS; i++) {
                symbols[i] = deck.get(i);
            }
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.MEMORY_MATCH;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.MEMORY_MATCH,
                "Lật thẻ (Memory Match)",
                "Trí nhớ & Suy luận",
                "Tìm 8 cặp biểu tượng trên lưới 4×4. Ghép đúng để ghi điểm và đi tiếp.",
                GameMode.TURN_BASED,
                "2–3 phút",
                true,
                20,
                List.of(15, 20, 30),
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
        return new MemoryMatchState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        MemoryMatchState state = (MemoryMatchState) rawState;
        if (!"FLIP".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (state.resolving) {
            return ActionResult.rejected("CARDS_RESOLVING", "Đang úp lại 2 thẻ vừa lật.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("index") || !payload.get("index").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu vị trí thẻ cần lật.");
        }

        int index = payload.get("index").asInt();
        if (index < 0 || index >= TOTAL_CARDS) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Vị trí thẻ không hợp lệ.");
        }
        if (state.matchedBy[index] != 0) {
            return ActionResult.rejected("ALREADY_MATCHED", "Thẻ này đã được ghép cặp.");
        }
        if (state.openIndices.contains(index)) {
            return ActionResult.rejected("ALREADY_OPEN", "Thẻ này đang được lật.");
        }

        state.openIndices.add(index);
        if (state.openIndices.size() == 1) {
            return ActionResult.ok(false);
        }

        int firstIdx = state.openIndices.get(0);
        int secondIdx = state.openIndices.get(1);
        if (state.symbols[firstIdx] == state.symbols[secondIdx]) {
            state.matchedBy[firstIdx] = actor.value();
            state.matchedBy[secondIdx] = actor.value();
            state.openIndices.clear();
            if (actor == PlayerSlot.P1) {
                state.pairsP1++;
            } else {
                state.pairsP2++;
            }
            if (state.pairsP1 + state.pairsP2 >= TOTAL_PAIRS) {
                state.finished = true;
                state.currentTurn = null;
                if (state.pairsP1 > state.pairsP2) {
                    return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
                }
                if (state.pairsP2 > state.pairsP1) {
                    return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
                }
                return ActionResult.finished(null, GameWinReason.DRAW);
            }
            return ActionResult.ok(true);
        }

        state.resolving = true;
        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("HIDE_MISMATCH", MISMATCH_REVEAL_MS, state.tickToken));
    }

    @Override
    public ActionResult onScheduledTick(Object rawState, String tickType, long token, Instant now) {
        MemoryMatchState state = (MemoryMatchState) rawState;
        if (!"HIDE_MISMATCH".equals(tickType) || !state.resolving || state.tickToken != token) {
            return ActionResult.noop();
        }
        state.openIndices.clear();
        state.resolving = false;
        if (state.currentTurn != null) {
            state.currentTurn = state.currentTurn.opposite();
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        MemoryMatchState state = (MemoryMatchState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.finished = true;
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        MemoryMatchState state = (MemoryMatchState) rawState;
        List<Map<String, Object>> cards = new ArrayList<>(TOTAL_CARDS);
        for (int i = 0; i < TOTAL_CARDS; i++) {
            boolean matched = state.matchedBy[i] != 0;
            boolean open = state.openIndices.contains(i);
            boolean visible = matched || open || state.finished;
            Map<String, Object> card = new HashMap<>();
            card.put("index", i);
            card.put("matchedBy", state.matchedBy[i]);
            card.put("revealed", open);
            card.put("symbolId", visible ? state.symbols[i] : null);
            cards.add(card);
        }
        Map<String, Object> view = new HashMap<>();
        view.put("cards", cards);
        view.put("resolving", state.resolving);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((MemoryMatchState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        MemoryMatchState state = (MemoryMatchState) rawState;
        return new int[]{state.pairsP1, state.pairsP2};
    }
}
