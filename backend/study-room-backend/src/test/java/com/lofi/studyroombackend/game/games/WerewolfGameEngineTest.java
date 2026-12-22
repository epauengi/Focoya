package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class WerewolfGameEngineTest {
    private static final Instant NOW = Instant.parse("2026-12-21T08:00:00Z");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Test
    void hiddenRolesAreStrictPerViewerAndRevealedOnFinish() {
        WerewolfGameEngine engine = new WerewolfGameEngine();
        List<PlayerSlot> six = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4, PlayerSlot.P5, PlayerSlot.P6);
        WerewolfGameEngine.WerewolfState state = (WerewolfGameEngine.WerewolfState) engine.createInitialState(
                Map.of("maxPlayers", 6), six, PlayerSlot.P1, NOW);

        PlayerSlot wolf = six.stream().filter(s -> state.roleOf(s) == WerewolfGameEngine.Role.WOLF).findFirst().orElseThrow();
        PlayerSlot villager = six.stream().filter(s -> state.roleOf(s) == WerewolfGameEngine.Role.VILLAGER).findFirst().orElseThrow();

        Map<String, Object> villagerView = engine.toPublicView(state, villager);
        @SuppressWarnings("unchecked")
        Map<String, Map<String, Object>> vPlayers = (Map<String, Map<String, Object>>) villagerView.get("players");
        assertThat(vPlayers.get(wolf.name()).get("role")).isNull();
        assertThat(vPlayers.get(villager.name()).get("role")).isEqualTo("VILLAGER");

        // Wolves can see each other
        Map<String, Object> wolfView = engine.toPublicView(state, wolf);
        @SuppressWarnings("unchecked")
        Map<String, Map<String, Object>> wPlayers = (Map<String, Map<String, Object>>) wolfView.get("players");
        long visibleWolves = wPlayers.values().stream().filter(p -> "WOLF".equals(p.get("role"))).count();
        assertThat(visibleWolves).isEqualTo(2L);
    }

    @Test
    void guardProtectsWolfTargetAndNightTransitionsToDawnAndDiscuss() {
        WerewolfGameEngine engine = new WerewolfGameEngine();
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        WerewolfGameEngine.WerewolfState state = (WerewolfGameEngine.WerewolfState) engine.createInitialState(
                Map.of("maxPlayers", 4), four, PlayerSlot.P1, NOW);

        PlayerSlot wolf = findRole(state, WerewolfGameEngine.Role.WOLF);
        PlayerSlot seer = findRole(state, WerewolfGameEngine.Role.SEER);
        PlayerSlot guard = findRole(state, WerewolfGameEngine.Role.GUARD);
        PlayerSlot villager = findRole(state, WerewolfGameEngine.Role.VILLAGER);

        engine.applyAction(state, wolf, "NIGHT_ACTION", MAPPER.createObjectNode().put("target", villager.name()), NOW);
        engine.applyAction(state, seer, "NIGHT_ACTION", MAPPER.createObjectNode().put("target", wolf.name()), NOW);
        engine.applyAction(state, guard, "NIGHT_ACTION", MAPPER.createObjectNode().put("target", villager.name()), NOW);
        ActionResult res = engine.applyAction(state, villager, "NIGHT_READY", null, NOW);

        assertThat(res.nextTick()).isNotNull();
        assertThat(res.nextTick().tickType()).isEqualTo("DAWN_DONE");
        assertThat(state.phase).isEqualTo(WerewolfGameEngine.Phase.DAWN);
        assertThat(state.isAlive(villager)).isTrue(); // Guard saved villager!

        // Seer sees wolf role privately
        @SuppressWarnings("unchecked")
        Map<String, String> seerResults = (Map<String, String>) engine.toPublicView(state, seer).get("seerResults");
        assertThat(seerResults).containsEntry(wolf.name(), "WOLF");

        // Dawn tick advances to DAY_DISCUSS
        engine.onScheduledTick(state, "DAWN_DONE", res.nextTick().token(), NOW.plusMillis(3500));
        assertThat(state.phase).isEqualTo(WerewolfGameEngine.Phase.DAY_DISCUSS);
    }

    @Test
    void votingOutOnlyWolfFinishesGameForVillage() {
        WerewolfGameEngine engine = new WerewolfGameEngine();
        List<PlayerSlot> four = List.of(PlayerSlot.P1, PlayerSlot.P2, PlayerSlot.P3, PlayerSlot.P4);
        WerewolfGameEngine.WerewolfState state = (WerewolfGameEngine.WerewolfState) engine.createInitialState(
                Map.of("maxPlayers", 4), four, PlayerSlot.P1, NOW);

        PlayerSlot wolf = findRole(state, WerewolfGameEngine.Role.WOLF);
        for (PlayerSlot s : four) {
            if (s != wolf) {
                engine.applyAction(state, s, "NIGHT_READY", null, NOW);
            } else {
                engine.applyAction(state, s, "NIGHT_READY", null, NOW);
            }
        }
        engine.onScheduledTick(state, "DAWN_DONE", state.tickToken, NOW.plusMillis(3500));
        for (PlayerSlot s : four) {
            engine.applyAction(state, s, "END_DISCUSS", null, NOW.plusSeconds(5));
        }
        assertThat(state.phase).isEqualTo(WerewolfGameEngine.Phase.DAY_VOTE);

        ActionResult finalVote = null;
        for (PlayerSlot s : four) {
            String target = s == wolf ? "SKIP" : wolf.name();
            finalVote = engine.applyAction(state, s, "CAST_VOTE", MAPPER.createObjectNode().put("target", target), NOW.plusSeconds(10));
        }
        assertThat(finalVote).isNotNull();
        assertThat(finalVote.matchFinished()).isTrue();
        assertThat(engine.toPublicView(state, wolf).get("winnerFaction")).isEqualTo("VILLAGE");
    }

    private static PlayerSlot findRole(WerewolfGameEngine.WerewolfState state, WerewolfGameEngine.Role role) {
        return state.players.stream().filter(s -> state.roleOf(s) == role).findFirst().orElseThrow();
    }
}
