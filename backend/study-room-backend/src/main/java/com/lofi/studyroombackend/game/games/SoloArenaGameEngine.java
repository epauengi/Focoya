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
import com.lofi.studyroombackend.game.games.arena.FighterCatalog;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.ElementVfx;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.FighterSpec;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.SkillDelivery;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.SkillSpec;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Server-authoritative 20Hz real-time 2.5D side-view 1v1 fighting engine
 * built exclusively on Focoya's 24 fixed preset characters.
 */
@Component
public class SoloArenaGameEngine implements GameEngine {

    public static final double ARENA_MIN_X = -6.2;
    public static final double ARENA_MAX_X = 6.2;
    public static final double GROUND_Y = 0.0;
    public static final double GRAVITY = 0.068;
    public static final double BODY_HALF_WIDTH = 0.42;
    public static final double HURTBOX_HALF_HEIGHT = 1.08;
    public static final int MAX_ENERGY = 300;
    public static final int ULT_COST = 100;
    public static final int SUPER_ULT_THRESHOLD = 200;
    public static final int SUPER_ULT_COST = 200;
    public static final long ROUND_INTRO_MS = 1_600L;
    public static final long ROUND_KO_MS = 2_200L;
    public static final long SIM_TICK_MS = 50L;
    public static final int DEFAULT_ROUND_SECONDS = 60;
    public static final int DEFAULT_ROUNDS_TO_WIN = 2;
    private static final int MAX_EVENTS = 12;
    private static final int MAX_PROJECTILES = 16;
    private static final int COMBO_CHAIN_TICKS = 15; // 750ms
    private static final int COMBO_DECAY_TICKS = 30; // 1.5s
    private static final int INPUT_BUFFER_TICKS = 4; // 200ms
    private static final int PASSIVE_ENERGY_INTERVAL_TICKS = 2; // +10 energy/sec

    public static final class FighterState {
        final PlayerSlot slot;
        String fighterCode;
        boolean locked;
        double x;
        double y;
        double vx;
        double vy;
        int facing; // +1 right, -1 left
        int hp;
        int maxHp;
        int energy;
        int moveDir; // -1, 0, +1
        boolean blocking;
        boolean charging;
        String action = "IDLE"; // IDLE | DASH | ATTACK | SKILL_1 | SKILL_2 | ULTIMATE | STUN | KO
        String actionSkillSlot; // NORMAL | SKILL_1 | SKILL_2 | ULTIMATE
        int actionTicks;
        int actionTotalTicks;
        int actionSeq;
        int actionElapsedTicks;
        boolean actionHitApplied;
        boolean actionEmpowered;
        SkillSpec activeSkill;
        int comboStep; // 0, 1, 2, 3
        int comboChainWindowTicks;
        int comboCount;
        int comboDecayTicks;
        int stunTicks;
        int invulnTicks;
        int cd1Ms;
        int cd2Ms;
        int dashCdMs;
        String queuedAction;
        int queuedActionDir;
        int queuedActionTicks;

        FighterState(PlayerSlot slot, String fighterCode, double startX, int facing) {
            this.slot = slot;
            this.fighterCode = fighterCode;
            this.x = startX;
            this.facing = facing;
            applyFighterStats(FighterCatalog.getOrDefault(fighterCode));
        }

        void applyFighterStats(FighterSpec spec) {
            this.fighterCode = spec.code();
            this.maxHp = spec.maxHp();
            this.hp = spec.maxHp();
        }

        void resetForRound(double startX, int startFacing, boolean carryEnergy) {
            FighterSpec spec = FighterCatalog.getOrDefault(fighterCode);
            this.x = startX;
            this.y = GROUND_Y;
            this.vx = 0;
            this.vy = 0;
            this.facing = startFacing;
            this.maxHp = spec.maxHp();
            this.hp = spec.maxHp();
            this.energy = carryEnergy ? Math.min(MAX_ENERGY, Math.max(0, energy)) : 0;
            this.moveDir = 0;
            this.blocking = false;
            this.charging = false;
            this.action = "IDLE";
            this.actionSkillSlot = null;
            this.actionTicks = 0;
            this.actionTotalTicks = 0;
            this.actionElapsedTicks = 0;
            this.actionHitApplied = false;
            this.actionEmpowered = false;
            this.activeSkill = null;
            this.comboStep = 0;
            this.comboChainWindowTicks = 0;
            this.comboCount = 0;
            this.comboDecayTicks = 0;
            this.stunTicks = 0;
            this.invulnTicks = 0;
            this.cd1Ms = 0;
            this.cd2Ms = 0;
            this.dashCdMs = 0;
            this.queuedAction = null;
            this.queuedActionDir = 0;
            this.queuedActionTicks = 0;
        }
    }

    public static final class Projectile {
        final long id;
        final PlayerSlot owner;
        final ElementVfx vfx;
        final SkillDelivery delivery;
        final String accentHex;
        final String secondaryHex;
        double x;
        double y;
        final double vx;
        final double vy;
        final double radius;
        final int damage;
        final double knockbackX;
        final double knockbackY;
        final int energyGain;
        final int stunTicks;
        final boolean empowered;
        int ttlTicks;

        Projectile(long id, PlayerSlot owner, FighterSpec spec, SkillSpec skill,
                   double x, double y, double vx, double vy, double radius,
                   int damage, int ttlTicks, boolean empowered) {
            this.id = id;
            this.owner = owner;
            this.vfx = spec.vfx();
            this.delivery = skill.delivery();
            this.accentHex = spec.accentHex();
            this.secondaryHex = spec.secondaryHex();
            this.x = x;
            this.y = y;
            this.vx = vx;
            this.vy = vy;
            this.radius = radius;
            this.damage = damage;
            this.knockbackX = skill.knockbackX();
            this.knockbackY = skill.knockbackY();
            this.energyGain = skill.energyGain();
            this.stunTicks = skill.stunTicks();
            this.empowered = empowered;
            this.ttlTicks = ttlTicks;
        }
    }

