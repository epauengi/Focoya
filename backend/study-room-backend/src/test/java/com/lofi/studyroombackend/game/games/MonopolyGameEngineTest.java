package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.MonopolyGameEngine.MonopolyState;
import com.lofi.studyroombackend.game.games.MonopolyGameEngine.Phase;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.random.RandomGenerator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MonopolyGameEngineTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Instant NOW = Instant.parse("2026-12-21T06:00:00Z");

    private static JsonNode json(Object value) {
        return MAPPER.valueToTree(value);
    }

    private static class SequenceRng implements RandomGenerator {
        private final Deque<Integer> rolls = new ArrayDeque<>();

        SequenceRng(int... diceValues) {
            for (int v : diceValues) {
                rolls.addLast(v);
            }
        }

        @Override
        public long nextLong() {
            return 42L;
        }

        @Override
        public int nextInt(int origin, int bound) {
            if (!rolls.isEmpty() && origin == 1 && bound == 7) {
                return rolls.removeFirst();
            }
            return origin;
        }
    }

    @Test
    void validatesConfigAndRejectsInvalidMaxRounds() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        assertThat(engine.validateAndNormalizeConfig(null))
                .containsEntry("maxRounds", 40)
                .containsEntry("maxPlayers", 4)
                .containsEntry("botSpeed", "NORMAL");
        assertThat(engine.validateAndNormalizeConfig(Map.of("maxRounds", 0, "maxPlayers", 3, "botSpeed", "relaxed")))
                .containsEntry("maxRounds", 0)
                .containsEntry("maxPlayers", 3)
                .containsEntry("botSpeed", "RELAXED");
        assertThat(engine.validateAndNormalizeConfig(Map.of("maxRounds", 30, "botSpeed", "FAST")))
                .containsEntry("maxRounds", 30)
                .containsEntry("maxPlayers", 4)
                .containsEntry("botSpeed", "FAST");
        assertThatThrownBy(() -> engine.validateAndNormalizeConfig(Map.of("maxRounds", 25)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> engine.validateAndNormalizeConfig(Map.of("maxPlayers", 5)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> engine.validateAndNormalizeConfig(Map.of("botSpeed", "TURBO")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rollsDiceMovesPassesGoAndAllowsBuyOrSkip() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2)); // sum = 3 -> Cà Mau (60 Tr)
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of("maxRounds", 40), PlayerSlot.P1, NOW);

        // Wrong turn rejected
        assertThat(engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW).accepted()).isFalse();

        // Roll -> lands on Cà Mau (index 3)
        ActionResult roll = engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        assertThat(roll.accepted()).isTrue();
        assertThat(state.players.get(PlayerSlot.P1).position).isEqualTo(3);
        assertThat(state.phase).isEqualTo(Phase.BUY_DECISION);
        assertThat(state.pendingTile).isEqualTo(3);

        // Buy Cà Mau
        ActionResult buy = engine.applyAction(state, PlayerSlot.P1, "BUY_PROPERTY", null, NOW);
        assertThat(buy.accepted()).isTrue();
        assertThat(state.owners[3]).isEqualTo(PlayerSlot.P1);
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(1440);
        assertThat(state.phase).isEqualTo(Phase.MANAGE);

        // Pass GO bonus check
        state.players.get(PlayerSlot.P1).position = 38;
        state.phase = Phase.ROLL;
        engine = new MonopolyGameEngine(new SequenceRng(1, 2)); // 38 + 3 = 41 -> tile 1 (Cần Thơ) +200
        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P1).position).isEqualTo(1);
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(1640);
        assertThat(state.lastMove).containsEntry("passedGo", true);

        // Skip property
        ActionResult skip = engine.applyAction(state, PlayerSlot.P1, "SKIP_PROPERTY", null, NOW);
        assertThat(skip.accepted()).isTrue();
        assertThat(state.owners[1]).isNull();
        assertThat(state.phase).isEqualTo(Phase.MANAGE);
    }

    @Test
    void enforcesMonopolyDoubledRentHousesRailroadsUtilitiesAndMortgages() {
        // P2 rolls 1+2=3 onto Cà Mau owned by P1 (monopoly brown: 1 and 3)
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2, 1, 1, 3, 4));
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P2, NOW);

        state.owners[1] = PlayerSlot.P1;
        state.owners[3] = PlayerSlot.P1;

        // P2 pays 2 * base rent (2 * 4 = 8 Tr)
        engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P2).cash).isEqualTo(1492);
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(1508);
        engine.applyAction(state, PlayerSlot.P2, "END_TURN", null, NOW);

        // P1 builds evenly on brown (1 and 3)
        assertThat(engine.applyAction(state, PlayerSlot.P1, "BUILD_HOUSE", json(Map.of("tileIndex", 1)), NOW).accepted()).isTrue();
        // Uneven build rejected on tile 1 before tile 3 has 1 house
        assertThat(engine.applyAction(state, PlayerSlot.P1, "BUILD_HOUSE", json(Map.of("tileIndex", 1)), NOW).errorCode())
                .isEqualTo("UNEVEN_BUILD");
        assertThat(engine.applyAction(state, PlayerSlot.P1, "BUILD_HOUSE", json(Map.of("tileIndex", 3)), NOW).accepted()).isTrue();
        assertThat(state.houses[1]).isEqualTo(1);
        assertThat(state.houses[3]).isEqualTo(1);

        // Cannot mortgage while group has houses
        assertThat(engine.applyAction(state, PlayerSlot.P1, "MORTGAGE", json(Map.of("tileIndex", 1)), NOW).errorCode())
                .isEqualTo("HAS_HOUSES");

        // Sell both houses and mortgage tile 1
        assertThat(engine.applyAction(state, PlayerSlot.P1, "SELL_HOUSE", json(Map.of("tileIndex", 1)), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P1, "SELL_HOUSE", json(Map.of("tileIndex", 3)), NOW).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P1, "MORTGAGE", json(Map.of("tileIndex", 1)), NOW).accepted()).isTrue();
        assertThat(state.mortgaged[1]).isTrue();

        // Unmortgage costs ceil(60 * 0.55) = 33 Tr
        int cashBefore = state.players.get(PlayerSlot.P1).cash;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "UNMORTGAGE", json(Map.of("tileIndex", 1)), NOW).accepted()).isTrue();
        assertThat(state.mortgaged[1]).isFalse();
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(cashBefore - 33);
    }

    @Test
    void chargesScaledRailroadAndUtilityRentAndZeroOnMortgaged() {
        // Test railroad (P1 owns 3 stations: 5, 15, 25 -> rent 100 Tr)
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(2, 3)); // lands on Ga Hà Nội (5)
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P2, NOW);
        state.owners[5] = PlayerSlot.P1;
        state.owners[15] = PlayerSlot.P1;
        state.owners[25] = PlayerSlot.P1;

        engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P2).cash).isEqualTo(1400);
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(1600);

        // Mortgaged utility charges 0
        state.players.get(PlayerSlot.P2).position = 9;
        state.phase = Phase.ROLL;
        state.owners[12] = PlayerSlot.P1;
        state.mortgaged[12] = true;
        engine = new MonopolyGameEngine(new SequenceRng(1, 2)); // 9 + 3 = 12 (EVN)
        engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P2).cash).isEqualTo(1400);
    }

    @Test
    void sendsToJailOnThreeConsecutiveDoublesAndSupportsFineCardAndEscape() {
        // 3 consecutive doubles for P1: (1,1), (2,2), (3,3), then non-double (1,2) for P2
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 1, 2, 2, 3, 3, 1, 2));
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW); // tile 2 (Community Chest - ignore if cash)
        state.phase = Phase.MANAGE; // simplify progression past random card
        engine.applyAction(state, PlayerSlot.P1, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P1, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P1).inJail).isTrue();
        assertThat(state.players.get(PlayerSlot.P1).position).isEqualTo(VietnamMonopolyBoard.JAIL_TILE);

        // Next turn P1 pays jail fine to exit
        engine.applyAction(state, PlayerSlot.P1, "END_TURN", null, NOW);
        engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P2, "END_TURN", null, NOW);

        int cashBefore = state.players.get(PlayerSlot.P1).cash;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "PAY_JAIL_FINE", null, NOW).accepted()).isTrue();
        assertThat(state.players.get(PlayerSlot.P1).inJail).isFalse();
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(cashBefore - 50);

        // Test USE_JAIL_CARD
        state.players.get(PlayerSlot.P1).inJail = true;
        state.players.get(PlayerSlot.P1).jailCards = 1;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "USE_JAIL_CARD", null, NOW).accepted()).isTrue();
        assertThat(state.players.get(PlayerSlot.P1).inJail).isFalse();
        assertThat(state.players.get(PlayerSlot.P1).jailCards).isZero();
    }

    @Test
    void supportsDebtRecoveryAndImmediateBankruptcy() {
        // Landmark 81 (39) with Hotel = 2000 Tr rent
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2));
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P2, NOW);

        // Case 1: Immediate bankruptcy (P2 has 100 cash, no properties, owes 2000)
        state.owners[39] = PlayerSlot.P1;
        state.houses[39] = VietnamMonopolyBoard.HOTEL_LEVEL;
        state.players.get(PlayerSlot.P2).position = 36;
        state.players.get(PlayerSlot.P2).cash = 100;

        ActionResult bankrupt = engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(bankrupt.matchFinished()).isTrue();
        assertThat(bankrupt.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(bankrupt.winReason()).isEqualTo(GameWinReason.BANKRUPTCY);

        // Case 2: Debt recovery via mortgage (P2 has 50 cash, owns tile 34 worth 160 mortgage, owes 200 tax)
        MonopolyGameEngine engine2 = new MonopolyGameEngine(new SequenceRng(1, 3)); // 0 -> 4 (Tax 200)
        MonopolyState state2 = (MonopolyState) engine2.createInitialState(Map.of(), PlayerSlot.P2, NOW);
        state2.players.get(PlayerSlot.P2).cash = 50;
        state2.owners[34] = PlayerSlot.P2;

        ActionResult debt = engine2.applyAction(state2, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(debt.matchFinished()).isFalse();
        assertThat(state2.phase).isEqualTo(Phase.DEBT);

        ActionResult recover = engine2.applyAction(state2, PlayerSlot.P2, "MORTGAGE", json(Map.of("tileIndex", 34)), NOW);
        assertThat(recover.accepted()).isTrue();
        assertThat(state2.phase).isEqualTo(Phase.MANAGE);
        assertThat(state2.players.get(PlayerSlot.P2).cash).isEqualTo(10); // -150 + 160
    }

    @Test
    void finishesByNetWorthAtMaxRoundsAndHandlesTimeoutGracefully() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2));
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of("maxRounds", 30), PlayerSlot.P1, NOW);
        state.round = 30;
        state.currentTurnOrderIndex = 1;
        state.currentTurn = PlayerSlot.P2;
        state.phase = Phase.MANAGE;
        state.players.get(PlayerSlot.P1).cash = 2200;
        state.players.get(PlayerSlot.P2).cash = 1400;

        ActionResult end = engine.applyAction(state, PlayerSlot.P2, "END_TURN", null, NOW);
        assertThat(end.matchFinished()).isTrue();
        assertThat(end.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(end.winReason()).isEqualTo(GameWinReason.SCORE_HIGHER);

        // Timeout in MANAGE auto-ends turn once, timeout in ROLL forfeits
        MonopolyState state2 = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
        state2.phase = Phase.MANAGE;
        ActionResult firstTimeout = engine.onTimeout(state2, NOW);
        assertThat(firstTimeout.matchFinished()).isFalse();
        assertThat(state2.currentTurn).isEqualTo(PlayerSlot.P2);

        ActionResult rollTimeout = engine.onTimeout(state2, NOW);
        assertThat(rollTimeout.matchFinished()).isTrue();
        assertThat(rollTimeout.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(rollTimeout.winReason()).isEqualTo(GameWinReason.TIMEOUT);
    }

    @Test
    void publicViewContainsCompactArraysAndScoresMatchNetWorth() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
        state.owners[39] = PlayerSlot.P1;
        state.houses[39] = 2;

        Map<String, Object> view = engine.toPublicView(state, PlayerSlot.P1);
        assertThat((List<?>) view.get("owners")).hasSize(40);
        assertThat((List<?>) view.get("houses")).hasSize(40);
        assertThat((List<?>) view.get("mortgaged")).hasSize(40);
        // 1500 cash + 400 price + 2 * (200/2) = 2100
        assertThat(engine.inMatchScores(state)).containsExactly(2100, 1500);
    }

    @Test
    void rotatesTurnsAcrossFourPlayersAndIncrementsRoundOnWrap() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of("maxRounds", 40), four, PlayerSlot.P1, NOW);

        assertThat(state.turnOrder).containsExactlyElementsOf(four);
        assertThat(state.round).isEqualTo(1);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);

        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P1, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P2);
        assertThat(state.round).isEqualTo(1);

        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P2, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P3);

        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P3, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P4);
        assertThat(state.round).isEqualTo(1);

        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P4, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);
        assertThat(state.round).isEqualTo(2);
    }

    @Test
    void midGameBankruptcyTransfersAssetsToCreditorAndContinuesForSurvivors() {
        // P2 owes 2000 Tr rent on Landmark 81 hotel owned by P1 -> bankrupt immediately, match continues for P1, P3, P4
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2)); // 36 + 3 = 39
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of("maxRounds", 40), four, PlayerSlot.P2, NOW);

        state.owners[39] = PlayerSlot.P1;
        state.houses[39] = VietnamMonopolyBoard.HOTEL_LEVEL;
        state.owners[11] = PlayerSlot.P2;
        state.houses[11] = 2;
        state.players.get(PlayerSlot.P2).position = 36;
        state.players.get(PlayerSlot.P2).cash = 100;

        ActionResult res = engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat(res.accepted()).isTrue();
        assertThat(res.matchFinished()).isFalse();
        assertThat(state.players.get(PlayerSlot.P2).eliminated).isTrue();
        assertThat(state.owners[11]).isEqualTo(PlayerSlot.P1);
        assertThat(state.houses[11]).isZero();
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P3);
        assertThat(engine.inMatchScoresBySlot(state).get(PlayerSlot.P2)).isZero();

        // Next wrap skips eliminated P2
        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P3, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P4);
        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P4, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);
        state.phase = Phase.MANAGE;
        engine.applyAction(state, PlayerSlot.P1, "END_TURN", null, NOW);
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P3);
    }

    @Test
    void eliminationReturnsAssetsToBankAndEndsWhenOneSurvivorRemains() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        List<PlayerSlot> three = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3);
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), three, PlayerSlot.P1, NOW);
        state.owners[5] = PlayerSlot.P2;

        // Off-turn resign by P2 keeps P1's turn and frees tile 5
        ActionResult first = engine.onPlayerEliminated(state, PlayerSlot.P2, GameWinReason.RESIGN, NOW);
        assertThat(first.matchFinished()).isFalse();
        assertThat(state.owners[5]).isNull();
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);

        // Second resign by P3 leaves P1 as sole survivor
        ActionResult second = engine.onPlayerEliminated(state, PlayerSlot.P3, GameWinReason.FORFEIT_DISCONNECT, NOW);
        assertThat(second.matchFinished()).isTrue();
        assertThat(second.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(second.winReason()).isEqualTo(GameWinReason.FORFEIT_DISCONNECT);
    }

    @Test
    void collectFromOpponentCardCollectsFromAllOtherActivePlayers() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), four, PlayerSlot.P1, NOW);
        // Place CC_GIFT (COLLECT_FROM_OPPONENT 50) at top of community deck
        VietnamMonopolyBoard.CardDef giftCard = VietnamMonopolyBoard.communityCards().stream()
                .filter(c -> c.effect() == VietnamMonopolyBoard.CardEffect.COLLECT_FROM_OPPONENT)
                .findFirst()
                .orElseThrow();
        state.communityDeck.addFirst(giftCard);
        state.players.get(PlayerSlot.P4).cash = 30; // clamped transfer

        // Move P1 onto tile 2 (COMMUNITY_CHEST) via RNG (1,1)
        engine = new MonopolyGameEngine(new SequenceRng(1, 1));
        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        assertThat(state.players.get(PlayerSlot.P2).cash).isEqualTo(1450);
        assertThat(state.players.get(PlayerSlot.P3).cash).isEqualTo(1450);
        assertThat(state.players.get(PlayerSlot.P4).cash).isZero();
        // 1500 + 50 + 50 + 30 = 1630
        assertThat(state.players.get(PlayerSlot.P1).cash).isEqualTo(1630);
    }

    @Test
    void finishesFourPlayerMatchByHighestNetWorthAtMaxRounds() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of("maxRounds", 30), four, PlayerSlot.P1, NOW);
        state.round = 30;
        state.currentTurnOrderIndex = 3;
        state.currentTurn = PlayerSlot.P4;
        state.phase = Phase.MANAGE;
        state.players.get(PlayerSlot.P3).cash = 3500;

        ActionResult end = engine.applyAction(state, PlayerSlot.P4, "END_TURN", null, NOW);
        assertThat(end.matchFinished()).isTrue();
        assertThat(end.winner()).isEqualTo(PlayerSlot.P3);
        assertThat(end.winReason()).isEqualTo(GameWinReason.SCORE_HIGHER);
    }

    @Test
    void allowsLiveOffTurnSetBotSpeedWithoutResettingTurnTimer() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng());
        List<PlayerSlot> three = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3);
        MonopolyState state = (MonopolyState) engine.createInitialState(
                Map.of("botSpeed", "NORMAL"), three, PlayerSlot.P1, NOW);

        // P2 changes bot speed while it is P1's turn
        ActionResult changed = engine.applyAction(
                state, PlayerSlot.P2, "SET_BOT_SPEED", json(Map.of("speed", "RELAXED")), NOW);
        assertThat(changed.accepted()).isTrue();
        assertThat(changed.resetTurnTimer()).isFalse();
        assertThat(state.currentTurn).isEqualTo(PlayerSlot.P1);
        assertThat(engine.toPublicView(state, PlayerSlot.P1)).containsEntry("botSpeed", "RELAXED");

        // Reject invalid speed
        ActionResult invalid = engine.applyAction(
                state, PlayerSlot.P1, "SET_BOT_SPEED", json(Map.of("speed", "ULTRA")), NOW);
        assertThat(invalid.accepted()).isFalse();
        assertThat(invalid.errorCode()).isEqualTo("INVALID_PAYLOAD");

        // Reject non-participant slot
        ActionResult outsider = engine.applyAction(
                state, PlayerSlot.P4, "SET_BOT_SPEED", json(Map.of("speed", "FAST")), NOW);
        assertThat(outsider.accepted()).isFalse();
    }

    @Test
    @SuppressWarnings("unchecked")
    void emitsStructuredEventsForRollBuyMonopolySetRentAndPassGo() {
        MonopolyGameEngine engine = new MonopolyGameEngine(new SequenceRng(1, 2)); // 0 -> 3 (Cà Mau)
        MonopolyState state = (MonopolyState) engine.createInitialState(Map.of(), PlayerSlot.P1, NOW);
        state.owners[1] = PlayerSlot.P1; // Pre-own Cần Thơ so buying Cà Mau completes brown monopoly

        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        engine.applyAction(state, PlayerSlot.P1, "BUY_PROPERTY", null, NOW);

        Map<String, Object> view1 = engine.toPublicView(state, PlayerSlot.P1);
        List<Map<String, Object>> events1 = (List<Map<String, Object>>) view1.get("events");
        assertThat(events1).extracting(e -> e.get("kind")).contains("ROLL", "BUY", "MONOPOLY_SET");
        assertThat((Map<String, Object>) view1.get("lastEvent")).containsEntry("kind", "MONOPOLY_SET");

        // Move P2 onto Cà Mau owned by P1 -> RENT
        engine = new MonopolyGameEngine(new SequenceRng(1, 2));
        state.currentTurn = PlayerSlot.P2;
        state.currentTurnOrderIndex = 1;
        state.phase = Phase.ROLL;
        engine.applyAction(state, PlayerSlot.P2, "ROLL_DICE", null, NOW);
        assertThat((Map<String, Object>) engine.toPublicView(state, PlayerSlot.P2).get("lastEvent"))
                .containsEntry("kind", "RENT")
                .containsEntry("actor", "P2")
                .containsEntry("target", "P1")
                .containsEntry("amount", 8);

        // Pass GO emits PASS_GO event
        engine = new MonopolyGameEngine(new SequenceRng(1, 2));
        state.players.get(PlayerSlot.P1).position = 38;
        state.currentTurn = PlayerSlot.P1;
        state.currentTurnOrderIndex = 0;
        state.phase = Phase.ROLL;
        engine.applyAction(state, PlayerSlot.P1, "ROLL_DICE", null, NOW);
        List<Map<String, Object>> eventsAfterGo = (List<Map<String, Object>>) engine.toPublicView(state, PlayerSlot.P1).get("events");
        assertThat(eventsAfterGo).extracting(e -> e.get("kind")).contains("PASS_GO");
    }
}
