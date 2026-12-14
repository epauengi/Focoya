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

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Kalah-6 Mancala inspired by moparisthebest/mancala & son-of-mountain/Mancala.
 * Layout: 0..5 = P1 pits, 6 = P1 store, 7..12 = P2 pits, 13 = P2 store.
 */
@Component
public class MancalaGameEngine implements GameEngine {
    public static final int PITS_PER_SIDE = 6;
    public static final int TOTAL_PITS = 14;
    public static final int P1_STORE = 6;
    public static final int P2_STORE = 13;
    public static final int INITIAL_STONES = 4;

    public static final class MancalaState {
        private final int[] pits = new int[TOTAL_PITS];
        private PlayerSlot currentTurn;
        private Integer lastPit;
        private Integer lastLanded;
        private boolean extraTurn;
        private int capturedCount;
        private List<Integer> sownPath = List.of();

        public MancalaState(PlayerSlot startingPlayer) {
            for (int i = 0; i < P1_STORE; i++) {
                pits[i] = INITIAL_STONES;
            }
            for (int i = 7; i < P2_STORE; i++) {
                pits[i] = INITIAL_STONES;
            }
            this.currentTurn = startingPlayer;
        }
    }

    @Override
    public GameType type() {
        return GameType.MANCALA;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.MANCALA,
                "Ô Ăn Quan (Mancala)",
                "Chiến thuật",
                "Rải 4 hạt ngược chiều kim đồng hồ để tích kho. Hạt cuối vào kho được đi tiếp; vào ô trống bên mình sẽ ăn ô đối diện.",
                GameMode.TURN_BASED,
                "3–5 phút",
                false,
                25,
                List.of(15, 25, 35, 45),
                Map.of()
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return new MancalaState(startingPlayer);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        MancalaState state = (MancalaState) rawState;
        if (!"SOW".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }
        if (payload == null || !payload.has("pit") || !payload.get("pit").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu chỉ số ô cần rải hạt.");
        }

        int pit = payload.get("pit").asInt();
        if (!isOwnPit(actor, pit)) {
            return ActionResult.rejected("INVALID_PIT", "Bạn chỉ có thể chọn ô bên phần sân của mình.");
        }
        int stones = state.pits[pit];
        if (stones <= 0) {
            return ActionResult.rejected("EMPTY_PIT", "Ô này đang trống, hãy chọn ô có hạt.");
        }

        int ownStore = actor == PlayerSlot.P1 ? P1_STORE : P2_STORE;
        int oppStore = actor == PlayerSlot.P1 ? P2_STORE : P1_STORE;

        state.pits[pit] = 0;
        List<Integer> path = new ArrayList<>(stones);
        int idx = pit;
        while (stones > 0) {
            idx = (idx + 1) % TOTAL_PITS;
            if (idx == oppStore) {
                continue;
            }
            state.pits[idx]++;
            path.add(idx);
            stones--;
        }

        int captured = 0;
        if (isOwnPit(actor, idx) && state.pits[idx] == 1) {
            int opposite = 12 - idx;
            if (state.pits[opposite] > 0) {
                captured = state.pits[opposite] + 1;
                state.pits[ownStore] += captured;
                state.pits[idx] = 0;
                state.pits[opposite] = 0;
            }
        }

        state.lastPit = pit;
        state.lastLanded = idx;
        state.capturedCount = captured;
        state.sownPath = List.copyOf(path);

        boolean p1Empty = isSideEmpty(state.pits, PlayerSlot.P1);
        boolean p2Empty = isSideEmpty(state.pits, PlayerSlot.P2);
        if (p1Empty || p2Empty) {
            sweepRemaining(state.pits);
            state.extraTurn = false;
            state.currentTurn = null;
            if (state.pits[P1_STORE] > state.pits[P2_STORE]) {
                return ActionResult.finished(PlayerSlot.P1, GameWinReason.SCORE_HIGHER);
            }
            if (state.pits[P2_STORE] > state.pits[P1_STORE]) {
                return ActionResult.finished(PlayerSlot.P2, GameWinReason.SCORE_HIGHER);
            }
            return ActionResult.finished(null, GameWinReason.DRAW);
        }

        if (idx == ownStore) {
            state.extraTurn = true;
            state.currentTurn = actor;
        } else {
            state.extraTurn = false;
            state.currentTurn = actor.opposite();
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        MancalaState state = (MancalaState) rawState;
        if (state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot winner = state.currentTurn.opposite();
        state.currentTurn = null;
        return ActionResult.finished(winner, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        MancalaState state = (MancalaState) rawState;
        List<Integer> pitsList = new ArrayList<>(TOTAL_PITS);
        for (int count : state.pits) {
            pitsList.add(count);
        }
        Map<String, Object> view = new HashMap<>();
        view.put("pits", pitsList);
        view.put("lastPit", state.lastPit);
        view.put("lastLanded", state.lastLanded);
        view.put("extraTurn", state.extraTurn);
        view.put("capturedCount", state.capturedCount);
        view.put("sownPath", state.sownPath);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((MancalaState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        MancalaState state = (MancalaState) rawState;
        return new int[]{state.pits[P1_STORE], state.pits[P2_STORE]};
    }

    private static boolean isOwnPit(PlayerSlot slot, int pit) {
        return slot == PlayerSlot.P1
                ? (pit >= 0 && pit < P1_STORE)
                : (pit >= 7 && pit < P2_STORE);
    }

    private static boolean isSideEmpty(int[] pits, PlayerSlot slot) {
        int start = slot == PlayerSlot.P1 ? 0 : 7;
        for (int i = start; i < start + PITS_PER_SIDE; i++) {
            if (pits[i] > 0) return false;
        }
        return true;
    }

    private static void sweepRemaining(int[] pits) {
        for (int i = 0; i < P1_STORE; i++) {
            pits[P1_STORE] += pits[i];
            pits[i] = 0;
        }
        for (int i = 7; i < P2_STORE; i++) {
            pits[P2_STORE] += pits[i];
            pits[i] = 0;
        }
    }
}
