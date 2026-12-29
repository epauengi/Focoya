package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.FighterArchetype;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.FighterSpec;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.SkillDelivery;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.SkillSpec;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;

/**
 * Stateless real-time AI opponent for Solo Fighting Arena.
 * Stores per-seat timing and guard-window state exclusively in the supplied memory map.
 */
@Component
public class SoloArenaBotStrategy implements GameBotStrategy {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String KEY_NEXT_THINK = "nextThinkAtMs";
    private static final String KEY_GUARD_UNTIL = "guardUntilMs";
    private static final double ARENA_MIN_X = -6.2;
    private static final double ARENA_MAX_X = 6.2;
    private static final double CORNER_MARGIN = 1.1;

    private record DifficultyTuning(
            long thinkIntervalMs,
            long delayMs,
            long selectDelayMs,
            double projReactProb,
            double threatGuardProb,
            long guardHoldMs,
            double attackProb,
            double skillProb,
            double healThreshold,
            double healProb,
            double ultProb,
            double breatherPauseProb,
            double dashGapProb,
            boolean allowKite,
            boolean allowRecoveryCancel,
            boolean holdForSuperUlt,
            boolean avoidBlockedUlt
    ) {}

    private static final DifficultyTuning EASY_TUNING = new DifficultyTuning(
            520L, 160L, 300L,
            0.0, 0.06, 300L,
            0.44, 0.30,
            0.45, 0.50,
            0.30, 0.25, 0.0,
            false, false, false, false
    );

    private static final DifficultyTuning MEDIUM_TUNING = new DifficultyTuning(
            300L, 115L, 180L,
            0.38, 0.16, 260L,
            0.66, 0.54,
            0.58, 0.72,
            0.65, 0.08, 0.18,
            true, false, false, false
    );

    private static final DifficultyTuning HARD_TUNING = new DifficultyTuning(
            120L, 80L, 120L,
            0.88, 0.48, 200L,
            0.95, 0.90,
            0.72, 0.92,
            0.96, 0.0, 0.55,
            true, true, true, true
    );

    private static DifficultyTuning tuningFor(BotDifficulty difficulty) {
        if (difficulty == null) {
            return MEDIUM_TUNING;
        }
        return switch (difficulty) {
            case EASY -> EASY_TUNING;
            case MEDIUM -> MEDIUM_TUNING;
            case HARD -> HARD_TUNING;
        };
    }

    @Override
    public GameType type() {
        return GameType.SOLO_ARENA;
    }

    @Override
    public Optional<BotDecision> decide(Map<String, Object> view, PlayerSlot botSlot,
                                        BotDifficulty difficulty, Map<String, Object> memory,
                                        RandomGenerator rng) {
        return decideAt(view, botSlot, difficulty, memory, rng, System.currentTimeMillis());
    }