    public record CombatEvent(
            long seq,
            String kind,
            String actor,
            String target,
            int value,
            double x,
            double y,
            String label,
            String colorHex
    ) {}

    public static final class SoloArenaState {
        String phase = "SELECT"; // SELECT | ROUND_INTRO | FIGHTING | ROUND_KO | FINISHED
        int round = 1;
        int roundsToWin = DEFAULT_ROUNDS_TO_WIN;
        int maxRounds = DEFAULT_ROUNDS_TO_WIN * 2 - 1;
        int roundSeconds = DEFAULT_ROUND_SECONDS;
        String stageKey = "autumn";
        int roundsP1;
        int roundsP2;
        String lastRoundWinner;
        String lastRoundReason;
        long tickToken = 1L;
        long simTick;
        long nextProjectileId = 1L;
        long nextEventSeq = 1L;
        long selectDeadlineEpochMs;
        long roundDeadlineEpochMs;
        final FighterState p1;
        final FighterState p2;
        final List<Projectile> projectiles = new ArrayList<>();
        final Deque<CombatEvent> events = new ArrayDeque<>(MAX_EVENTS);

        SoloArenaState(String stageKey, int roundsToWin, int roundSeconds, Instant now) {
            this.stageKey = stageKey;
            this.roundsToWin = roundsToWin;
            this.maxRounds = roundsToWin * 2 - 1;
            this.roundSeconds = roundSeconds;
            this.selectDeadlineEpochMs = 0L;
            this.p1 = new FighterState(PlayerSlot.P1, "skin_student", -3.2, 1);
            this.p2 = new FighterState(PlayerSlot.P2, "skin_doraemon", 3.2, -1);
        }

        FighterState fighter(PlayerSlot slot) {
            return slot == PlayerSlot.P1 ? p1 : p2;
        }

        FighterState opponent(PlayerSlot slot) {
            return slot == PlayerSlot.P1 ? p2 : p1;
        }

        void emit(String kind, PlayerSlot actor, PlayerSlot target, int value,
                  double x, double y, String label, String colorHex) {
            if (events.size() >= MAX_EVENTS) {
                events.removeFirst();
            }
            events.addLast(new CombatEvent(
                    nextEventSeq++,
                    kind,
                    actor == null ? null : actor.name(),
                    target == null ? null : target.name(),
                    value,
                    round2(x),
                    round2(y),
                    label,
                    colorHex
            ));
        }
    }

    @Override
    public GameType type() {
        return GameType.SOLO_ARENA;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.SOLO_ARENA,
                "Đấu Trường Đối Kháng 1v1",
                "Đối kháng",
                "Chọn 1 trong 24 nhân vật cố định, tung combo, kỹ năng và chiêu cuối 3 vạch năng lượng hạ K.O. đối thủ.",
                GameMode.SIMULTANEOUS,
                "2–4 phút",
                false,
                DEFAULT_ROUND_SECONDS,
                List.of(45, 60, 90),
                Map.of("stage", "autumn", "roundsToWin", DEFAULT_ROUNDS_TO_WIN),
                2,
                2
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        String stage = "autumn";
        int roundsToWin = DEFAULT_ROUNDS_TO_WIN;
        int turnSeconds = DEFAULT_ROUND_SECONDS;

        if (rawConfig != null) {
            Object rawStage = rawConfig.get("stage");
            if (rawStage instanceof String s && !s.isBlank()) {
                if (!FighterCatalog.isValidStageKey(s)) {
                    throw new IllegalArgumentException("Võ đài không hợp lệ.");
                }
                stage = s.trim();
            }
            Object rawRounds = rawConfig.get("roundsToWin");
            if (rawRounds instanceof Number n) {
                int val = n.intValue();
                if (val != 1 && val != 2) {
                    throw new IllegalArgumentException("Thể thức hiệp đấu chỉ hỗ trợ BO1 (1) hoặc BO3 (2).");
                }
                roundsToWin = val;
            }
            Object rawTurnSec = rawConfig.get("turnSeconds");
            if (rawTurnSec instanceof Number n) {
                int val = n.intValue();
                if (val == 45 || val == 60 || val == 90) {
                    turnSeconds = val;
                }
            }
        }
        Map<String, Object> normalized = new LinkedHashMap<>();
        normalized.put("stage", stage);
        normalized.put("roundsToWin", roundsToWin);
        normalized.put("turnSeconds", turnSeconds);
        return normalized;
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        Map<String, Object> norm = validateAndNormalizeConfig(config);
        String stage = (String) norm.get("stage");
        int roundsToWin = (Integer) norm.get("roundsToWin");
        int roundSeconds = (Integer) norm.get("turnSeconds");
        return new SoloArenaState(stage, roundsToWin, roundSeconds, now);
    }

    @Override
    public ScheduledTickRequest initialTick(Object rawState) {
        return null;
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        SoloArenaState state = (SoloArenaState) rawState;
        if (actor != PlayerSlot.P1 && actor != PlayerSlot.P2) {
            return ActionResult.rejected("INVALID_SLOT", "Vị trí đấu sĩ không hợp lệ.");
        }
        if ("FINISHED".equals(state.phase)) {
            return ActionResult.rejected("MATCH_FINISHED", "Trận đấu đã kết thúc.");
        }

        if ("SELECT".equals(state.phase)) {
            return handleSelectAction(state, actor, actionType, payload);
        }

        if (!"FIGHTING".equals(state.phase)) {
            return ActionResult.noop();
        }

        FighterState me = state.fighter(actor);
        if (me.hp <= 0 || "KO".equals(me.action)) {
            return ActionResult.noop();
        }

        return switch (actionType) {
            case "INPUT_STATE" -> handleInputState(me, payload);
            case "JUMP" -> handleJump(state, me, true);
            case "DASH" -> handleDash(state, me, payload, true);
            case "ATTACK" -> handleAttack(state, me, true);
            case "SKILL_NORMAL" -> handleNormalSkill(state, me);
            case "SKILL_1" -> handleSkill(state, me, "SKILL_1", true);
            case "SKILL_2" -> handleSkill(state, me, "SKILL_2", true);
            case "ULTIMATE" -> handleUltimate(state, me, true);
            default -> ActionResult.rejected("INVALID_ACTION", "Hành động chiến đấu không hợp lệ.");
        };
    }

