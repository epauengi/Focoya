package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;

class LudoGameEngineTest {
    private static final Instant NOW = Instant.parse("2026-12-21T08:00:00Z");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void rollingSixAllowsExitingYardAndGrantsBonusTurn() {
        Random fixedSix = new Random(0L) {
            @Override
            public int nextInt(int origin, int bound) {
                return 6;
            }
        };
        LudoGameEngine engine = new LudoGameEngine(fixedSix);
        var state = engine.createInitialState(Map.of("maxPlayers", 4), List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4), PlayerSlot.P1, NOW);

        ActionResult roll = engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        assertThat(roll.accepted()).isTrue();
        Map<String, Object> viewAfterRoll = engine.toPublicView(state, PlayerSlot.P1);
        assertThat(viewAfterRoll.get("phase")).isEqualTo("MOVE");
        assertThat(viewAfterRoll.get("currentDie")).isEqualTo(6);
        assertThat((List<?>) viewAfterRoll.get("movablePawns")).hasSize(4);

        ObjectNode move = MAPPER.createObjectNode().put("pawnIndex", 0);
        ActionResult moved = engine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", move, NOW);
        assertThat(moved.accepted()).isTrue();
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P1); // bonus turn
        assertThat(engine.toPublicView(state, PlayerSlot.P1).get("phase")).isEqualTo("ROLL");
    }

    @Test
    void threeConsecutiveSixesForfeitTurn() {
        Random alwaysSix = new Random(0L) {
            @Override
            public int nextInt(int origin, int bound) {
                return 6;
            }
        };
        LudoGameEngine engine = new LudoGameEngine(alwaysSix);
        var state = engine.createInitialState(Map.of("maxPlayers", 2), List.of(PlayerSlot.P1, PlayerSlot.P2), PlayerSlot.P1, NOW);
        ObjectNode p0 = MAPPER.createObjectNode().put("pawnIndex", 0);

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        engine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", p0, NOW);
        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        engine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", p0, NOW);
        ActionResult thirdSix = engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);

        assertThat(thirdSix.accepted()).isTrue();
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P2);
    }

    @Test
    void captureSendsOpponentBackToYardAndSafeCellsProtect() {
        int[] rolls = {6, 1, 6, 1, 1};
        Random scripted = new Random(0L) {
            int i = 0;
            @Override
            public int nextInt(int origin, int bound) {
                return rolls[Math.min(i++, rolls.length - 1)];
            }
        };
        LudoGameEngine engine = new LudoGameEngine(scripted);
        LudoGameEngine.LudoState state = (LudoGameEngine.LudoState) engine.createInitialState(
                Map.of("maxPlayers", 2), List.of(PlayerSlot.P1, PlayerSlot.P2), PlayerSlot.P1, NOW);

        // Place P2 pawn directly at global cell 1 (P1 progress = 1, unsafe)
        state.pawns.get(PlayerSlot.P1)[0] = 0;
        state.pawns.get(PlayerSlot.P2)[0] = 40; // (13 + 40) % 52 = 1

        // Scripted roll[1] = 1 -> let's force a roll of 1 by calling direct state setup with fixed RNG=1
        Random alwaysOne = new Random(0L) {
            @Override
            public int nextInt(int origin, int bound) {
                return 1;
            }
        };
        LudoGameEngine oneEngine = new LudoGameEngine(alwaysOne);
        oneEngine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        ActionResult capture = oneEngine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", MAPPER.createObjectNode().put("pawnIndex", 0), NOW);
        assertThat(capture.accepted()).isTrue();
        assertThat(state.pawns.get(PlayerSlot.P2)[0]).isEqualTo(LudoGameEngine.YARD_PROGRESS);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1); // bonus roll on capture!

        // Now verify safe cell 8 protects P2
        state.pawns.get(PlayerSlot.P1)[0] = 7;
        state.pawns.get(PlayerSlot.P2)[0] = 47; // (13 + 47) % 52 = 8 (safe cell)
        oneEngine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        oneEngine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", MAPPER.createObjectNode().put("pawnIndex", 0), NOW);
        assertThat(state.pawns.get(PlayerSlot.P2)[0]).isEqualTo(47);
    }

    @Test
    void reachingExactFinishWinsWhenPawnsToWinMet() {
        Random alwaysOne = new Random(0L) {
            @Override
            public int nextInt(int origin, int bound) {
                return 1;
            }
        };
        LudoGameEngine engine = new LudoGameEngine(alwaysOne);
        LudoGameEngine.LudoState state = (LudoGameEngine.LudoState) engine.createInitialState(
                Map.of("maxPlayers", 2, "pawnsToWin", 2), List.of(PlayerSlot.P1, PlayerSlot.P2), PlayerSlot.P1, NOW);
        state.pawns.get(PlayerSlot.P1)[0] = LudoGameEngine.FINISH_PROGRESS;
        state.pawns.get(PlayerSlot.P1)[1] = LudoGameEngine.FINISH_PROGRESS - 1;

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        ActionResult res = engine.applyAction(state, PlayerSlot.P1, "MOVE_PAWN", MAPPER.createObjectNode().put("pawnIndex", 1), NOW);
        assertThat(res.matchFinished()).isTrue();
        assertThat(res.winner()).isEqualTo(PlayerSlot.P1);
    }
}