    @SuppressWarnings("unchecked")
    public Optional<BotDecision> decideAt(Map<String, Object> view, PlayerSlot botSlot,
                                          BotDifficulty difficulty, Map<String, Object> memory,
                                          RandomGenerator rng, long nowMs) {
        String phase = String.valueOf(view.getOrDefault("phase", ""));
        if ("ROUND_INTRO".equals(phase) || "ROUND_KO".equals(phase) || "FINISHED".equals(phase)) {
            memory.remove(KEY_GUARD_UNTIL);
            return Optional.empty();
        }

        Object nextObj = memory.get(KEY_NEXT_THINK);
        if (nextObj instanceof Long nextMs && nowMs < nextMs) {
            return Optional.empty();
        }

        Map<String, Object> fighters = (Map<String, Object>) view.get("fighters");
        if (fighters == null) {
            return Optional.empty();
        }
        Map<String, Object> me = (Map<String, Object>) fighters.get(botSlot.name());
        Map<String, Object> opp = (Map<String, Object>) fighters.get(botSlot.opposite().name());
        if (me == null || opp == null) {
            return Optional.empty();
        }

        DifficultyTuning tuning = tuningFor(difficulty);

        if ("SELECT".equals(phase)) {
            if (Boolean.TRUE.equals(me.get("locked"))) {
                return Optional.empty();
            }
            String oppCode = String.valueOf(opp.getOrDefault("fighterCode", ""));
            FighterSpec pick = pickFighter(oppCode, difficulty, rng);
            ObjectNode payload = MAPPER.createObjectNode();
            payload.put("fighterCode", pick.code());
            return emitDecision(memory, nowMs, 420L, new BotDecision("LOCK_FIGHTER", payload, tuning.selectDelayMs()));
        }

        if (!"FIGHTING".equals(phase)) {
            return Optional.empty();
        }

        int stunTicks = numInt(me, "stunTicks", 0);
        if (stunTicks > 0) {
            return Optional.empty();
        }

        String action = String.valueOf(me.getOrDefault("action", "IDLE"));
        boolean canCancel = Boolean.TRUE.equals(me.get("canCancel"));
        boolean currentlyBlocking = Boolean.TRUE.equals(me.get("blocking"));
        int currentMoveDir = numInt(me, "moveDir", 0);

        FighterSpec spec = FighterCatalog.getOrDefault(String.valueOf(me.getOrDefault("fighterCode", "skin_doraemon")));
        FighterSpec oppSpec = FighterCatalog.getOrDefault(String.valueOf(opp.getOrDefault("fighterCode", "skin_student")));

        double myX = numDouble(me, "x", 0);
        double myY = numDouble(me, "y", 0);
        double oppX = numDouble(opp, "x", 0);
        double oppY = numDouble(opp, "y", 0);
        double dist = Math.abs(oppX - myX);
        int dirToOpp = oppX >= myX ? 1 : -1;
        int hp = numInt(me, "hp", spec.maxHp());
        int maxHp = Math.max(1, numInt(me, "maxHp", spec.maxHp()));
        double hpRatio = (double) hp / maxHp;
        int oppHp = numInt(opp, "hp", oppSpec.maxHp());
        int energy = numInt(me, "energy", 0);
        int comboStep = numInt(me, "comboStep", 0);
        int cd1Ms = numInt(me, "cd1Ms", 0);
        int cd2Ms = numInt(me, "cd2Ms", 0);
        int dashCdMs = numInt(me, "dashCdMs", 0);

        String oppAction = String.valueOf(opp.getOrDefault("action", "IDLE"));
        int oppStunTicks = numInt(opp, "stunTicks", 0);
        int oppInvulnTicks = numInt(opp, "invulnTicks", 0);
        boolean oppBlocking = Boolean.TRUE.equals(opp.get("blocking"));
        boolean oppRecovering = ("ATTACK".equals(oppAction) || "SKILL_1".equals(oppAction) || "SKILL_2".equals(oppAction))
                && numInt(opp, "actionTicks", 0) <= 3 && oppStunTicks == 0;
        boolean oppVulnerable = oppStunTicks > 0 || oppRecovering;

        List<Map<String, Object>> projectiles = (List<Map<String, Object>>) view.get("projectiles");
        Map<String, Object> incomingProj = findIncomingProjectile(projectiles, botSlot.opposite().name(), myX);

        // Buffered combo chaining + hit-confirm recovery cancel on HARD
        int actionTicks = numInt(me, "actionTicks", 0);
        if (!"IDLE".equals(action)) {
            if (!tuning.allowRecoveryCancel()) {
                return Optional.empty();
            }
            if (canCancel && (comboStep >= 2 || oppHp <= 260)) {
                if (shouldCastUltimate(spec, difficulty, tuning, energy, dist, myY, oppY, oppHp, hpRatio, oppBlocking, oppInvulnTicks, rng)) {
                    return emitCombat(memory, nowMs, tuning, "ULTIMATE");
                }
                if (cd1Ms == 0 && !isHeal(spec.skill1()) && isSkillInRange(spec.skill1(), dist) && oppInvulnTicks == 0) {
                    return emitCombat(memory, nowMs, tuning, "SKILL_1");
                }
                if (cd2Ms == 0 && !isHeal(spec.skill2()) && isSkillInRange(spec.skill2(), dist) && oppInvulnTicks == 0) {
                    return emitCombat(memory, nowMs, tuning, "SKILL_2");
                }
            }
            // Buffer next normal combo hit cleanly inside engine's 4-tick input buffer window
            if ("ATTACK".equals(action) && comboStep >= 1 && comboStep < 3 && actionTicks <= 3
                    && dist <= spec.normalCombo().range() + 0.25) {
                return emitCombat(memory, nowMs, tuning, "ATTACK");
            }
            return Optional.empty();
        }

        // Maintain active guard briefly while immediate threat persists so block isn't dropped mid-hit
        boolean guardJustExpired = false;
        if (currentlyBlocking) {
            long guardUntil = memory.get(KEY_GUARD_UNTIL) instanceof Long g ? g : 0L;
            boolean projClose = incomingProj != null && Math.abs(numDouble(incomingProj, "x", 0) - myX) < 2.6;
            boolean meleeThreat = dist <= 2.55 && oppStunTicks == 0
                    && ("ATTACK".equals(oppAction) || "SKILL_1".equals(oppAction) || "SKILL_2".equals(oppAction) || "ULTIMATE".equals(oppAction));
            if (nowMs < guardUntil && (projClose || meleeThreat)) {
                return Optional.empty();
            }
            memory.remove(KEY_GUARD_UNTIL);
            guardJustExpired = true;
        }

        // 1. Incoming enemy projectile defense
        if (incomingProj != null && tuning.projReactProb() > 0.0 && rng.nextDouble() < tuning.projReactProb()) {
            double py = numDouble(incomingProj, "y", 1.0);
            if (difficulty == BotDifficulty.HARD) {
                if (dashCdMs == 0 && dist <= 5.6 && rng.nextDouble() < 0.75) {
                    return emitDash(memory, nowMs, tuning, dirToOpp);
                }
                if (!guardJustExpired) {
                    return emitGuard(memory, nowMs, tuning, 200L, currentMoveDir, currentlyBlocking);
                }
                if (py < 0.95) {
                    return emitCombat(memory, nowMs, tuning, "JUMP");
                }
            } else {
                if (!guardJustExpired && rng.nextDouble() < 0.55) {
                    return emitGuard(memory, nowMs, tuning, tuning.guardHoldMs(), currentMoveDir, currentlyBlocking);
                }
                return emitCombat(memory, nowMs, tuning, "JUMP");
            }
        }

        // 2. React to opponent's active Ultimate or close attack
        if ("ULTIMATE".equals(oppAction) && oppStunTicks == 0) {
            SkillSpec oppUlt = oppSpec.ultimate();
            boolean ultThreat = oppUlt.delivery() == SkillDelivery.METEOR || dist <= oppUlt.range() + 0.6;
            double ultReact = difficulty == BotDifficulty.HARD ? 0.85 : (difficulty == BotDifficulty.MEDIUM ? 0.35 : 0.0);
            if (ultThreat && rng.nextDouble() < ultReact) {
                if (dashCdMs == 0 && hasRoomToBackstep(myX, dirToOpp)) {
                    return emitDash(memory, nowMs, tuning, -dirToOpp);
                }
                if (!guardJustExpired) {
                    return emitGuard(memory, nowMs, tuning, tuning.guardHoldMs(), currentMoveDir, currentlyBlocking);
                }
            }
        }

        boolean oppAttackingClose = oppStunTicks == 0 && dist <= 2.5
                && ("ATTACK".equals(oppAction) || "SKILL_1".equals(oppAction) || "SKILL_2".equals(oppAction));
        if (oppAttackingClose && rng.nextDouble() < tuning.threatGuardProb()) {
            if (difficulty == BotDifficulty.HARD && dashCdMs == 0 && rng.nextDouble() < 0.40) {
                return emitDash(memory, nowMs, tuning, hasRoomToBackstep(myX, dirToOpp) ? -dirToOpp : dirToOpp);
            }
            if (!guardJustExpired) {
                return emitGuard(memory, nowMs, tuning, tuning.guardHoldMs(), currentMoveDir, currentlyBlocking);
            }
        }

        // 3. Smart Ultimate usage (includes Empowered 200-energy discipline on HARD)
        if (shouldCastUltimate(spec, difficulty, tuning, energy, dist, myY, oppY, oppHp, hpRatio, oppBlocking, oppInvulnTicks, rng)) {
            return emitCombat(memory, nowMs, tuning, "ULTIMATE");
        }

        // Hit-confirm opener on HARD at point-blank range for true combo scaling into Skill/Ult
        if (difficulty == BotDifficulty.HARD && dist <= spec.normalCombo().range() - 0.05
                && oppInvulnTicks == 0 && !oppBlocking && comboStep < 2
                && (cd1Ms == 0 || cd2Ms == 0 || energy >= 100) && rng.nextDouble() < 0.72) {
            return emitCombat(memory, nowMs, tuning, "ATTACK");
        }

        // 4. Skill 2 (prioritize heal when wounded)
        if (cd2Ms == 0) {
            if (isHeal(spec.skill2())) {
                if (shouldCastHeal(spec.skill2(), difficulty, tuning, hpRatio, dist, rng)) {
                    return emitCombat(memory, nowMs, tuning, "SKILL_2");
                }
            } else if (shouldCastOffensiveSkill(spec.skill2(), difficulty, tuning, dist, oppInvulnTicks, oppVulnerable, rng)) {
                return emitCombat(memory, nowMs, tuning, "SKILL_2");
            }
        }

        // 5. Skill 1
        if (cd1Ms == 0) {
            if (isHeal(spec.skill1())) {
                if (shouldCastHeal(spec.skill1(), difficulty, tuning, hpRatio, dist, rng)) {
                    return emitCombat(memory, nowMs, tuning, "SKILL_1");
                }
            } else if (shouldCastOffensiveSkill(spec.skill1(), difficulty, tuning, dist, oppInvulnTicks, oppVulnerable, rng)) {
                return emitCombat(memory, nowMs, tuning, "SKILL_1");
            }
        }

        // 6. Close-range melee combat
        if (dist <= spec.normalCombo().range() + 0.12) {
            double atkProb = (difficulty == BotDifficulty.HARD && oppVulnerable)
                    ? Math.max(tuning.attackProb(), 0.96)
                    : tuning.attackProb();
            if (rng.nextDouble() < atkProb) {
                return emitCombat(memory, nowMs, tuning, "ATTACK");
            }
            if (difficulty != BotDifficulty.EASY && hpRatio < 0.45 && dashCdMs == 0
                    && hasRoomToBackstep(myX, dirToOpp) && rng.nextDouble() < 0.45) {
                return emitDash(memory, nowMs, tuning, -dirToOpp);
            }
        }

        // 7. Neutral movement, EASY breather pauses, archetype kiting & gap-close dashing
        if (tuning.breatherPauseProb() > 0.0 && dist > 2.2 && rng.nextDouble() < tuning.breatherPauseProb()) {
            if (currentMoveDir == 0 && !currentlyBlocking) {
                memory.put(KEY_NEXT_THINK, nowMs + tuning.thinkIntervalMs());
                return Optional.empty();
            }
            return emitDecision(memory, nowMs, tuning.thinkIntervalMs(), inputDecision(0, false, false, tuning.delayMs()));
        }

        boolean rangedArchetype = spec.archetype() == FighterArchetype.RANGER || spec.archetype() == FighterArchetype.MAGE;
        boolean rangedSkillReady = (isRanged(spec.skill1()) && cd1Ms == 0) || (isRanged(spec.skill2()) && cd2Ms == 0);
        if (tuning.allowKite() && rangedArchetype && rangedSkillReady) {
            double retreatDist = difficulty == BotDifficulty.HARD ? 3.1 : 2.6;
            double holdMin = difficulty == BotDifficulty.HARD ? 3.4 : 3.0;
            double holdMax = difficulty == BotDifficulty.HARD ? 5.4 : 5.2;
            if (dist < retreatDist && hasRoomToBackstep(myX, dirToOpp)) {
                if (difficulty == BotDifficulty.HARD && dashCdMs == 0 && rng.nextDouble() < 0.55) {
                    return emitDash(memory, nowMs, tuning, -dirToOpp);
                }
                return emitMoveIfNeeded(memory, nowMs, tuning, -dirToOpp, currentMoveDir, currentlyBlocking);
            }
            if (dist >= holdMin && dist <= holdMax) {
                return emitMoveIfNeeded(memory, nowMs, tuning, 0, currentMoveDir, currentlyBlocking);
            }
            return emitMoveIfNeeded(memory, nowMs, tuning, dirToOpp, currentMoveDir, currentlyBlocking);
        }

        if (dist > 3.9 && dashCdMs == 0 && rng.nextDouble() < tuning.dashGapProb()) {
            return emitDash(memory, nowMs, tuning, dirToOpp);
        }

        return emitMoveIfNeeded(memory, nowMs, tuning, dirToOpp, currentMoveDir, currentlyBlocking);
    }