    private ActionResult handleSelectAction(SoloArenaState state, PlayerSlot actor, String actionType, JsonNode payload) {
        FighterState me = state.fighter(actor);
        if ("SELECT_STAGE".equals(actionType)) {
            String stage = textField(payload, "stage");
            if (!FighterCatalog.isValidStageKey(stage)) {
                return ActionResult.rejected("INVALID_STAGE", "Võ đài không hợp lệ.");
            }
            state.stageKey = stage.trim();
            return ActionResult.ok(false);
        }

        if ("SELECT_FIGHTER".equals(actionType)) {
            if (me.locked) {
                return ActionResult.rejected("ALREADY_LOCKED", "Bạn đã khóa nhân vật.");
            }
            String code = textField(payload, "fighterCode");
            if (!FighterCatalog.isValidFighterCode(code)) {
                return ActionResult.rejected("INVALID_FIGHTER", "Chỉ được chọn 1 trong 24 nhân vật cố định của Focoya.");
            }
            me.applyFighterStats(FighterCatalog.getOrDefault(code));
            return ActionResult.ok(false);
        }

        if ("LOCK_FIGHTER".equals(actionType)) {
            if (me.locked) {
                return ActionResult.noop();
            }
            String code = textField(payload, "fighterCode");
            if (code != null && !code.isBlank()) {
                if (!FighterCatalog.isValidFighterCode(code)) {
                    return ActionResult.rejected("INVALID_FIGHTER", "Chỉ được chọn 1 trong 24 nhân vật cố định của Focoya.");
                }
                me.applyFighterStats(FighterCatalog.getOrDefault(code));
            }
            me.locked = true;
            state.emit("LOCK", actor, null, 0, me.x, 0, FighterCatalog.getOrDefault(me.fighterCode).name(),
                    FighterCatalog.getOrDefault(me.fighterCode).accentHex());
            if (state.p1.locked && state.p2.locked) {
                return beginRoundIntro(state, false);
            }
            return ActionResult.ok(false);
        }

        return ActionResult.rejected("INVALID_PHASE", "Đang ở màn chọn nhân vật.");
    }

    private ActionResult handleInputState(FighterState me, JsonNode payload) {
        int moveDir = 0;
        boolean blocking = false;
        if (payload != null && payload.isObject()) {
            if (payload.has("moveDir") && payload.get("moveDir").isNumber()) {
                int raw = payload.get("moveDir").intValue();
                moveDir = Integer.compare(raw, 0);
            }
            if (payload.has("blocking") && payload.get("blocking").isBoolean()) {
                blocking = payload.get("blocking").booleanValue();
            }
        }
        if (blocking) {
            moveDir = 0;
        }
        boolean changed = me.moveDir != moveDir || me.blocking != blocking || me.charging;
        me.moveDir = moveDir;
        me.blocking = blocking;
        me.charging = false;
        return changed ? ActionResult.ok(false) : ActionResult.noop();
    }

    private ActionResult handleJump(SoloArenaState state, FighterState me, boolean allowBuffer) {
        if (me.y > GROUND_Y + 0.02) {
            return ActionResult.noop();
        }
        if (me.stunTicks > 0 || !"IDLE".equals(me.action)) {
            if (allowBuffer) {
                bufferAction(me, "JUMP", 0);
            }
            return ActionResult.noop();
        }
        FighterSpec spec = FighterCatalog.getOrDefault(me.fighterCode);
        me.vy = spec.jumpForce();
        me.blocking = false;
        me.charging = false;
        state.emit("JUMP", me.slot, null, 0, me.x, me.y, null, spec.accentHex());
        return ActionResult.ok(false);
    }

    private ActionResult handleDash(SoloArenaState state, FighterState me, JsonNode payload, boolean allowBuffer) {
        int requestedDir = 0;
        if (payload != null && payload.has("dir") && payload.get("dir").isNumber()) {
            int raw = payload.get("dir").intValue();
            if (raw != 0) {
                requestedDir = raw > 0 ? 1 : -1;
            }
        }
        return executeDash(state, me, requestedDir, allowBuffer);
    }

    private ActionResult executeDash(SoloArenaState state, FighterState me, int requestedDir, boolean allowBuffer) {
        if (me.dashCdMs > 0) {
            return ActionResult.noop();
        }
        if (me.stunTicks > 0) {
            if (allowBuffer) {
                bufferAction(me, "DASH", requestedDir);
            }
            return ActionResult.noop();
        }
        if (!"IDLE".equals(me.action) && !canCancelRecovery(me)) {
            if (allowBuffer) {
                bufferAction(me, "DASH", requestedDir);
            }
            return ActionResult.noop();
        }
        int dir = requestedDir != 0 ? requestedDir : (me.moveDir != 0 ? me.moveDir : me.facing);
        FighterSpec spec = FighterCatalog.getOrDefault(me.fighterCode);
        me.facing = dir;
        me.vx = dir * 0.68;
        me.action = "DASH";
        me.actionSkillSlot = null;
        me.activeSkill = null;
        me.actionTicks = 5;
        me.actionTotalTicks = 5;
        me.actionSeq++;
        me.actionElapsedTicks = 0;
        me.actionHitApplied = false;
        me.actionEmpowered = false;
        me.invulnTicks = Math.max(me.invulnTicks, 5);
        me.blocking = false;
        me.charging = false;
        me.dashCdMs = 1800;
        clearBuffer(me);
        state.emit("DASH", me.slot, null, 0, me.x, me.y + 0.5, "LƯỚT!", spec.accentHex());
        return ActionResult.ok(false);
    }

