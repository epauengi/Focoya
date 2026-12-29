package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.strategies.SoloArenaBotStrategy;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.engine.ScheduledTickRequest;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.FighterSpec;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;

class SoloArenaGameEngineTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Instant T0 = Instant.parse("2026-12-29T15:00:00Z");

    private static JsonNode json(Object value) {
        return MAPPER.valueToTree(value);
    }

    private SoloArenaGameEngine.SoloArenaState advanceToFighting(SoloArenaGameEngine engine,
                                                                 String p1Code,
                                                                 String p2Code,
                                                                 int roundsToWin) {
        SoloArenaGameEngine.SoloArenaState state = (SoloArenaGameEngine.SoloArenaState)
                engine.createInitialState(Map.of("stage", "autumn", "roundsToWin", roundsToWin), PlayerSlot.P1, T0);
        assertThat(engine.applyAction(state, PlayerSlot.P1, "SELECT_FIGHTER", json(Map.of("fighterCode", p1Code)), T0).accepted()).isTrue();
        assertThat(engine.applyAction(state, PlayerSlot.P2, "SELECT_FIGHTER", json(Map.of("fighterCode", p2Code)), T0).accepted()).isTrue();
        ActionResult lock1 = engine.applyAction(state, PlayerSlot.P1, "LOCK_FIGHTER", json(Map.of()), T0);
        assertThat(lock1.accepted()).isTrue();
        ActionResult lock2 = engine.applyAction(state, PlayerSlot.P2, "LOCK_FIGHTER", json(Map.of()), T0);
        assertThat(lock2.accepted()).isTrue();
        assertThat(state.phase).isEqualTo("ROUND_INTRO");
        ScheduledTickRequest startTick = lock2.nextTick();
        assertThat(startTick).isNotNull();
        assertThat(startTick.tickType()).isEqualTo("START_FIGHT");
        engine.onScheduledTick(state, startTick.tickType(), startTick.token(), T0.plusMillis(1600));
        assertThat(state.phase).isEqualTo("FIGHTING");
        return state;
    }

    private void runTicks(SoloArenaGameEngine engine, SoloArenaGameEngine.SoloArenaState state, int count, Instant start) {
        for (int i = 0; i < count; i++) {
            engine.onScheduledTick(state, "SIM_TICK", state.tickToken, start.plusMillis((i + 1) * 50L));
        }
    }

    @Test
    void catalogHasAll24FixedPresetFightersAndRejectsCustomOrUnknownCodes() {
        assertThat(FighterCatalog.allFighters()).hasSize(24);
        assertThat(FighterCatalog.allStages()).hasSize(5);

        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        Object state = engine.createInitialState(Map.of(), PlayerSlot.P1, T0);

        for (FighterSpec spec : FighterCatalog.allFighters()) {
            ActionResult res = engine.applyAction(state, PlayerSlot.P1, "SELECT_FIGHTER",
                    json(Map.of("fighterCode", spec.code())), T0);
            assertThat(res.accepted()).as("fighter %s", spec.code()).isTrue();
        }

        ActionResult badCustom = engine.applyAction(state, PlayerSlot.P1, "SELECT_FIGHTER",
                json(Map.of("fighterCode", "char:v2:c:f:p0:h0:o0:a0:u0")), T0);
        assertThat(badCustom.accepted()).isFalse();
        assertThat(badCustom.errorCode()).isEqualTo("INVALID_FIGHTER");

        ActionResult badUnknown = engine.applyAction(state, PlayerSlot.P1, "SELECT_FIGHTER",
                json(Map.of("fighterCode", "skin_nonexistent")), T0);
        assertThat(badUnknown.accepted()).isFalse();
    }

    @Test
    void comboBlockDashAndWallClampWorkDeterministically() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState state = advanceToFighting(engine, "skin_student", "skin_doraemon", 2);

        // Move P1 far left to test wall clamp
        state.p1.x = -6.1;
        engine.applyAction(state, PlayerSlot.P1, "INPUT_STATE", json(Map.of("moveDir", -1, "blocking", false, "charging", false)), T0);
        runTicks(engine, state, 10, T0.plusSeconds(2));
        assertThat(state.p1.x).isGreaterThanOrEqualTo(SoloArenaGameEngine.ARENA_MIN_X);

        // Bring fighters close and compare unblocked vs blocked attack damage
        state.p1.x = -0.8;
        state.p2.x = 0.6;
        state.p1.moveDir = 0;
        int hpBefore = state.p2.hp;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "ATTACK", json(Map.of()), T0).accepted()).isTrue();
        runTicks(engine, state, 5, T0.plusSeconds(3));
        int unblockedDmg = hpBefore - state.p2.hp;
        assertThat(unblockedDmg).isGreaterThan(20);
        assertThat(state.p1.energy).isGreaterThan(0);

        // Reset idle & test block reduction (~70% reduction)
        state.p1.action = "IDLE";
        state.p1.stunTicks = 0;
        state.p2.action = "IDLE";
        state.p2.stunTicks = 0;
        state.p1.x = -0.6;
        state.p2.x = 0.6;
        state.p2.facing = -1;
        engine.applyAction(state, PlayerSlot.P2, "INPUT_STATE", json(Map.of("moveDir", 0, "blocking", true, "charging", false)), T0);
        int hpBeforeBlock = state.p2.hp;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "ATTACK", json(Map.of()), T0).accepted()).isTrue();
        runTicks(engine, state, 5, T0.plusSeconds(4));
        int blockedDmg = hpBeforeBlock - state.p2.hp;
        assertThat(blockedDmg).isGreaterThan(0).isLessThan(unblockedDmg / 2 + 2);

        // Dash grants i-frames and enters cooldown; repeating dash returns noop (no error spam)
        state.p2.action = "IDLE";
        state.p2.blocking = false;
        assertThat(engine.applyAction(state, PlayerSlot.P2, "DASH", json(Map.of("dir", 1)), T0).accepted()).isTrue();
        assertThat(state.p2.invulnTicks).isGreaterThan(0);
        assertThat(state.p2.dashCdMs).isGreaterThan(0);
        ActionResult dashCd = engine.applyAction(state, PlayerSlot.P2, "DASH", json(Map.of("dir", 1)), T0);
        assertThat(dashCd.accepted()).isTrue();
        assertThat(dashCd.stateChanged()).isFalse();
    }

    @Test
    void skillsEnforceCooldownsilentlyAndUltimateRequires100AndEmpowersAt200() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState state = advanceToFighting(engine, "skin_pikachu", "skin_snorlax", 2);
        state.p1.x = -1.0;
        state.p2.x = 1.0;

        // Ultimate below 100 energy returns silent noop (zero red error banner)
        state.p1.energy = 80;
        ActionResult noEnergy = engine.applyAction(state, PlayerSlot.P1, "ULTIMATE", json(Map.of()), T0);
        assertThat(noEnergy.accepted()).isTrue();
        assertThat(noEnergy.stateChanged()).isFalse();

        // Skill 1 triggers cooldown; repeat press during cooldown returns silent noop
        assertThat(engine.applyAction(state, PlayerSlot.P1, "SKILL_1", json(Map.of()), T0).accepted()).isTrue();
        assertThat(state.p1.cd1Ms).isGreaterThan(0);
        runTicks(engine, state, 12, T0.plusSeconds(2));
        ActionResult cdNoop = engine.applyAction(state, PlayerSlot.P1, "SKILL_1", json(Map.of()), T0);
        assertThat(cdNoop.accepted()).isTrue();
        assertThat(cdNoop.stateChanged()).isFalse();

        // Empowered Ultimate spends 200 energy when >= 200
        state.p1.action = "IDLE";
        state.p1.energy = 240;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "ULTIMATE", json(Map.of()), T0).accepted()).isTrue();
        assertThat(state.p1.energy).isEqualTo(40);
        assertThat(state.p1.actionEmpowered).isTrue();
    }

    @Test
    void passiveEnergyRegenRecoveryCancelAndInputBufferWork() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState state = advanceToFighting(engine, "skin_student", "skin_doraemon", 2);

        // Passive regen (+1 energy every 2 ticks = +10/sec)
        state.p1.energy = 0;
        runTicks(engine, state, 20, T0.plusSeconds(2));
        assertThat(state.p1.energy).isEqualTo(10);

        // Recovery cancel: ATTACK -> hit applied -> immediate SKILL_1 cancels recovery frames
        state.p1.x = -0.7;
        state.p2.x = 0.7;
        assertThat(engine.applyAction(state, PlayerSlot.P1, "ATTACK", json(Map.of()), T0).accepted()).isTrue();
        runTicks(engine, state, 2, T0.plusSeconds(3));
        assertThat(state.p1.actionHitApplied).isTrue();
        ActionResult cancel = engine.applyAction(state, PlayerSlot.P1, "SKILL_1", json(Map.of()), T0);
        assertThat(cancel.accepted()).isTrue();
        assertThat(cancel.stateChanged()).isTrue();
        assertThat(state.p1.action).isEqualTo("SKILL_1");

        // Input buffer: queue ATTACK while SKILL_1 is still finishing, fires automatically on IDLE
        ActionResult buffered = engine.applyAction(state, PlayerSlot.P1, "ATTACK", json(Map.of()), T0);
        assertThat(buffered.accepted()).isTrue();
        assertThat(buffered.stateChanged()).isFalse();
        assertThat(state.p1.queuedAction).isEqualTo("ATTACK");
        state.p1.actionTicks = 1;
        state.p1.queuedActionTicks = 3;
        runTicks(engine, state, 1, T0.plusSeconds(4));
        assertThat(state.p1.action).isEqualTo("ATTACK");
        assertThat(state.p1.queuedAction).isNull();
    }

    @Test
    void skillNormalAutoRotatesTwoSkillsAndCrouchingDucksHighProjectiles() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState state = advanceToFighting(engine, "skin_doraemon", "skin_pikachu", 2);

        // First SKILL_NORMAL casts SKILL_1
        ActionResult first = engine.applyAction(state, PlayerSlot.P1, "SKILL_NORMAL", json(Map.of()), T0);
        assertThat(first.accepted()).isTrue();
        assertThat(state.p1.action).isEqualTo("SKILL_1");
        assertThat(state.p1.cd1Ms).isGreaterThan(0);

        // Second SKILL_NORMAL while SKILL_1 is on cooldown automatically casts SKILL_2
        state.p1.action = "IDLE";
        ActionResult second = engine.applyAction(state, PlayerSlot.P1, "SKILL_NORMAL", json(Map.of()), T0);
        assertThat(second.accepted()).isTrue();
        assertThat(state.p1.action).isEqualTo("SKILL_2");
        assertThat(state.p1.cd2Ms).isGreaterThan(0);

        // Crouching exposes crouching=true and ducks under a high projectile (y = 1.65)
        state.p2.x = 0.0;
        state.p2.y = 0.0;
        state.p2.action = "IDLE";
        state.p2.blocking = true;
        int hpBefore = state.p2.hp;
        var p2View = (Map<?, ?>) ((Map<?, ?>) engine.toPublicView(state, PlayerSlot.P2).get("fighters")).get("P2");
        assertThat(p2View.get("crouching")).isEqualTo(true);

        state.projectiles.clear();
        state.projectiles.add(new SoloArenaGameEngine.Projectile(
                99L,
                PlayerSlot.P1,
                FighterCatalog.getOrDefault("skin_doraemon"),
                FighterCatalog.getOrDefault("skin_doraemon").skill1(),
                -0.2,
                1.65,
                0.5,
                0.0,
                0.5,
                80,
                10,
                false
        ));
        runTicks(engine, state, 2, T0.plusSeconds(5));
        assertThat(state.p2.hp).isEqualTo(hpBefore);
    }

    @Test
    void koFinishesMatchInBo1AndTimeUpAwardsHigherHpPercentage() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState bo1 = advanceToFighting(engine, "skin_gengar", "skin_cat", 1);
        bo1.p1.x = -0.5;
        bo1.p2.x = 0.5;
        bo1.p2.hp = 15;
        assertThat(engine.applyAction(bo1, PlayerSlot.P1, "ATTACK", json(Map.of()), T0).accepted()).isTrue();
        ActionResult koResult = null;
        for (int i = 0; i < 10; i++) {
            ActionResult step = engine.onScheduledTick(bo1, "SIM_TICK", bo1.tickToken, T0.plusMillis(2000 + i * 50L));
            if (step.matchFinished()) {
                koResult = step;
                break;
            }
        }
        assertThat(koResult).isNotNull();
        assertThat(koResult.winner()).isEqualTo(PlayerSlot.P1);
        assertThat(koResult.winReason()).isEqualTo(GameWinReason.KO);

        // Time-up test
        SoloArenaGameEngine.SoloArenaState timed = advanceToFighting(engine, "skin_student", "skin_mario", 1);
        timed.p1.hp = 600;
        timed.p2.hp = 900;
        ActionResult timeUp = engine.onScheduledTick(timed, "SIM_TICK", timed.tickToken,
                Instant.ofEpochMilli(timed.roundDeadlineEpochMs + 100));
        assertThat(timeUp.matchFinished()).isTrue();
        assertThat(timeUp.winner()).isEqualTo(PlayerSlot.P2);
        assertThat(timeUp.winReason()).isEqualTo(GameWinReason.SCORE_HIGHER);
    }

    @Test
    void botStrategyRespectsThinkCooldownAndProducesValidActions() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaBotStrategy bot = new SoloArenaBotStrategy();
        Random rng = new Random(42L);

        // SELECT phase decision
        SoloArenaGameEngine.SoloArenaState selectState = (SoloArenaGameEngine.SoloArenaState)
                engine.createInitialState(Map.of(), PlayerSlot.P1, T0);
        Map<String, Object> mem = new HashMap<>();
        Optional<BotDecision> selectDec = bot.decide(
                engine.toPublicView(selectState, PlayerSlot.P2), PlayerSlot.P2, BotDifficulty.MEDIUM, mem, rng);
        assertThat(selectDec).isPresent();
        assertThat(selectDec.get().actionType()).isEqualTo("LOCK_FIGHTER");
        assertThat(engine.applyAction(selectState, PlayerSlot.P2, selectDec.get().actionType(),
                selectDec.get().payload(), T0).accepted()).isTrue();

        // Immediate repeat call must be empty due to think cooldown (prevents cancelling pending 80ms timer)
        SoloArenaGameEngine.SoloArenaState fighting = advanceToFighting(engine, "skin_student", "skin_pikachu", 2);
        Map<String, Object> fightMem = new HashMap<>();
        Map<String, Object> view = engine.toPublicView(fighting, PlayerSlot.P2);
        Optional<BotDecision> first = bot.decide(view, PlayerSlot.P2, BotDifficulty.HARD, fightMem, rng);
        assertThat(first).isPresent();
        Optional<BotDecision> rapidSecond = bot.decide(view, PlayerSlot.P2, BotDifficulty.HARD, fightMem, rng);
        assertThat(rapidSecond).isEmpty();
        assertThat(engine.applyAction(fighting, PlayerSlot.P2, first.get().actionType(),
                first.get().payload(), T0).accepted()).isTrue();
    }

    @Test
    void selectPhaseHasNoTimeoutAndStartsOnlyWhenBothLock() {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaGameEngine.SoloArenaState state = (SoloArenaGameEngine.SoloArenaState)
                engine.createInitialState(Map.of("stage", "autumn", "roundsToWin", 2), PlayerSlot.P1, T0);

        assertThat(engine.initialTick(state)).isNull();
        assertThat(state.selectDeadlineEpochMs).isZero();

        ActionResult staleTimeout = engine.onScheduledTick(state, "SELECT_TIMEOUT", state.tickToken, T0.plusSeconds(120));
        assertThat(staleTimeout.stateChanged()).isFalse();
        assertThat(state.phase).isEqualTo("SELECT");
        assertThat(state.p1.locked).isFalse();
        assertThat(state.p2.locked).isFalse();

        ActionResult lock1 = engine.applyAction(state, PlayerSlot.P1, "LOCK_FIGHTER", json(Map.of()), T0.plusSeconds(121));
        assertThat(lock1.accepted()).isTrue();
        assertThat(state.phase).isEqualTo("SELECT");
        assertThat(state.p1.locked).isTrue();
        assertThat(state.p2.locked).isFalse();

        ActionResult lock2 = engine.applyAction(state, PlayerSlot.P2, "LOCK_FIGHTER", json(Map.of()), T0.plusSeconds(122));
        assertThat(lock2.accepted()).isTrue();
        assertThat(state.phase).isEqualTo("ROUND_INTRO");
    }

    @Test
    void all24FightersStayWithinCompetitiveBalanceBudgets() {
        for (FighterSpec spec : FighterCatalog.allFighters()) {
            // Archetype HP & speed bands
            switch (spec.archetype()) {
                case TANK -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(1140, 1210);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.18, 0.22);
                }
                case ASSASSIN -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(940, 980);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.25, 0.28);
                }
                case MELEE -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(1040, 1080);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.22, 0.25);
                }
                case SWORDSMAN -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(1000, 1045);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.23, 0.26);
                }
                case RANGER -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(980, 1070);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.21, 0.26);
                }
                case MAGE -> {
                    assertThat(spec.maxHp()).as("%s HP", spec.code()).isBetween(960, 1030);
                    assertThat(spec.moveSpeed()).as("%s speed", spec.code()).isBetween(0.21, 0.25);
                }
            }

            // Normal melee effective DPS
            var n = spec.normalCombo();
            double cycleSec = (n.startupTicks() + n.activeTicks() + n.recoveryTicks()) * 0.05;
            double avgHit = Math.round(n.damage() * spec.attackScale()) * (3.35 / 3.0);
            double dps = avgHit / cycleSec;
            assertThat(dps).as("%s normal DPS", spec.code()).isBetween(95.0, 134.0);

            // Skill 1 & Skill 2 budgets
            for (var skill : new FighterCatalog.SkillSpec[]{spec.skill1(), spec.skill2()}) {
                if (skill.delivery() == FighterCatalog.SkillDelivery.HEAL_SHOCKWAVE) {
                    assertThat(skill.healAmount()).as("%s heal", skill.id()).isBetween(100, 125);
                    assertThat(skill.cooldownMs()).as("%s heal CD", skill.id()).isBetween(7400, 8000);
                    assertThat(skill.description()).as("%s heal desc", skill.id())
                            .contains("Hồi " + skill.healAmount() + " HP");
                } else {
                    int mult = skill.delivery() == FighterCatalog.SkillDelivery.MULTI_SHOT ? 3 : 1;
                    int effDmg = (int) Math.round(skill.damage() * spec.attackScale()) * mult;
                    int totalEnergy = skill.energyGain() * mult;
                    assertThat(effDmg).as("%s effDmg", skill.id()).isBetween(82, 100);
                    assertThat(totalEnergy).as("%s totalEnergy", skill.id()).isBetween(18, 25);
                }
            }

            // Ultimate risk-reward hierarchy: METEOR < BEAM < AOE_BURST
            var ult = spec.ultimate();
            int ultEff = (int) Math.round(ult.damage() * spec.attackScale());
            switch (ult.delivery()) {
                case METEOR -> assertThat(ultEff).as("%s METEOR ult", spec.code()).isBetween(230, 240);
                case BEAM -> assertThat(ultEff).as("%s BEAM ult", spec.code()).isBetween(244, 251);
                case AOE_BURST -> assertThat(ultEff).as("%s AOE ult", spec.code()).isBetween(252, 265);
                default -> {}
            }
        }
    }

    private record PendingBotAction(long executeAtMs, BotDecision decision) {}

    private PlayerSlot simulateBotMatch(BotDifficulty p1Diff, String p1Code,
                                        BotDifficulty p2Diff, String p2Code, long seed,
                                        int[] maxBlockStreakOut) {
        SoloArenaGameEngine engine = new SoloArenaGameEngine();
        SoloArenaBotStrategy bot = new SoloArenaBotStrategy();
        Random rng1 = new Random(seed * 31L + 7L);
        Random rng2 = new Random(seed * 31L + 13L);
        Map<String, Object> mem1 = new HashMap<>();
        Map<String, Object> mem2 = new HashMap<>();

        SoloArenaGameEngine.SoloArenaState state = advanceToFighting(engine, p1Code, p2Code, 1);
        long nowMs = T0.plusMillis(1600).toEpochMilli();
        state.roundDeadlineEpochMs = nowMs + 60_000L;

        PendingBotAction pend1 = null;
        PendingBotAction pend2 = null;
        int blockStreak1 = 0;
        int blockStreak2 = 0;

        for (int tick = 0; tick < 1250; tick++) {
            nowMs += 50L;
            Instant now = Instant.ofEpochMilli(nowMs);

            if (pend1 != null && nowMs >= pend1.executeAtMs()) {
                engine.applyAction(state, PlayerSlot.P1, pend1.decision().actionType(), pend1.decision().payload(), now);
                pend1 = null;
            }
            if (pend2 != null && nowMs >= pend2.executeAtMs()) {
                engine.applyAction(state, PlayerSlot.P2, pend2.decision().actionType(), pend2.decision().payload(), now);
                pend2 = null;
            }

            ActionResult step = engine.onScheduledTick(state, "SIM_TICK", state.tickToken, now);
            if (step.matchFinished()) {
                return step.winner();
            }

            blockStreak1 = state.p1.blocking ? blockStreak1 + 1 : 0;
            blockStreak2 = state.p2.blocking ? blockStreak2 + 1 : 0;
            maxBlockStreakOut[0] = Math.max(maxBlockStreakOut[0], Math.max(blockStreak1, blockStreak2));

            Map<String, Object> view = engine.toPublicView(state, null);
            Optional<BotDecision> d1 = bot.decideAt(view, PlayerSlot.P1, p1Diff, mem1, rng1, nowMs);
            if (d1.isPresent()) {
                pend1 = new PendingBotAction(nowMs + Math.max(80L, d1.get().delayMs()), d1.get());
            }
            Optional<BotDecision> d2 = bot.decideAt(view, PlayerSlot.P2, p2Diff, mem2, rng2, nowMs);
            if (d2.isPresent()) {
                pend2 = new PendingBotAction(nowMs + Math.max(80L, d2.get().delayMs()), d2.get());
            }
        }
        double r1 = (double) state.p1.hp / state.p1.maxHp;
        double r2 = (double) state.p2.hp / state.p2.maxHp;
        return r1 >= r2 ? PlayerSlot.P1 : PlayerSlot.P2;
    }

    @Test
    void botDifficultyTiersProgressCleanlyAndNeverStickOnBlock() {
        String[] roster = {"skin_student", "skin_doraemon", "skin_pikachu", "skin_snorlax", "skin_sakura", "skin_witch"};
        int[] maxBlockStreak = {0};

        int hardVsEasyWins = 0;
        int hardVsMedWins = 0;
        int medVsEasyWins = 0;

        for (int i = 0; i < 6; i++) {
            String fA = roster[i];
            String fB = roster[(i + 1) % roster.length];

            // Swap sides for fair 12-match series
            if (simulateBotMatch(BotDifficulty.HARD, fA, BotDifficulty.EASY, fB, 100L + i, maxBlockStreak) == PlayerSlot.P1) {
                hardVsEasyWins++;
            }
            if (simulateBotMatch(BotDifficulty.EASY, fA, BotDifficulty.HARD, fB, 200L + i, maxBlockStreak) == PlayerSlot.P2) {
                hardVsEasyWins++;
            }

            if (simulateBotMatch(BotDifficulty.HARD, fA, BotDifficulty.MEDIUM, fB, 300L + i, maxBlockStreak) == PlayerSlot.P1) {
                hardVsMedWins++;
            }
            if (simulateBotMatch(BotDifficulty.MEDIUM, fA, BotDifficulty.HARD, fB, 400L + i, maxBlockStreak) == PlayerSlot.P2) {
                hardVsMedWins++;
            }

            if (simulateBotMatch(BotDifficulty.MEDIUM, fA, BotDifficulty.EASY, fB, 500L + i, maxBlockStreak) == PlayerSlot.P1) {
                medVsEasyWins++;
            }
            if (simulateBotMatch(BotDifficulty.EASY, fA, BotDifficulty.MEDIUM, fB, 600L + i, maxBlockStreak) == PlayerSlot.P2) {
                medVsEasyWins++;
            }
        }

        assertThat(hardVsEasyWins).as("HARD vs EASY wins / 12").isGreaterThanOrEqualTo(10);
        assertThat(hardVsMedWins).as("HARD vs MEDIUM wins / 12").isGreaterThanOrEqualTo(8);
        assertThat(medVsEasyWins).as("MEDIUM vs EASY wins / 12").isGreaterThanOrEqualTo(8);
        assertThat(maxBlockStreak[0]).as("max consecutive blocking ticks").isLessThanOrEqualTo(20);
    }
}