    private static FighterSpec pickFighter(String oppCode, BotDifficulty difficulty, RandomGenerator rng) {
        List<FighterSpec> pool = FighterCatalog.allFighters();
        if (difficulty == BotDifficulty.HARD && rng.nextDouble() < 0.50) {
            FighterArchetype oppArch = FighterCatalog.getOrDefault(oppCode).archetype();
            Set<FighterArchetype> counters = switch (oppArch) {
                case RANGER -> Set.of(FighterArchetype.ASSASSIN, FighterArchetype.SWORDSMAN);
                case TANK -> Set.of(FighterArchetype.RANGER, FighterArchetype.MAGE);
                case ASSASSIN -> Set.of(FighterArchetype.TANK, FighterArchetype.MELEE);
                case MAGE -> Set.of(FighterArchetype.ASSASSIN, FighterArchetype.SWORDSMAN);
                case MELEE, SWORDSMAN -> Set.of(FighterArchetype.TANK, FighterArchetype.MAGE);
            };
            List<FighterSpec> candidates = pool.stream()
                    .filter(f -> counters.contains(f.archetype()) && !f.code().equals(oppCode))
                    .toList();
            if (!candidates.isEmpty()) {
                return candidates.get(rng.nextInt(candidates.size()));
            }
        }
        FighterSpec pick = pool.get(rng.nextInt(pool.size()));
        if (pick.code().equals(oppCode) && pool.size() > 1) {
            pick = pool.get((pool.indexOf(pick) + 1) % pool.size());
        }
        return pick;
    }