    private ActionResult handleAttack(SoloArenaState state, FighterState me, boolean allowBuffer) {
        if (!canStartCombatAction(me)) {
            if (allowBuffer) {
                bufferAction(me, "ATTACK", 0);
            }
            return ActionResult.noop();
        }
        FighterSpec spec = FighterCatalog.getOrDefault(me.fighterCode);
        FighterState opp = state.opponent(me.slot);
        me.facing = opp.x >= me.x ? 1 : -1;
        me.comboStep = me.comboChainWindowTicks > 0 ? (me.comboStep % 3) + 1 : 1;
        me.comboChainWindowTicks = COMBO_CHAIN_TICKS;
        startSkillState(me, "ATTACK", "NORMAL", spec.normalCombo(), false);
        clearBuffer(me);
        me.vx = me.facing * (me.comboStep == 3 ? 0.24 : 0.14);
        return ActionResult.ok(false);
    }

    private ActionResult handleSkill(SoloArenaState state, FighterState me, String slotKey, boolean allowBuffer) {
        boolean isSkill1 = "SKILL_1".equals(slotKey);
        if ((isSkill1 && me.cd1Ms > 0) || (!isSkill1 && me.cd2Ms > 0)) {
            return ActionResult.noop();
        }
        if (!canStartCombatAction(me) && !canCancelRecovery(me)) {
            if (allowBuffer) {
                bufferAction(me, slotKey, 0);
            }
            return ActionResult.noop();
        }
        FighterSpec spec = FighterCatalog.getOrDefault(me.fighterCode);
        FighterState opp = state.opponent(me.slot);
        me.facing = opp.x >= me.x ? 1 : -1;
        SkillSpec skill = isSkill1 ? spec.skill1() : spec.skill2();
        if (isSkill1) {
            me.cd1Ms = skill.cooldownMs();
        } else {
            me.cd2Ms = skill.cooldownMs();
        }
        startSkillState(me, slotKey, slotKey, skill, false);
        clearBuffer(me);
        state.emit("SKILL_CAST", me.slot, null, 0, me.x, me.y + 1.1, skill.name(), spec.accentHex());
        return ActionResult.ok(false);
    }

    private ActionResult handleUltimate(SoloArenaState state, FighterState me, boolean allowBuffer) {
        if (me.energy < ULT_COST) {
            return ActionResult.noop();
        }
        if (!canStartCombatAction(me) && !canCancelRecovery(me)) {
            if (allowBuffer) {
                bufferAction(me, "ULTIMATE", 0);
            }
            return ActionResult.noop();
        }
        boolean empowered = me.energy >= SUPER_ULT_THRESHOLD;
        int cost = empowered ? SUPER_ULT_COST : ULT_COST;
        me.energy = Math.max(0, me.energy - cost);

        FighterSpec spec = FighterCatalog.getOrDefault(me.fighterCode);
        FighterState opp = state.opponent(me.slot);
        me.facing = opp.x >= me.x ? 1 : -1;
        me.invulnTicks = Math.max(me.invulnTicks, 8);
        startSkillState(me, "ULTIMATE", "ULTIMATE", spec.ultimate(), empowered);
        clearBuffer(me);
        state.emit("ULTIMATE_CAST", me.slot, null, empowered ? 2 : 1,
                me.x, me.y + 1.2, spec.ultimate().name(), spec.accentHex());
        return ActionResult.ok(false);
    }

    private static boolean canStartCombatAction(FighterState me) {
        return me.stunTicks <= 0 && "IDLE".equals(me.action);
    }

    private static boolean canCancelRecovery(FighterState me) {
        return me.stunTicks <= 0 && "ATTACK".equals(me.action) && me.actionHitApplied;
    }

    private static void bufferAction(FighterState me, String action, int dir) {
        me.queuedAction = action;
        me.queuedActionDir = dir;
        me.queuedActionTicks = INPUT_BUFFER_TICKS;
    }

    private static void clearBuffer(FighterState me) {
        me.queuedAction = null;
        me.queuedActionDir = 0;
        me.queuedActionTicks = 0;
    }

    private void tryConsumeBufferedAction(SoloArenaState state, FighterState me) {
        if (me.queuedAction == null || me.stunTicks > 0 || !"IDLE".equals(me.action)) {
            return;
        }
        String queued = me.queuedAction;
        int dir = me.queuedActionDir;
        clearBuffer(me);
        switch (queued) {
            case "ATTACK" -> handleAttack(state, me, false);
            case "SKILL_NORMAL" -> handleNormalSkill(state, me);
            case "SKILL_1" -> handleSkill(state, me, "SKILL_1", false);
            case "SKILL_2" -> handleSkill(state, me, "SKILL_2", false);
            case "ULTIMATE" -> handleUltimate(state, me, false);
            case "DASH" -> executeDash(state, me, dir, false);
            case "JUMP" -> handleJump(state, me, false);
            default -> {}
        }
    }

    private ActionResult handleNormalSkill(SoloArenaState state, FighterState me) {
        if (me.cd1Ms <= 0) {
            return handleSkill(state, me, "SKILL_1", true);
        }
        if (me.cd2Ms <= 0) {
            return handleSkill(state, me, "SKILL_2", true);
        }
        return ActionResult.noop();
    }

    private static void startSkillState(FighterState me, String actionName, String skillSlot,
                                        SkillSpec skill, boolean empowered) {
        me.blocking = false;
        me.charging = false;
        me.action = actionName;
        me.actionSkillSlot = skillSlot;
        me.activeSkill = skill;
        me.actionTicks = Math.max(3, skill.startupTicks() + skill.activeTicks() + skill.recoveryTicks());
        me.actionTotalTicks = me.actionTicks;
        me.actionSeq++;
        me.actionElapsedTicks = 0;
        me.actionHitApplied = false;
        me.actionEmpowered = empowered;
    }

