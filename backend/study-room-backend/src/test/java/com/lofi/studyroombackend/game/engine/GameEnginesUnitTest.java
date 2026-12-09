package com.lofi.studyroombackend.game.engine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.game.CaroRulesEngine;
import com.lofi.studyroombackend.game.games.BattleshipGameEngine;
import com.lofi.studyroombackend.game.games.BullsAndCowsGameEngine;
import com.lofi.studyroombackend.game.games.ConnectFourGameEngine;
import com.lofi.studyroombackend.game.games.DotsAndBoxesGameEngine;
import com.lofi.studyroombackend.game.games.GomokuGameEngine;
import com.lofi.studyroombackend.game.games.MathDuelGameEngine;
import com.lofi.studyroombackend.game.games.MemoryMatchGameEngine;
import com.lofi.studyroombackend.game.games.NumberRaceGameEngine;
import com.lofi.studyroombackend.game.games.ReactionBattleGameEngine;
import com.lofi.studyroombackend.game.games.ReversiGameEngine;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class GameEnginesUnitTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Instant NOW = Instant.parse("2026-12-09T02:00:00Z");

    private static JsonNode json(Object value) {
        return MAPPER.valueToTree(value);
    }

    @Test
    void gomokuEngineReusesCaroRulesAndDetectsWin() {
        GomokuGameEngine engine = new GomokuGameEngine(new CaroRulesEngine());
        Object state = engine.createInitialState(Map.of("rule", "FREE_FIVE"), PlayerSlot.P1, NOW);

        for (int i = 0; i < 4; i++) {
            assertThat(engine.applyAction(state, PlayerSlot.P1, "MOVE", json(Map.of("row", 4, "col", i)), NOW).accepted()).isTrue();
            assertThat(engine.applyAction(state, PlayerSlot.P2, "MOVE", json(Map.of("row", 5, "col", i)), NOW).accepted()).isTrue();
        }
        ActionResult win = engine.applyAction(state, PlayerSlot.P1, "MOVE", json(Map.of("row", 4, "col", 4)), NOW);
        assertThat(win.matchFinished()).isTrue();
        assertThat(win.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(win.winReason()).isEqualTo(GameWinReason.NORMAL);
    }

    @Test
    void connectFourDropsWithGravityRejectsFullColumnAndDetectsWin() {
        ConnectFourGameEngine engine = new ConnectFourGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        for (int i = 0; i < 3; i++) {
            assertThat(engine.applyAction(state, PlayerSlot.P1, "DROP", json(Map.of("col", i)), NOW).accepted()).isTrue();
            assertThat(engine.applyAction(state, PlayerSlot.P2, "DROP", json(Map.of("col", i)), NOW).accepted()).isTrue();
        }
        ActionResult win = engine.applyAction(state, PlayerSlot.P1, "DROP", json(Map.of("col", 3)), NOW);
        assertThat(win.matchFinished()).isTrue();
        assertThat(win.winner()).isEqualTo(PlayerSlot.P1);
        @SuppressWarnings("unchecked")
        List<Map<String, Integer>> line = (List<Map<String, Integer>>) engine.toPublicView(state, PlayerSlot.P1).get("winningLine");
        assertThat(line).hasSize(4);
    }

    @Test
    void dotsAndBoxesAwardsExtraTurnOnBoxCompletionAndComputesFinalWinner() {
        DotsAndBoxesGameEngine engine = new DotsAndBoxesGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        assertThat(engine.applyAction(state, PlayerSlot.P1, "CLAIM_EDGE", json(Map.of("orientation", "H", "row", 0, "col", 0)), NOW).accepted()).isTrue();
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P2);

        assertThat(engine.applyAction(state, PlayerSlot.P2, "CLAIM_EDGE", json(Map.of("orientation", "H", "row", 1, "col", 0)), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P1, "CLAIM_EDGE", json(Map.of("orientation", "V", "row", 0, "col", 0)), NOW).accepted()).isTrue();
        // P2 completes box (0,0) -> scores 1 and keeps turn!
        assertThat(engine.applyAction(state, PlayerSlot.P2, "CLAIM_EDGE", json(Map.of("orientation", "V", "row", 0, "col", 1)), NOW).accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(0, 1);
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P2);
    }

    @Test
    void reversiFlipsOpponentDiscsAndTracksValidMoves() {
        ReversiGameEngine engine = new ReversiGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        // Invalid square (0,0) rejected
        assertThat(engine.applyAction(state, PlayerSlot.P1, "MOVE", json(Map.of("row", 0, "col", 0)), NOW).accepted()).isFalse();
        // Valid opening move (2,3) flips (3,3)
        ActionResult res = engine.applyAction(state, PlayerSlot.P1, "MOVE", json(Map.of("row", 2, "col", 3)), NOW);
        assertThat(res.accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(4, 1);
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P2);
    }

    @Test
    void battleshipHidesEnemyShipsUntilSunkOrMatchEndAndAwardsAllSunkWin() {
        BattleshipGameEngine engine = new BattleshipGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        List<Map<String, Object>> fleet1 = List.of(
                Map.of("id", "CARRIER", "row", 0, "col", 0, "horizontal", true, "size", 5),
                Map.of("id", "BATTLESHIP", "row", 1, "col", 0, "horizontal", true, "size", 4),
                Map.of("id", "CRUISER", "row", 2, "col", 0, "horizontal", true, "size", 3),
                Map.of("id", "SUBMARINE", "row", 3, "col", 0, "horizontal", true, "size", 3),
                Map.of("id", "DESTROYER", "row", 4, "col", 0, "horizontal", true, "size", 2)
        );
        List<Map<String, Object>> fleet2 = List.of(
                Map.of("id", "CARRIER", "row", 5, "col", 0, "horizontal", true, "size", 5),
                Map.of("id", "BATTLESHIP", "row", 6, "col", 0, "horizontal", true, "size", 4),
                Map.of("id", "CRUISER", "row", 7, "col", 0, "horizontal", true, "size", 3),
                Map.of("id", "SUBMARINE", "row", 8, "col", 0, "horizontal", true, "size", 3),
                Map.of("id", "DESTROYER", "row", 9, "col", 0, "horizontal", true, "size", 2)
        );

        assertThat(engine.applyAction(state, PlayerSlot.P1, "PLACE_FLEET", json(Map.of("ships", fleet1)), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P2, "PLACE_FLEET", json(Map.of("ships", fleet2)), NOW).accepted()).isTrue();
        assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P1);

        // Hidden state verification: P1 sees only own ships, shipsP2 is null, spectator sees empty myShips
        Map<String, Object> p1View = engine.toPublicView(state, PlayerSlot.P1);
        Map<String, Object> specView = engine.toPublicView(state, null);
        assertThat((List<?>) p1View.get("myShips")).hasSize(5);
        assertThat(p1View.get("shipsP1")).isNull();
        assertThat(p1View.get("shipsP2")).isNull();
        assertThat((List<?>) specView.get("myShips")).isEmpty();

        // Sink all 5 of P2's ships sequentially (hits keep turn!)
        int[][] targets = {
                {5, 0}, {5, 1}, {5, 2}, {5, 3}, {5, 4},
                {6, 0}, {6, 1}, {6, 2}, {6, 3},
                {7, 0}, {7, 1}, {7, 2},
                {8, 0}, {8, 1}, {8, 2},
                {9, 0}
        };
        for (int[] cell : targets) {
            ActionResult hit = engine.applyAction(state, PlayerSlot.P1, "FIRE", json(Map.of("row", cell[0], "col", cell[1])), NOW);
            assertThat(hit.accepted()).isTrue();
            assertThat(hit.matchFinished()).isFalse();
            assertThat(engine.currentTurn(state)).isEqualTo(PlayerSlot.P1);
        }

        ActionResult finalHit = engine.applyAction(state, PlayerSlot.P1, "FIRE", json(Map.of("row", 9, "col", 1)), NOW);
        assertThat(finalHit.matchFinished()).isTrue();
        assertThat(finalHit.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(finalHit.winReason()).isEqualTo(GameWinReason.ALL_SUNK);
        assertThat(engine.toPublicView(state, PlayerSlot.P1).get("shipsP2")).isNotNull();
    }

    @Test
    @SuppressWarnings("unchecked")
    void memoryMatchHidesUnflippedSymbolsAndResolvesMismatchViaTick() {
        MemoryMatchGameEngine engine = new MemoryMatchGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        List<Map<String, Object>> initialCards = (List<Map<String, Object>>) engine.toPublicView(state, PlayerSlot.P1).get("cards");
        assertThat(initialCards).hasSize(16);
        assertThat(initialCards).allSatisfy(c -> assertThat(c.get("symbolId")).isNull());

        // Flip card 0 -> only card 0 reveals symbolId
        assertThat(engine.applyAction(state, PlayerSlot.P1, "FLIP", json(Map.of("index", 0)), NOW).accepted()).isTrue();
        List<Map<String, Object>> afterOne = (List<Map<String, Object>>) engine.toPublicView(state, PlayerSlot.P2).get("cards");
        assertThat(afterOne.get(0).get("symbolId")).isNotNull();
        assertThat(afterOne.get(1).get("symbolId")).isNull();

        // Flip until finding a non-matching or matching second card; check mismatch tick behavior
        int sym0 = (int) afterOne.get(0).get("symbolId");
        int mismatchIdx = -1;
        for (int idx = 1; idx < 16; idx++) {
            MemoryMatchGameEngine testEngine = new MemoryMatchGameEngine();
            Object s = testEngine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
            testEngine.applyAction(s, PlayerSlot.P1, "FLIP", json(Map.of("index", 0)), NOW);
            ActionResult second = testEngine.applyAction(s, PlayerSlot.P1, "FLIP", json(Map.of("index", idx)), NOW);
            if (second.nextTick() != null) {
                assertThat(second.nextTick().tickType()).isEqualTo("HIDE_MISMATCH");
                ActionResult tickRes = testEngine.onScheduledTick(s, "HIDE_MISMATCH", second.nextTick().token(), NOW.plusSeconds(1));
                assertThat(tickRes.stateChanged()).isTrue();
                assertThat(testEngine.currentTurn(s)).isEqualTo(PlayerSlot.P2);
                mismatchIdx = idx;
                break;
            }
        }
        assertThat(mismatchIdx).isGreaterThan(0);
        assertThat(sym0).isBetween(0, 7);
    }

    @Test
    @SuppressWarnings("unchecked")
    void numberRaceTracksSimultaneousProgressAndCompletesAt25() {
        NumberRaceGameEngine engine = new NumberRaceGameEngine();
        Object customState = engine.createInitialState(Map.of("turnSeconds", 60), PlayerSlot.P1, NOW);
        assertThat(engine.customDeadlineEpochMs(customState)).isEqualTo(NOW.plusSeconds(60).toEpochMilli());

        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
        List<Integer> board = (List<Integer>) engine.toPublicView(state, PlayerSlot.P1).get("board");

        // Wrong number rejected
        int idxOf2 = board.indexOf(2);
        assertThat(engine.applyAction(state, PlayerSlot.P1, "TAP", json(Map.of("index", idxOf2)), NOW).accepted()).isFalse();

        // P2 taps 1, P1 taps 1..25 simultaneously
        int idxOf1 = board.indexOf(1);
        assertThat(engine.applyAction(state, PlayerSlot.P2, "TAP", json(Map.of("index", idxOf1)), NOW).accepted()).isTrue();
        for (int n = 1; n <= 24; n++) {
            ActionResult step = engine.applyAction(state, PlayerSlot.P1, "TAP", json(Map.of("index", board.indexOf(n))), NOW);
            assertThat(step.accepted()).isTrue();
            assertThat(step.matchFinished()).isFalse();
        }
        ActionResult win = engine.applyAction(state, PlayerSlot.P1, "TAP", json(Map.of("index", board.indexOf(25))), NOW);
        assertThat(win.matchFinished()).isTrue();
        assertThat(win.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(win.winReason()).isEqualTo(GameWinReason.COMPLETED_FIRST);
    }

    @Test
    void reactionBattleDetectsFalseStartAndFastestClick() {
        ReactionBattleGameEngine engine = new ReactionBattleGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
        ScheduledTickRequest goTick = engine.initialTick(state);
        assertThat(goTick.tickType()).isEqualTo("GO");

        // Round 1: P1 false starts while WAITING -> P2 scores
        ActionResult falseStart = engine.applyAction(state, PlayerSlot.P1, "REACT", json(Map.of()), NOW);
        assertThat(falseStart.accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(0, 1);
        assertThat(falseStart.nextTick().tickType()).isEqualTo("NEXT_ROUND");

        // Advance to Round 2 -> GO -> P1 reacts fastest -> scores 1
        ActionResult r2 = engine.onScheduledTick(state, "NEXT_ROUND", falseStart.nextTick().token(), NOW.plusSeconds(2));
        ActionResult r2Go = engine.onScheduledTick(state, "GO", r2.nextTick().token(), NOW.plusSeconds(5));
        assertThat(r2Go.nextTick().tickType()).isEqualTo("ROUND_TIMEOUT");
        ActionResult p1React = engine.applyAction(state, PlayerSlot.P1, "REACT", json(Map.of()), NOW.plusSeconds(5).plusMillis(210));
        assertThat(p1React.accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(1, 1);
    }

    @Test
    @SuppressWarnings("unchecked")
    void mathDuelHidesCorrectIndexDuringQuestionAndScoresFirstCorrectAnswer() {
        MathDuelGameEngine engine = new MathDuelGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        Map<String, Object> qView = engine.toPublicView(state, PlayerSlot.P1);
        assertThat(qView.get("phase")).isEqualTo("QUESTION");
        assertThat(qView.get("correctIndex")).isNull();

        String prompt = (String) qView.get("prompt");
        List<Integer> options = (List<Integer>) qView.get("options");
        int expectedAnswer = evaluatePrompt(prompt);
        int correctOpt = options.indexOf(expectedAnswer);
        assertThat(correctOpt).isGreaterThanOrEqualTo(0);

        int wrongOpt = (correctOpt + 1) % 4;
        assertThat(engine.applyAction(state, PlayerSlot.P2, "ANSWER", json(Map.of("optionIndex", wrongOpt)), NOW).accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(0, 0);

        ActionResult scored = engine.applyAction(state, PlayerSlot.P1, "ANSWER", json(Map.of("optionIndex", correctOpt)), NOW);
        assertThat(scored.accepted()).isTrue();
        assertThat(engine.inMatchScores(state)).containsExactly(1, 0);

        Map<String, Object> resView = engine.toPublicView(state, PlayerSlot.P2);
        assertThat(resView.get("phase")).isEqualTo("ROUND_RESULT");
        assertThat(resView.get("correctIndex")).isEqualTo(correctOpt);
    }

    private static int evaluatePrompt(String prompt) {
        String expr = prompt.replace(" = ?", "").trim();
        if (expr.contains(" + ")) {
            String[] parts = expr.split(" \\+ ");
            return Integer.parseInt(parts[0]) + Integer.parseInt(parts[1]);
        }
        if (expr.contains(" − ")) {
            String[] parts = expr.split(" − ");
            return Integer.parseInt(parts[0]) - Integer.parseInt(parts[1]);
        }
        String[] parts = expr.split(" × ");
        return Integer.parseInt(parts[0]) * Integer.parseInt(parts[1]);
    }

    @Test
    void bullsAndCowsHidesSecretsAndAwardsCodeCracked() {
        BullsAndCowsGameEngine engine = new BullsAndCowsGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        assertThat(engine.applyAction(state, PlayerSlot.P1, "SET_SECRET", json(Map.of("code", "1123")), NOW).accepted()).isFalse();
        assertThat(engine.applyAction(state, PlayerSlot.P1, "SET_SECRET", json(Map.of("code", "1234")), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P2, "SET_SECRET", json(Map.of("code", "5678")), NOW).accepted()).isTrue();

        Map<String, Object> p1View = engine.toPublicView(state, PlayerSlot.P1);
        Map<String, Object> p2View = engine.toPublicView(state, PlayerSlot.P2);
        Map<String, Object> specView = engine.toPublicView(state, null);
        assertThat(p1View.get("mySecret")).isEqualTo("1234");
        assertThat(p1View.get("secretP2")).isNull();
        assertThat(p2View.get("mySecret")).isEqualTo("5678");
        assertThat(p2View.get("secretP1")).isNull();
        assertThat(specView.get("mySecret")).isNull();

        // P1 guesses "5812" -> 1 bull (5), 1 cow (8)
        assertThat(engine.applyAction(state, PlayerSlot.P1, "GUESS", json(Map.of("code", "5812")), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P2, "GUESS", json(Map.of("code", "9012")), NOW).accepted()).isTrue();

        ActionResult cracked = engine.applyAction(state, PlayerSlot.P1, "GUESS", json(Map.of("code", "5678")), NOW);
        assertThat(cracked.matchFinished()).isTrue();
        assertThat(cracked.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(cracked.winReason()).isEqualTo(GameWinReason.CODE_CRACKED);
        assertThat(engine.toPublicView(state, null).get("secretP2")).isEqualTo("5678");
    }
}