    private static Map<String, Object> findIncomingProjectile(List<Map<String, Object>> projectiles,
                                                              String oppSlotName, double myX) {
        if (projectiles == null || projectiles.isEmpty()) {
            return null;
        }
        Map<String, Object> closest = null;
        double bestDist = Double.MAX_VALUE;
        for (Map<String, Object> proj : projectiles) {
            if (!oppSlotName.equals(proj.get("owner"))) {
                continue;
            }
            double px = numDouble(proj, "x", 0);
            double pvx = numDouble(proj, "vx", 0);
            double d = Math.abs(myX - px);
            boolean approaching = (px < myX && pvx > 0 && d < 3.8)
                    || (px > myX && pvx < 0 && d < 3.8);
            if (approaching && d < bestDist) {
                bestDist = d;
                closest = proj;
            }
        }
        return closest;
    }

    private static boolean shouldCastUltimate(FighterSpec spec, BotDifficulty difficulty, DifficultyTuning tuning,
                                              int energy, double dist, double myY, double oppY, int oppHp,
                                              double hpRatio, boolean oppBlocking, int oppInvulnTicks,
                                              RandomGenerator rng) {
        if (energy < 100) {
            return false;
        }
        if (difficulty != BotDifficulty.EASY && oppInvulnTicks > 0) {
            return false;
        }
        SkillSpec ult = spec.ultimate();
        boolean inReach = switch (ult.delivery()) {
            case METEOR -> dist <= 13.0;
            case AOE_BURST -> dist <= ult.range() * (energy >= 200 ? 1.18 : 0.94);
            case BEAM -> dist <= ult.range() * 0.95 && Math.abs(oppY - myY) <= ult.hitboxWidth() + 0.65;
            default -> dist <= ult.range() * 0.95;
        };
        if (!inReach) {
            return false;
        }
        if (tuning.avoidBlockedUlt() && oppBlocking && oppHp > 95 && rng.nextDouble() < 0.88) {
            return false;
        }
        long estBaseDmg = Math.round(ult.damage() * spec.attackScale());
        if (tuning.holdForSuperUlt() && energy >= 165 && energy < 200 && hpRatio > 0.38 && oppHp > estBaseDmg) {
            return false;
        }
        return rng.nextDouble() < tuning.ultProb();
    }