    @Override
    public ActionResult onScheduledTick(Object rawState, String tickType, long token, Instant now) {
        SoloArenaState state = (SoloArenaState) rawState;
        if (state.tickToken != token || "FINISHED".equals(state.phase)) {
            return ActionResult.noop();
        }

        if ("START_FIGHT".equals(tickType) && "ROUND_INTRO".equals(state.phase)) {
            state.phase = "FIGHTING";
            state.roundDeadlineEpochMs = now.toEpochMilli() + state.roundSeconds * 1000L;
            state.emit("ROUND_GO", null, null, state.round, 0, 1.5, "CHIẾN!", "#fbbf24");
            state.tickToken++;
            return ActionResult.ok(false, new ScheduledTickRequest("SIM_TICK", SIM_TICK_MS, state.tickToken));
        }

        if ("NEXT_ROUND".equals(tickType) && "ROUND_KO".equals(state.phase)) {
            state.round++;
            return beginRoundIntro(state, true);
        }

        if ("SIM_TICK".equals(tickType) && "FIGHTING".equals(state.phase)) {
            return stepSimulation(state, now);
        }

        return ActionResult.noop();
    }

    private ActionResult beginRoundIntro(SoloArenaState state, boolean carryEnergy) {
        state.phase = "ROUND_INTRO";
        state.projectiles.clear();
        state.p1.resetForRound(-3.2, 1, carryEnergy);
        state.p2.resetForRound(3.2, -1, carryEnergy);
        state.lastRoundWinner = null;
        state.lastRoundReason = null;
        state.emit("ROUND_INTRO", null, null, state.round, 0, 1.5, "HIỆP " + state.round, "#f8fafc");
        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("START_FIGHT", ROUND_INTRO_MS, state.tickToken));
    }

    private ActionResult stepSimulation(SoloArenaState state, Instant now) {
        state.simTick++;

        tickFighter(state, state.p1, state.p2);
        tickFighter(state, state.p2, state.p1);
        separateFighters(state.p1, state.p2);
        clampToArena(state.p1);
        clampToArena(state.p2);
        updateProjectiles(state);

        // Check KO first
        if (state.p1.hp <= 0 || state.p2.hp <= 0) {
            PlayerSlot winner;
            if (state.p1.hp <= 0 && state.p2.hp <= 0) {
                winner = null;
            } else {
                winner = state.p1.hp <= 0 ? PlayerSlot.P2 : PlayerSlot.P1;
            }
            if (state.p1.hp <= 0) {
                state.p1.action = "KO";
            }
            if (state.p2.hp <= 0) {
                state.p2.action = "KO";
            }
            return concludeRound(state, winner, "KO");
        }

        // Check round timer expiration
        if (now.toEpochMilli() >= state.roundDeadlineEpochMs) {
            double r1 = (double) state.p1.hp / Math.max(1, state.p1.maxHp);
            double r2 = (double) state.p2.hp / Math.max(1, state.p2.maxHp);
            PlayerSlot winner = Math.abs(r1 - r2) < 0.001 ? null : (r1 > r2 ? PlayerSlot.P1 : PlayerSlot.P2);
            return concludeRound(state, winner, "TIME_UP");
        }

        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("SIM_TICK", SIM_TICK_MS, state.tickToken));
    }

    private void tickFighter(SoloArenaState state, FighterState f, FighterState opp) {
        FighterSpec spec = FighterCatalog.getOrDefault(f.fighterCode);

        f.cd1Ms = Math.max(0, f.cd1Ms - (int) SIM_TICK_MS);
        f.cd2Ms = Math.max(0, f.cd2Ms - (int) SIM_TICK_MS);
        f.dashCdMs = Math.max(0, f.dashCdMs - (int) SIM_TICK_MS);
        if (f.invulnTicks > 0) f.invulnTicks--;
        if (f.hp > 0 && state.simTick % PASSIVE_ENERGY_INTERVAL_TICKS == 0) {
            f.energy = Math.min(MAX_ENERGY, f.energy + 1);
        }
        if (f.queuedActionTicks > 0) {
            f.queuedActionTicks--;
            if (f.queuedActionTicks == 0) {
                clearBuffer(f);
            }
        }
        if (f.comboChainWindowTicks > 0) {
            f.comboChainWindowTicks--;
            if (f.comboChainWindowTicks == 0) f.comboStep = 0;
        }
        if (f.comboDecayTicks > 0) {
            f.comboDecayTicks--;
            if (f.comboDecayTicks == 0) f.comboCount = 0;
        }

        if (f.stunTicks > 0) {
            f.stunTicks--;
            f.action = "STUN";
            f.activeSkill = null;
            f.actionSkillSlot = null;
            f.actionTicks = 0;
            f.charging = false;
            f.blocking = false;
            if (f.stunTicks == 0) {
                f.action = "IDLE";
                f.actionTotalTicks = 0;
                tryConsumeBufferedAction(state, f);
            }
        } else if (!"IDLE".equals(f.action) && !"KO".equals(f.action)) {
            f.actionElapsedTicks++;
            if (f.activeSkill != null) {
                SkillSpec skill = f.activeSkill;
                if (skill.delivery() == SkillDelivery.DASH_STRIKE
                        && f.actionElapsedTicks >= skill.startupTicks()
                        && f.actionElapsedTicks <= skill.startupTicks() + skill.activeTicks()) {
                    f.vx = f.facing * skill.speed();
                }
                if (!f.actionHitApplied && f.actionElapsedTicks >= skill.startupTicks()) {
                    f.actionHitApplied = true;
                    executeSkillHit(state, f, opp, spec, skill);
                }
            }
            f.actionTicks--;
            if (f.actionTicks <= 0) {
                f.action = "IDLE";
                f.actionTotalTicks = 0;
                f.activeSkill = null;
                f.actionSkillSlot = null;
                f.actionEmpowered = false;
                tryConsumeBufferedAction(state, f);
            }
        } else {
            tryConsumeBufferedAction(state, f);
            // Free movement / guard
            if ("IDLE".equals(f.action)) {
                if (f.moveDir != 0) {
                    f.vx = f.moveDir * spec.moveSpeed();
                    f.facing = f.moveDir;
                } else {
                    f.vx *= 0.65;
                    if (Math.abs(f.vx) < 0.01) f.vx = 0;
                    // Auto-face opponent when standing idle
                    if (Math.abs(opp.x - f.x) > 0.15) {
                        f.facing = opp.x >= f.x ? 1 : -1;
                    }
                }
            }
        }

        // Apply velocity + damping for airborne / dash / stun
        f.x += f.vx;
        if (!"IDLE".equals(f.action) && !"DASH".equals(f.action)) {
            f.vx *= 0.78;
        } else if ("DASH".equals(f.action)) {
            f.vx *= 0.90;
        }

        // Gravity & ground clamp
        if (f.y > GROUND_Y || f.vy > 0) {
            f.y += f.vy;
            f.vy -= GRAVITY;
            if (f.y <= GROUND_Y) {
                f.y = GROUND_Y;
                f.vy = 0;
            }
        }
    }

    private void executeSkillHit(SoloArenaState state, FighterState attacker, FighterState defender,
                                 FighterSpec spec, SkillSpec skill) {
        double empMul = attacker.actionEmpowered ? 1.25 : 1.0;
        double comboMul = "NORMAL".equals(attacker.actionSkillSlot) && attacker.comboStep == 3 ? 1.35 : 1.0;
        int rawDmg = (int) Math.round(skill.damage() * spec.attackScale() * empMul * comboMul);
        double reachBonus = attacker.actionEmpowered ? 1.25 : 1.0;

        switch (skill.delivery()) {
            case HEAL_SHOCKWAVE -> {
                int healed = Math.min(attacker.maxHp - attacker.hp, skill.healAmount());
                attacker.hp += Math.max(0, healed);
                state.emit("HEAL", attacker.slot, attacker.slot, healed, attacker.x, attacker.y + 1.5,
                        "+" + healed + " HP", "#34d399");
                if (Math.abs(defender.x - attacker.x) <= skill.range() * reachBonus
                        && Math.abs(defender.y - attacker.y) <= HURTBOX_HALF_HEIGHT + 0.6) {
                    applyDamage(state, attacker, defender, rawDmg, skill.knockbackX(), skill.knockbackY(),
                            skill.energyGain(), skill.stunTicks(), spec.accentHex(), skill.name());
                }
            }
            case MELEE_STRIKE, DASH_STRIKE -> {
                double dx = (defender.x - attacker.x) * attacker.facing;
                double dy = Math.abs(defender.y - attacker.y);
                if (dx >= -0.45 && dx <= skill.range() * reachBonus && dy <= HURTBOX_HALF_HEIGHT + 0.45) {
                    applyDamage(state, attacker, defender, rawDmg,
                            skill.knockbackX() * (comboMul > 1 ? 1.25 : 1.0),
                            skill.knockbackY() * (comboMul > 1 ? 1.4 : 1.0),
                            skill.energyGain(), skill.stunTicks(), spec.accentHex(), skill.name());
                } else {
                    state.emit("SWING", attacker.slot, null, 0,
                            attacker.x + attacker.facing * 0.9, attacker.y + 0.9, null, spec.accentHex());
                }
            }
            case AOE_BURST -> {
                state.emit("AOE_FX", attacker.slot, null, attacker.actionEmpowered ? 2 : 1,
                        attacker.x, attacker.y + 0.6, skill.name(), spec.accentHex());
                if (Math.abs(defender.x - attacker.x) <= skill.range() * reachBonus
                        && Math.abs(defender.y - attacker.y) <= HURTBOX_HALF_HEIGHT + skill.hitboxWidth() * 0.6) {
                    applyDamage(state, attacker, defender, rawDmg, skill.knockbackX(), skill.knockbackY(),
                            skill.energyGain(), skill.stunTicks(), spec.accentHex(), skill.name());
                }
            }
            case BEAM -> {
                double endX = attacker.x + attacker.facing * skill.range() * reachBonus;
                state.emit("BEAM_FX", attacker.slot, null, attacker.actionEmpowered ? 2 : 1,
                        (attacker.x + endX) * 0.5, attacker.y + 1.0, skill.name(), spec.accentHex());
                double dx = (defender.x - attacker.x) * attacker.facing;
                if (dx >= -0.2 && dx <= skill.range() * reachBonus
                        && Math.abs(defender.y - attacker.y) <= skill.hitboxWidth() + 0.9) {
                    applyDamage(state, attacker, defender, rawDmg, skill.knockbackX(), skill.knockbackY(),
                            skill.energyGain(), skill.stunTicks(), spec.accentHex(), skill.name());
                }
            }
            case METEOR -> {
                double strikeX = clamp(defender.x, ARENA_MIN_X + 0.6, ARENA_MAX_X - 0.6);
                state.emit("METEOR_FX", attacker.slot, null, attacker.actionEmpowered ? 2 : 1,
                        strikeX, GROUND_Y + 0.5, skill.name(), spec.accentHex());
                if (Math.abs(defender.x - strikeX) <= skill.hitboxWidth() * reachBonus + 0.45) {
                    applyDamage(state, attacker, defender, rawDmg, skill.knockbackX(), skill.knockbackY(),
                            skill.energyGain(), skill.stunTicks(), spec.accentHex(), skill.name());
                }
            }
            case PROJECTILE -> spawnProjectile(state, attacker, spec, skill, rawDmg, 0.0, 0.95);
            case MULTI_SHOT -> {
                spawnProjectile(state, attacker, spec, skill, rawDmg, 0.0, 1.05);
                spawnProjectile(state, attacker, spec, skill, rawDmg, 0.04, 0.72);
                spawnProjectile(state, attacker, spec, skill, rawDmg, -0.02, 1.38);
            }
        }
    }

    private static void spawnProjectile(SoloArenaState state, FighterState attacker, FighterSpec spec,
                                        SkillSpec skill, int rawDmg, double vy, double offsetY) {
        if (state.projectiles.size() >= MAX_PROJECTILES) {
            state.projectiles.remove(0);
        }
        double startX = attacker.x + attacker.facing * 0.75;
        double startY = Math.max(0.45, attacker.y + offsetY);
        int ttl = Math.max(8, (int) Math.ceil(skill.range() / Math.max(0.2, skill.speed())));
        state.projectiles.add(new Projectile(
                state.nextProjectileId++,
                attacker.slot,
                spec,
                skill,
                startX,
                startY,
                attacker.facing * skill.speed(),
                vy,
                skill.hitboxWidth() * (attacker.actionEmpowered ? 1.25 : 1.0),
                rawDmg,
                ttl,
                attacker.actionEmpowered
        ));
    }

    private void updateProjectiles(SoloArenaState state) {
        var it = state.projectiles.iterator();
        while (it.hasNext()) {
            Projectile p = it.next();
            p.x += p.vx;
            p.y += p.vy;
            p.ttlTicks--;

            FighterState target = state.opponent(p.owner);
            FighterState attacker = state.fighter(p.owner);
            boolean targetCrouching = target.blocking && target.y <= GROUND_Y + 0.04 && "IDLE".equals(target.action);
            double targetCenterY = targetCrouching ? target.y + 0.48 : target.y + 0.88;
            double maxDy = targetCrouching ? p.radius + 0.45 : p.radius + 0.85;
            double dx = Math.abs(p.x - target.x);
            double dy = Math.abs(p.y - targetCenterY);
            if (dx <= p.radius + BODY_HALF_WIDTH && dy <= maxDy) {
                applyDamage(state, attacker, target, p.damage, p.knockbackX, p.knockbackY,
                        p.energyGain, p.stunTicks, p.accentHex, null);
                it.remove();
                continue;
            }
            if (p.ttlTicks <= 0 || p.x < ARENA_MIN_X - 0.8 || p.x > ARENA_MAX_X + 0.8 || p.y < -0.2) {
                it.remove();
            }
        }
    }

    private static void applyDamage(SoloArenaState state, FighterState attacker, FighterState defender,
                                    int baseDamage, double knockbackX, double knockbackY,
                                    int energyGain, int stunTicks, String colorHex, String skillLabel) {
        if (defender.invulnTicks > 0) {
            state.emit("DODGE", defender.slot, attacker.slot, 0,
                    defender.x, defender.y + 1.35, "NÉ!", "#94a3b8");
            return;
        }

        int pushDir = defender.x >= attacker.x ? 1 : -1;
        boolean attackingFromFront = (attacker.x - defender.x) * defender.facing >= -0.35;
        boolean guarded = defender.blocking && defender.y <= GROUND_Y + 0.04
                && "IDLE".equals(defender.action) && attackingFromFront;

        if (guarded) {
            int chipDmg = Math.max(4, (int) Math.round(baseDamage * 0.30));
            defender.hp = Math.max(0, defender.hp - chipDmg);
            defender.vx = pushDir * knockbackX * 0.42;
            defender.energy = Math.min(MAX_ENERGY, defender.energy + 8);
            attacker.energy = Math.min(MAX_ENERGY, attacker.energy + Math.max(4, energyGain / 2));
            state.emit("BLOCK", attacker.slot, defender.slot, chipDmg,
                    defender.x, defender.y + 1.15, "ĐỠ -" + chipDmg, "#38bdf8");
            return;
        }

        attacker.comboCount++;
        attacker.comboDecayTicks = COMBO_DECAY_TICKS;
        double comboScale = 1.0 + Math.min(attacker.comboCount * 0.04, 0.20);
        int finalDmg = Math.max(6, (int) Math.round(baseDamage * comboScale));
        defender.hp = Math.max(0, defender.hp - finalDmg);
        defender.vx = pushDir * knockbackX;
        if (knockbackY > 0.05) {
            defender.vy = Math.max(defender.vy, knockbackY);
        }
        if (defender.invulnTicks == 0) {
            defender.stunTicks = Math.max(defender.stunTicks, stunTicks);
            defender.action = "STUN";
            defender.activeSkill = null;
            defender.actionSkillSlot = null;
            defender.actionTicks = 0;
            defender.actionTotalTicks = defender.stunTicks;
            defender.actionSeq++;
        }
        attacker.energy = Math.min(MAX_ENERGY, attacker.energy + energyGain);
        defender.energy = Math.min(MAX_ENERGY, defender.energy + 12);

        String kind = finalDmg >= 140 ? "CRIT_HIT" : (finalDmg >= 75 ? "HEAVY_HIT" : "HIT");
        String label = skillLabel != null && finalDmg >= 140 ? "-" + finalDmg + "!" : "-" + finalDmg;
        state.emit(kind, attacker.slot, defender.slot, finalDmg,
                defender.x, defender.y + 1.25, label, colorHex);
    }

    private static void separateFighters(FighterState p1, FighterState p2) {
        double dx = p2.x - p1.x;
        double dy = Math.abs(p2.y - p1.y);
        double minDist = BODY_HALF_WIDTH * 1.8;
        if (Math.abs(dx) < minDist && dy < 0.95) {
            double overlap = (minDist - Math.abs(dx)) * 0.5;
            double dir = dx >= 0 ? 1.0 : -1.0;
            p1.x -= dir * overlap;
            p2.x += dir * overlap;
        }
    }

    private static void clampToArena(FighterState f) {
        f.x = clamp(f.x, ARENA_MIN_X, ARENA_MAX_X);
    }

    private ActionResult concludeRound(SoloArenaState state, PlayerSlot winner, String reason) {
        state.lastRoundWinner = winner == null ? null : winner.name();
        state.lastRoundReason = reason;
        if (winner == PlayerSlot.P1) {
            state.roundsP1++;
        } else if (winner == PlayerSlot.P2) {
            state.roundsP2++;
        }
        state.projectiles.clear();
        state.emit("KO".equals(reason) ? "ROUND_KO" : "ROUND_TIME_UP",
                winner, null, state.round, 0, 1.5,
                "KO".equals(reason) ? "K.O.!" : "HẾT GIỜ!", "#f43f5e");

        if (state.roundsP1 >= state.roundsToWin || state.roundsP2 >= state.roundsToWin) {
            state.phase = "FINISHED";
            state.tickToken++;
            PlayerSlot matchWinner = state.roundsP1 > state.roundsP2 ? PlayerSlot.P1 : PlayerSlot.P2;
            GameWinReason winReason = "KO".equals(reason) ? GameWinReason.KO : GameWinReason.SCORE_HIGHER;
            return ActionResult.finished(matchWinner, winReason);
        }

        state.phase = "ROUND_KO";
        state.tickToken++;
        return ActionResult.ok(false, new ScheduledTickRequest("NEXT_ROUND", ROUND_KO_MS, state.tickToken));
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        return ActionResult.noop();
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        SoloArenaState state = (SoloArenaState) rawState;
        long nowMs = System.currentTimeMillis();
        long roundRemainingMs = "FIGHTING".equals(state.phase)
                ? Math.max(0L, state.roundDeadlineEpochMs - nowMs)
                : ("ROUND_INTRO".equals(state.phase) ? state.roundSeconds * 1000L : 0L);

        Map<String, Object> fightersMap = new LinkedHashMap<>();
        fightersMap.put("P1", fighterView(state.p1));
        fightersMap.put("P2", fighterView(state.p2));

        List<Map<String, Object>> projViews = new ArrayList<>(state.projectiles.size());
        for (Projectile p : state.projectiles) {
            Map<String, Object> pv = new HashMap<>();
            pv.put("id", p.id);
            pv.put("owner", p.owner.name());
            pv.put("vfx", p.vfx.name());
            pv.put("accentHex", p.accentHex);
            pv.put("secondaryHex", p.secondaryHex);
            pv.put("x", round2(p.x));
            pv.put("y", round2(p.y));
            pv.put("vx", round2(p.vx));
            pv.put("vy", round2(p.vy));
            pv.put("radius", round2(p.radius));
            pv.put("empowered", p.empowered);
            projViews.add(pv);
        }

        List<Map<String, Object>> eventViews = new ArrayList<>(state.events.size());
        for (CombatEvent ev : state.events) {
            Map<String, Object> em = new HashMap<>();
            em.put("seq", ev.seq());
            em.put("kind", ev.kind());
            em.put("actor", ev.actor());
            em.put("target", ev.target());
            em.put("value", ev.value());
            em.put("x", ev.x());
            em.put("y", ev.y());
            em.put("label", ev.label());
            em.put("colorHex", ev.colorHex());
            eventViews.add(em);
        }

        Map<String, Object> view = new LinkedHashMap<>();
        view.put("phase", state.phase);
        view.put("round", state.round);
        view.put("maxRounds", state.maxRounds);
        view.put("roundsToWin", state.roundsToWin);
        view.put("roundsP1", state.roundsP1);
        view.put("roundsP2", state.roundsP2);
        view.put("stage", state.stageKey);
        view.put("roundSeconds", state.roundSeconds);
        view.put("roundRemainingMs", roundRemainingMs);
        view.put("selectDeadlineEpochMs", state.selectDeadlineEpochMs);
        view.put("lastRoundWinner", state.lastRoundWinner);
        view.put("lastRoundReason", state.lastRoundReason);
        view.put("tick", state.simTick);
        view.put("fighters", fightersMap);
        view.put("projectiles", projViews);
        view.put("events", eventViews);
        return view;
    }

    private static Map<String, Object> fighterView(FighterState f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("fighterCode", f.fighterCode);
        m.put("locked", f.locked);
        m.put("x", round2(f.x));
        m.put("y", round2(f.y));
        m.put("vx", round2(f.vx));
        m.put("vy", round2(f.vy));
        m.put("facing", f.facing);
        m.put("hp", f.hp);
        m.put("maxHp", f.maxHp);
        m.put("energy", f.energy);
        m.put("maxEnergy", MAX_ENERGY);
        m.put("action", f.action);
        m.put("actionSkillSlot", f.actionSkillSlot);
        m.put("actionTicks", f.actionTicks);
        m.put("actionTotalTicks", f.actionTotalTicks);
        m.put("actionElapsedTicks", f.actionElapsedTicks);
        m.put("actionSeq", f.actionSeq);
        m.put("comboStep", f.comboStep);
        m.put("comboCount", f.comboCount);
        m.put("stunTicks", f.stunTicks);
        m.put("invulnTicks", f.invulnTicks);
        m.put("blocking", f.blocking);
        m.put("crouching", f.blocking && f.y <= GROUND_Y + 0.04);
        m.put("charging", f.charging);
        m.put("moveDir", f.moveDir);
        m.put("canCancel", canCancelRecovery(f));
        m.put("cd1Ms", f.cd1Ms);
        m.put("cd2Ms", f.cd2Ms);
        m.put("dashCdMs", f.dashCdMs);
        return m;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return null;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        return null;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        SoloArenaState state = (SoloArenaState) rawState;
        return new int[]{state.roundsP1, state.roundsP2};
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static String textField(JsonNode payload, String key) {
        if (payload == null || !payload.has(key) || !payload.get(key).isTextual()) {
            return null;
        }
        return payload.get(key).asText();
    }
}