    private static boolean shouldCastHeal(SkillSpec skill, BotDifficulty difficulty, DifficultyTuning tuning,
                                          double hpRatio, double dist, RandomGenerator rng) {
        if (hpRatio >= tuning.healThreshold()) {
            return false;
        }
        if (difficulty == BotDifficulty.HARD && hpRatio >= 0.38) {
            boolean safeOrPunish = dist <= skill.range() || dist >= 3.3;
            if (!safeOrPunish) {
                return false;
            }
        }
        return rng.nextDouble() < tuning.healProb();
    }

    private static boolean shouldCastOffensiveSkill(SkillSpec skill, BotDifficulty difficulty, DifficultyTuning tuning,
                                                    double dist, int oppInvulnTicks, boolean oppVulnerable,
                                                    RandomGenerator rng) {
        if (difficulty == BotDifficulty.HARD && oppInvulnTicks > 0) {
            return false;
        }
        if (!isSkillInRange(skill, dist)) {
            return false;
        }
        double prob = (difficulty == BotDifficulty.HARD && oppVulnerable)
                ? Math.max(tuning.skillProb(), 0.95)
                : tuning.skillProb();
        return rng.nextDouble() < prob;
    }

    private static boolean isSkillInRange(SkillSpec skill, double dist) {
        return switch (skill.delivery()) {
            case DASH_STRIKE -> dist <= skill.range() + 0.35;
            case AOE_BURST, HEAL_SHOCKWAVE -> dist <= skill.range() * 0.95;
            case PROJECTILE, MULTI_SHOT -> dist <= skill.range() * 0.88;
            case BEAM -> dist <= skill.range() * 0.94;
            case METEOR -> dist <= 13.0;
            default -> dist <= skill.range();
        };
    }

    private static boolean isHeal(SkillSpec skill) {
        return skill.delivery() == SkillDelivery.HEAL_SHOCKWAVE;
    }

    private static boolean isRanged(SkillSpec skill) {
        return skill.delivery() == SkillDelivery.PROJECTILE || skill.delivery() == SkillDelivery.MULTI_SHOT;
    }

    private static boolean hasRoomToBackstep(double myX, int dirToOpp) {
        double awayX = myX - dirToOpp * CORNER_MARGIN;
        return awayX >= ARENA_MIN_X && awayX <= ARENA_MAX_X;
    }

    private static Optional<BotDecision> emitDecision(Map<String, Object> memory, long nowMs,
                                                      long thinkIntervalMs, BotDecision decision) {
        memory.put(KEY_NEXT_THINK, nowMs + thinkIntervalMs);
        return Optional.of(decision);
    }

    private static Optional<BotDecision> emitCombat(Map<String, Object> memory, long nowMs,
                                                    DifficultyTuning tuning, String actionType) {
        memory.remove(KEY_GUARD_UNTIL);
        return emitDecision(memory, nowMs, tuning.thinkIntervalMs(),
                new BotDecision(actionType, MAPPER.createObjectNode(), tuning.delayMs()));
    }

    private static Optional<BotDecision> emitDash(Map<String, Object> memory, long nowMs,
                                                  DifficultyTuning tuning, int dir) {
        memory.remove(KEY_GUARD_UNTIL);
        ObjectNode p = MAPPER.createObjectNode();
        p.put("dir", dir >= 0 ? 1 : -1);
        return emitDecision(memory, nowMs, tuning.thinkIntervalMs(),
                new BotDecision("DASH", p, tuning.delayMs()));
    }

    private static Optional<BotDecision> emitGuard(Map<String, Object> memory, long nowMs,
                                                   DifficultyTuning tuning, long holdMs,
                                                   int currentMoveDir, boolean currentlyBlocking) {
        memory.put(KEY_GUARD_UNTIL, nowMs + holdMs);
        if (currentMoveDir == 0 && currentlyBlocking) {
            return Optional.empty();
        }
        return emitDecision(memory, nowMs, tuning.thinkIntervalMs(),
                inputDecision(0, true, false, tuning.delayMs()));
    }

    private static Optional<BotDecision> emitMoveIfNeeded(Map<String, Object> memory, long nowMs,
                                                          DifficultyTuning tuning, int desiredDir,
                                                          int currentMoveDir, boolean currentlyBlocking) {
        if (currentMoveDir == desiredDir && !currentlyBlocking) {
            return Optional.empty();
        }
        memory.remove(KEY_GUARD_UNTIL);
        return emitDecision(memory, nowMs, tuning.thinkIntervalMs(),
                inputDecision(desiredDir, false, false, tuning.delayMs()));
    }

    private static BotDecision inputDecision(int moveDir, boolean blocking, boolean charging, long delayMs) {
        ObjectNode p = MAPPER.createObjectNode();
        p.put("moveDir", moveDir);
        p.put("blocking", blocking);
        p.put("charging", charging);
        return new BotDecision("INPUT_STATE", p, delayMs);
    }

    private static int numInt(Map<String, Object> m, String key, int fallback) {
        Object v = m.get(key);
        return v instanceof Number n ? n.intValue() : fallback;
    }

    private static double numDouble(Map<String, Object> m, String key, double fallback) {
        Object v = m.get(key);
        return v instanceof Number n ? n.doubleValue() : fallback;
    }
}
