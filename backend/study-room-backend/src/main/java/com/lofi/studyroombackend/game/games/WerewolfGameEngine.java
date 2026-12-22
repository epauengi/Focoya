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
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.random.RandomGenerator;

/**
 * Authoritative 4-to-6 player Werewolf / Ma Sói 3D engine with strict hidden-state projection.
 * Phase FSM and role resolution pattern adapted from JamesCraster/OpenWerewolf (Apache-2.0).
 * Uses GameMode.SIMULTANEOUS so bots participate simultaneously during NIGHT, DAY_DISCUSS, and DAY_VOTE.
 */
@Component
public class WerewolfGameEngine implements GameEngine {
    public static final int DEFAULT_MAX_PLAYERS = 6;
    public static final long NIGHT_DURATION_MS = 22_000L;
    public static final long DAWN_DURATION_MS = 3_200L;
    public static final long DISCUSS_DURATION_MS = 24_000L;
    public static final long VOTE_DURATION_MS = 20_000L;
    public static final long HUNTER_DURATION_MS = 15_000L;
    private static final int MAX_LOGS = 18;
    private static final int MAX_SPEECH = 16;
    private static final int MAX_SPEECH_CHARS = 120;
    private static final Set<Integer> ALLOWED_MAX_PLAYERS = Set.of(4, 5, 6);

    public enum Role {
        WOLF("Ma Sói"),
        SEER("Tiên Tri"),
        GUARD("Bảo Vệ"),
        HUNTER("Thợ Săn"),
        VILLAGER("Dân Làng");

        private final String label;

        Role(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }
    }

    public enum Phase {
        NIGHT,
        DAWN,
        HUNTER_SHOT,
        DAY_DISCUSS,
        DAY_VOTE,
        FINISHED
    }

    public static final class SpeechEntry {
        final long seq;
        final PlayerSlot slot;
        final String text;
        final long atEpochMs;

        SpeechEntry(long seq, PlayerSlot slot, String text, long atEpochMs) {
            this.seq = seq;
            this.slot = slot;
            this.text = text;
            this.atEpochMs = atEpochMs;
        }

        Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("seq", seq);
            m.put("slot", slot.name());
            m.put("text", text);
            m.put("at", atEpochMs);
            return m;
        }
    }

    public static final class WerewolfState {
        final List<PlayerSlot> players;
        final EnumMap<PlayerSlot, Role> roles = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, Boolean> alive = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, String> seerResults = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, String> nightSubmitted = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, PlayerSlot> wolfVotes = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, String> dayVotes = new EnumMap<>(PlayerSlot.class);
        final Set<PlayerSlot> discussReady = new HashSet<>();

        Phase phase = Phase.NIGHT;
        int round = 1;
        long phaseDeadlineEpochMs;
        long tickToken;
        long speechSeq;

        PlayerSlot seerTargetTonight;
        PlayerSlot guardTargetTonight;
        PlayerSlot lastGuardTarget;
        PlayerSlot lastNightKilled;
        PlayerSlot lastExecuted;
        PlayerSlot hunterSlot;
        Phase nextPhaseAfterHunter = Phase.DAY_DISCUSS;
        String winnerFaction;
        PlayerSlot winner;
        GameWinReason winReason;

        final Deque<String> logs = new ArrayDeque<>(MAX_LOGS);
        final Deque<SpeechEntry> speeches = new ArrayDeque<>(MAX_SPEECH);

        WerewolfState(List<PlayerSlot> players, Map<PlayerSlot, Role> assignedRoles, Instant now) {
            this.players = List.copyOf(players);
            for (PlayerSlot slot : this.players) {
                this.roles.put(slot, assignedRoles.getOrDefault(slot, Role.VILLAGER));
                this.alive.put(slot, true);
            }
            this.phaseDeadlineEpochMs = now.toEpochMilli() + NIGHT_DURATION_MS;
            addLog("Đêm thứ 1 buông xuống. Sói, Tiên Tri và Bảo Vệ hãy chọn mục tiêu!");
        }

        void addLog(String msg) {
            if (logs.size() >= MAX_LOGS) logs.removeFirst();
            logs.addLast(msg);
        }

        void addSpeech(PlayerSlot slot, String text, Instant now) {
            String trimmed = text == null ? "" : text.trim();
            if (trimmed.isEmpty()) return;
            if (trimmed.length() > MAX_SPEECH_CHARS) {
                trimmed = trimmed.substring(0, MAX_SPEECH_CHARS);
            }
            if (speeches.size() >= MAX_SPEECH) speeches.removeFirst();
            speeches.addLast(new SpeechEntry(++speechSeq, slot, trimmed, now.toEpochMilli()));
        }

        List<PlayerSlot> aliveSlots() {
            List<PlayerSlot> out = new ArrayList<>();
            for (PlayerSlot s : players) {
                if (Boolean.TRUE.equals(alive.get(s))) out.add(s);
            }
            return out;
        }

        boolean isAlive(PlayerSlot slot) {
            return slot != null && Boolean.TRUE.equals(alive.get(slot));
        }

        Role roleOf(PlayerSlot slot) {
            return roles.get(slot);
        }
    }

    private final RandomGenerator rng;

    public WerewolfGameEngine() {
        this(new SecureRandom());
    }

    WerewolfGameEngine(RandomGenerator rng) {
        this.rng = rng;
    }

    @Override
    public GameType type() {
        return GameType.WEREWOLF;
    }

    @Override
    public boolean hasHiddenState() {
        return true;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.WEREWOLF,
                "Ma Sói 3D",
                "Suy luận",
                "Đấu trí bên lửa trại giữa Dân Làng, Tiên Tri, Bảo Vệ, Thợ Săn và bầy Ma Sói ẩn mình.",
                GameMode.SIMULTANEOUS,
                "5–10 phút",
                true,
                25,
                List.of(15, 20, 25, 30),
                Map.of("maxPlayers", DEFAULT_MAX_PLAYERS),
                4,
                6
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        int maxPlayers = DEFAULT_MAX_PLAYERS;
        if (rawConfig != null && rawConfig.containsKey("maxPlayers") && rawConfig.get("maxPlayers") != null) {
            if (!(rawConfig.get("maxPlayers") instanceof Number n)) {
                throw new IllegalArgumentException("Số người chơi không hợp lệ.");
            }
            maxPlayers = n.intValue();
            if (!ALLOWED_MAX_PLAYERS.contains(maxPlayers)) {
                throw new IllegalArgumentException("Ma Sói hỗ trợ từ 4 đến 6 người chơi.");
            }
        }
        return Map.of("maxPlayers", maxPlayers);
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        Map<String, Object> normalized = validateAndNormalizeConfig(config);
        int maxPlayers = (int) normalized.get("maxPlayers");
        return createInitialState(normalized, PlayerSlot.slotsForCount(maxPlayers), startingPlayer, now);
    }

    @Override
    public Object createInitialState(Map<String, Object> config, List<PlayerSlot> activePlayers,
                                     PlayerSlot startingPlayer, Instant now) {
        Map<String, Object> normalized = validateAndNormalizeConfig(config);
        int fallbackCount = (int) normalized.get("maxPlayers");
        List<PlayerSlot> order = new ArrayList<>();
        if (activePlayers != null) {
            for (PlayerSlot s : activePlayers) {
                if (s != null && !order.contains(s)) {
                    order.add(s);
                }
            }
        }
        if (order.size() < 4) {
            order = new ArrayList<>(PlayerSlot.slotsForCount(Math.max(4, fallbackCount)));
        }
        if (order.size() > 6) {
            order = new ArrayList<>(order.subList(0, 6));
        }

        List<Role> deck = new ArrayList<>(rolesForCount(order.size()));
        Collections.shuffle(deck, new java.util.Random(rng.nextLong()));
        Map<PlayerSlot, Role> assigned = new EnumMap<>(PlayerSlot.class);
        for (int i = 0; i < order.size(); i++) {
            assigned.put(order.get(i), deck.get(i));
        }
        return new WerewolfState(order, assigned, now);
    }

    static List<Role> rolesForCount(int count) {
        return switch (count) {
            case 4 -> List.of(Role.WOLF, Role.SEER, Role.GUARD, Role.VILLAGER);
            case 5 -> List.of(Role.WOLF, Role.SEER, Role.GUARD, Role.HUNTER, Role.VILLAGER);
            default -> List.of(Role.WOLF, Role.WOLF, Role.SEER, Role.GUARD, Role.HUNTER, Role.VILLAGER);
        };
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        if (!(rawState instanceof WerewolfState state)) {
            return ActionResult.rejected("INVALID_STATE", "Trạng thái bàn chơi không hợp lệ.");
        }
        if (state.phase == Phase.FINISHED) {
            return ActionResult.rejected("MATCH_FINISHED", "Ván đấu đã kết thúc.");
        }
        if (!state.isAlive(actor)) {
            return ActionResult.rejected("ELIMINATED", "Bạn đã bị loại và không thể thao tác.");
        }
        String action = actionType == null ? "" : actionType.trim().toUpperCase(Locale.ROOT);
        return switch (action) {
            case "NIGHT_ACTION" -> handleNightAction(state, actor, payload, now);
            case "NIGHT_READY" -> handleNightReady(state, actor, now);
            case "SPEAK" -> handleSpeak(state, actor, payload, now);
            case "END_DISCUSS" -> handleEndDiscuss(state, actor, now);
            case "CAST_VOTE" -> handleCastVote(state, actor, payload, now);
            case "HUNTER_FIRE" -> handleHunterFire(state, actor, payload, now);
            default -> ActionResult.rejected("INVALID_ACTION", "Thao tác không hợp lệ trong Ma Sói.");
        };
    }

    private ActionResult handleNightAction(WerewolfState state, PlayerSlot actor, JsonNode payload, Instant now) {
        if (state.phase != Phase.NIGHT) {
            return ActionResult.rejected("INVALID_PHASE", "Chỉ có thể dùng kỹ năng vào ban đêm.");
        }
        Role role = state.roleOf(actor);
        if (role != Role.WOLF && role != Role.SEER && role != Role.GUARD) {
            return handleNightReady(state, actor, now);
        }
        if (state.nightSubmitted.containsKey(actor)) {
            return ActionResult.rejected("ALREADY_SUBMITTED", "Bạn đã chọn mục tiêu cho đêm nay.");
        }
        PlayerSlot target = parseSlot(payload == null ? null : payload.get("target"));
        if (target == null || !state.isAlive(target)) {
            return ActionResult.rejected("INVALID_TARGET", "Mục tiêu không hợp lệ hoặc đã bị loại.");
        }
        if (role == Role.WOLF) {
            if (target == actor) {
                return ActionResult.rejected("INVALID_TARGET", "Sói không thể tự cắn chính mình.");
            }
            state.wolfVotes.put(actor, target);
            state.nightSubmitted.put(actor, target.name());
        } else if (role == Role.SEER) {
            if (target == actor) {
                return ActionResult.rejected("INVALID_TARGET", "Tiên Tri không thể tự soi chính mình.");
            }
            state.seerTargetTonight = target;
            state.seerResults.put(target, state.roleOf(target).name());
            state.nightSubmitted.put(actor, target.name());
        } else {
            if (state.lastGuardTarget == target && state.aliveSlots().size() > 1) {
                return ActionResult.rejected("GUARD_REPEAT", "Không thể bảo vệ cùng một người hai đêm liên tiếp.");
            }
            state.guardTargetTonight = target;
            state.nightSubmitted.put(actor, target.name());
        }

        if (allAliveSubmittedNight(state)) {
            return resolveNight(state, now);
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleNightReady(WerewolfState state, PlayerSlot actor, Instant now) {
        if (state.phase != Phase.NIGHT) {
            return ActionResult.rejected("INVALID_PHASE", "Không phải ban đêm.");
        }
        if (state.nightSubmitted.containsKey(actor)) {
            return ActionResult.noop();
        }
        state.nightSubmitted.put(actor, "READY");
        if (allAliveSubmittedNight(state)) {
            return resolveNight(state, now);
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleSpeak(WerewolfState state, PlayerSlot actor, JsonNode payload, Instant now) {
        if (state.phase != Phase.DAY_DISCUSS && state.phase != Phase.DAY_VOTE) {
            return ActionResult.rejected("INVALID_PHASE", "Chỉ có thể phát biểu vào ban ngày.");
        }
        String text = payload != null && payload.has("text") ? payload.get("text").asText("") : "";
        if (text.trim().isEmpty()) {
            return ActionResult.rejected("EMPTY_TEXT", "Nội dung phát biểu không được để trống.");
        }
        state.addSpeech(actor, text, now);
        return ActionResult.ok(false);
    }

    private ActionResult handleEndDiscuss(WerewolfState state, PlayerSlot actor, Instant now) {
        if (state.phase != Phase.DAY_DISCUSS) {
            return ActionResult.rejected("INVALID_PHASE", "Hiện không ở pha thảo luận.");
        }
        state.discussReady.add(actor);
        int aliveCount = state.aliveSlots().size();
        if (state.discussReady.size() >= aliveCount) {
            enterDayVote(state, now);
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleCastVote(WerewolfState state, PlayerSlot actor, JsonNode payload, Instant now) {
        if (state.phase != Phase.DAY_VOTE) {
            return ActionResult.rejected("INVALID_PHASE", "Chưa đến giờ bỏ phiếu.");
        }
        String rawTarget = payload != null && payload.has("target") ? payload.get("target").asText("") : "";
        if ("SKIP".equalsIgnoreCase(rawTarget)) {
            state.dayVotes.put(actor, "SKIP");
        } else {
            PlayerSlot target = parseSlot(payload == null ? null : payload.get("target"));
            if (target == null || !state.isAlive(target) || target == actor) {
                return ActionResult.rejected("INVALID_TARGET", "Không thể bỏ phiếu cho mục tiêu này.");
            }
            state.dayVotes.put(actor, target.name());
        }

        if (allAliveVoted(state)) {
            return resolveDayVote(state, now);
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleHunterFire(WerewolfState state, PlayerSlot actor, JsonNode payload, Instant now) {
        if (state.phase != Phase.HUNTER_SHOT) {
            return ActionResult.rejected("INVALID_PHASE", "Hiện không có phát súng Thợ Săn.");
        }
        if (actor != state.hunterSlot) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chỉ Thợ Săn mới được bắn phát súng cuối.");
        }
        PlayerSlot target = parseSlot(payload == null ? null : payload.get("target"));
        if (target == null || !state.isAlive(target) || target == actor) {
            return ActionResult.rejected("INVALID_TARGET", "Chọn một người còn sống để kéo theo.");
        }
        state.alive.put(target, false);
        state.hunterSlot = null;
        state.addLog("Thợ Săn nổ súng hạ gục " + slotLabel(target) + " (" + state.roleOf(target).label() + ")!");

        ActionResult winCheck = checkWin(state);
        if (winCheck != null) return winCheck;

        if (state.nextPhaseAfterHunter == Phase.NIGHT) {
            enterNight(state, now);
        } else {
            enterDayDiscuss(state, now);
        }
        return ActionResult.ok(true);
    }

    private boolean allAliveSubmittedNight(WerewolfState state) {
        for (PlayerSlot s : state.aliveSlots()) {
            if (!state.nightSubmitted.containsKey(s)) return false;
        }
        return true;
    }

    private boolean allAliveVoted(WerewolfState state) {
        for (PlayerSlot s : state.aliveSlots()) {
            if (!state.dayVotes.containsKey(s)) return false;
        }
        return true;
    }

    private ActionResult resolveNight(WerewolfState state, Instant now) {
        PlayerSlot victim = pickWolfVictim(state);
        state.lastGuardTarget = state.guardTargetTonight;
        state.lastNightKilled = null;
        if (victim != null && victim == state.guardTargetTonight) {
            state.addLog("Bình minh lên! Đêm qua yên bình — Bảo Vệ đã che chở đúng người.");
        } else if (victim != null) {
            state.alive.put(victim, false);
            state.lastNightKilled = victim;
            state.addLog("Bình minh lên! " + slotLabel(victim) + " đã gục ngã trong đêm.");
        } else {
            state.addLog("Bình minh lên! Không ai bị hại đêm qua.");
        }

        state.nightSubmitted.clear();
        state.wolfVotes.clear();
        state.seerTargetTonight = null;
        state.guardTargetTonight = null;

        state.phase = Phase.DAWN;
        state.phaseDeadlineEpochMs = now.toEpochMilli() + DAWN_DURATION_MS;
        long token = ++state.tickToken;
        return ActionResult.ok(false, new ScheduledTickRequest("DAWN_DONE", DAWN_DURATION_MS, token));
    }

    private PlayerSlot pickWolfVictim(WerewolfState state) {
        if (state.wolfVotes.isEmpty()) return null;
        Map<PlayerSlot, Integer> counts = new EnumMap<>(PlayerSlot.class);
        for (PlayerSlot target : state.wolfVotes.values()) {
            if (state.isAlive(target)) {
                counts.put(target, counts.getOrDefault(target, 0) + 1);
            }
        }
        if (counts.isEmpty()) return null;
        int max = counts.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        List<PlayerSlot> tied = counts.entrySet().stream()
                .filter(e -> e.getValue() == max)
                .map(Map.Entry::getKey)
                .toList();
        return tied.get(rng.nextInt(tied.size()));
    }

    private ActionResult resolveDayVote(WerewolfState state, Instant now) {
        Map<String, Integer> counts = new HashMap<>();
        for (String target : state.dayVotes.values()) {
            counts.put(target, counts.getOrDefault(target, 0) + 1);
        }
        int bestCount = 0;
        List<String> leaders = new ArrayList<>();
        for (Map.Entry<String, Integer> e : counts.entrySet()) {
            if (e.getValue() > bestCount) {
                bestCount = e.getValue();
                leaders.clear();
                leaders.add(e.getKey());
            } else if (e.getValue() == bestCount) {
                leaders.add(e.getKey());
            }
        }

        state.dayVotes.clear();
        state.lastExecuted = null;
        if (leaders.size() == 1 && !"SKIP".equals(leaders.get(0))) {
            PlayerSlot executed = PlayerSlot.valueOf(leaders.get(0));
            state.alive.put(executed, false);
            state.lastExecuted = executed;
            state.addLog("Cả làng bỏ phiếu treo cổ " + slotLabel(executed) + " (" + state.roleOf(executed).label() + ")!");

            ActionResult winCheck = checkWin(state);
            if (winCheck != null) return winCheck;

            if (state.roleOf(executed) == Role.HUNTER) {
                state.phase = Phase.HUNTER_SHOT;
                state.hunterSlot = executed;
                state.nextPhaseAfterHunter = Phase.NIGHT;
                state.phaseDeadlineEpochMs = now.toEpochMilli() + HUNTER_DURATION_MS;
                state.addLog("Thợ Săn có 15 giây để bắn phát súng cuối cùng!");
                return ActionResult.ok(true);
            }
        } else {
            state.addLog("Phiếu hòa hoặc bỏ qua — không ai bị treo cổ hôm nay.");
        }

        enterNight(state, now);
        return ActionResult.ok(true);
    }

    private void enterDayDiscuss(WerewolfState state, Instant now) {
        state.phase = Phase.DAY_DISCUSS;
        state.discussReady.clear();
        state.phaseDeadlineEpochMs = now.toEpochMilli() + DISCUSS_DURATION_MS;
        state.addLog("Cả làng thảo luận tìm ra Ma Sói!");
    }

    private void enterDayVote(WerewolfState state, Instant now) {
        state.phase = Phase.DAY_VOTE;
        state.dayVotes.clear();
        state.phaseDeadlineEpochMs = now.toEpochMilli() + VOTE_DURATION_MS;
        state.addLog("Hết giờ thảo luận — hãy bỏ phiếu!");
    }

    private void enterNight(WerewolfState state, Instant now) {
        state.round++;
        state.phase = Phase.NIGHT;
        state.nightSubmitted.clear();
        state.wolfVotes.clear();
        state.discussReady.clear();
        state.phaseDeadlineEpochMs = now.toEpochMilli() + NIGHT_DURATION_MS;
        state.addLog("Đêm thứ " + state.round + " buông xuống...");
    }

    private ActionResult checkWin(WerewolfState state) {
        int wolves = 0;
        int village = 0;
        PlayerSlot firstWolf = null;
        PlayerSlot firstVillage = null;
        for (PlayerSlot s : state.aliveSlots()) {
            if (state.roleOf(s) == Role.WOLF) {
                wolves++;
                if (firstWolf == null) firstWolf = s;
            } else {
                village++;
                if (firstVillage == null) firstVillage = s;
            }
        }
        if (wolves == 0) {
            state.phase = Phase.FINISHED;
            state.winnerFaction = "VILLAGE";
            state.winner = firstVillage != null ? firstVillage : state.players.get(0);
            state.winReason = GameWinReason.NORMAL;
            state.addLog("Phe Dân Làng chiến thắng! Toàn bộ Ma Sói đã bị tiêu diệt.");
            return ActionResult.finished(state.winner, GameWinReason.NORMAL);
        }
        if (wolves >= village) {
            state.phase = Phase.FINISHED;
            state.winnerFaction = "WOLF";
            state.winner = firstWolf != null ? firstWolf : state.players.get(0);
            state.winReason = GameWinReason.NORMAL;
            state.addLog("Phe Ma Sói chiến thắng! Làng chìm vào bóng tối.");
            return ActionResult.finished(state.winner, GameWinReason.NORMAL);
        }
        return null;
    }

    @Override
    public ActionResult onScheduledTick(Object rawState, String tickType, long token, Instant now) {
        if (!(rawState instanceof WerewolfState state) || state.phase == Phase.FINISHED) {
            return ActionResult.noop();
        }
        if (!"DAWN_DONE".equals(tickType) || state.phase != Phase.DAWN || state.tickToken != token) {
            return ActionResult.noop();
        }
        ActionResult winCheck = checkWin(state);
        if (winCheck != null) return winCheck;

        if (state.lastNightKilled != null && state.roleOf(state.lastNightKilled) == Role.HUNTER) {
            state.phase = Phase.HUNTER_SHOT;
            state.hunterSlot = state.lastNightKilled;
            state.nextPhaseAfterHunter = Phase.DAY_DISCUSS;
            state.phaseDeadlineEpochMs = now.toEpochMilli() + HUNTER_DURATION_MS;
            state.addLog("Thợ Săn ngã xuống nhưng vẫn kịp giương súng!");
            return ActionResult.ok(true);
        }
        enterDayDiscuss(state, now);
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onPlayerEliminated(Object rawState, PlayerSlot eliminated, GameWinReason reason, Instant now) {
        if (!(rawState instanceof WerewolfState state) || state.phase == Phase.FINISHED) {
            return ActionResult.noop();
        }
        if (!state.isAlive(eliminated)) {
            return ActionResult.noop();
        }
        state.alive.put(eliminated, false);
        state.addLog(slotLabel(eliminated) + " rời làng đột ngột.");
        ActionResult winCheck = checkWin(state);
        if (winCheck != null) return winCheck;
        if (state.phase == Phase.HUNTER_SHOT && state.hunterSlot == eliminated) {
            state.hunterSlot = null;
            if (state.nextPhaseAfterHunter == Phase.NIGHT) enterNight(state, now);
            else enterDayDiscuss(state, now);
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        if (!(rawState instanceof WerewolfState state) || state.phase == Phase.FINISHED) {
            return ActionResult.noop();
        }
        return switch (state.phase) {
            case NIGHT -> resolveNight(state, now);
            case DAWN -> onScheduledTick(state, "DAWN_DONE", state.tickToken, now);
            case DAY_DISCUSS -> {
                enterDayVote(state, now);
                yield ActionResult.ok(true);
            }
            case DAY_VOTE -> resolveDayVote(state, now);
            case HUNTER_SHOT -> {
                state.hunterSlot = null;
                state.addLog("Thợ Săn hết giờ và không kịp nổ súng.");
                if (state.nextPhaseAfterHunter == Phase.NIGHT) enterNight(state, now);
                else enterDayDiscuss(state, now);
                yield ActionResult.ok(true);
            }
            case FINISHED -> ActionResult.noop();
        };
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        WerewolfState state = (WerewolfState) rawState;
        return state.phase == Phase.FINISHED ? null : state.phaseDeadlineEpochMs;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        WerewolfState state = (WerewolfState) rawState;
        return state.phase == Phase.HUNTER_SHOT ? state.hunterSlot : null;
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        WerewolfState state = (WerewolfState) rawState;
        Role viewerRole = viewer == null ? null : state.roleOf(viewer);
        boolean isFinished = state.phase == Phase.FINISHED;

        Map<String, Object> playersMap = new LinkedHashMap<>();
        Map<String, String> revealedRoles = new LinkedHashMap<>();
        for (PlayerSlot slot : state.players) {
            boolean showRole = isFinished
                    || slot == viewer
                    || (viewerRole == Role.WOLF && state.roleOf(slot) == Role.WOLF);
            Map<String, Object> pMap = new LinkedHashMap<>();
            pMap.put("alive", Boolean.TRUE.equals(state.alive.get(slot)));
            pMap.put("role", showRole ? state.roleOf(slot).name() : null);
            pMap.put("roleLabel", showRole ? state.roleOf(slot).label() : null);
            playersMap.put(slot.name(), pMap);
            if (isFinished) {
                revealedRoles.put(slot.name(), state.roleOf(slot).name());
            }
        }

        Map<String, Object> view = new LinkedHashMap<>();
        view.put("phase", state.phase.name());
        view.put("round", state.round);
        view.put("players", playersMap);
        view.put("turnOrder", state.players.stream().map(Enum::name).toList());
        view.put("myRole", viewerRole == null ? null : viewerRole.name());
        view.put("myRoleLabel", viewerRole == null ? null : viewerRole.label());
        view.put("myActionSubmitted", viewer != null && state.nightSubmitted.containsKey(viewer));
        view.put("myVoted", viewer != null && state.dayVotes.containsKey(viewer));
        view.put("myDiscussReady", viewer != null && state.discussReady.contains(viewer));
        view.put("nightReadyCount", state.nightSubmitted.size());
        view.put("aliveCount", state.aliveSlots().size());
        view.put("hunterSlot", state.phase == Phase.HUNTER_SHOT && state.hunterSlot != null ? state.hunterSlot.name() : null);
        view.put("lastNightKilled", state.lastNightKilled == null ? null : state.lastNightKilled.name());
        view.put("lastExecuted", state.lastExecuted == null ? null : state.lastExecuted.name());
        view.put("winnerFaction", state.winnerFaction);
        view.put("revealedRoles", isFinished ? revealedRoles : null);

        if (state.phase == Phase.DAY_VOTE) {
            Map<String, String> votes = new LinkedHashMap<>();
            for (Map.Entry<PlayerSlot, String> e : state.dayVotes.entrySet()) {
                votes.put(e.getKey().name(), e.getValue());
            }
            view.put("dayVotes", votes);
        } else {
            view.put("dayVotes", Map.of());
        }

        if (viewerRole == Role.WOLF) {
            Map<String, String> wvotes = new LinkedHashMap<>();
            for (Map.Entry<PlayerSlot, PlayerSlot> e : state.wolfVotes.entrySet()) {
                wvotes.put(e.getKey().name(), e.getValue().name());
            }
            view.put("wolfVotes", wvotes);
        }

        if (viewerRole == Role.SEER) {
            Map<String, String> sr = new LinkedHashMap<>();
            for (Map.Entry<PlayerSlot, String> e : state.seerResults.entrySet()) {
                sr.put(e.getKey().name(), e.getValue());
            }
            view.put("seerResults", sr);
        }

        if (viewerRole == Role.GUARD && state.lastGuardTarget != null) {
            view.put("lastGuardTarget", state.lastGuardTarget.name());
        }

        List<Map<String, Object>> speechList = new ArrayList<>(state.speeches.size());
        for (SpeechEntry entry : state.speeches) {
            speechList.add(entry.toMap());
        }
        view.put("speeches", speechList);
        view.put("logs", new ArrayList<>(state.logs));
        return view;
    }

    @Override
    public Map<PlayerSlot, Integer> inMatchScoresBySlot(Object rawState) {
        WerewolfState state = (WerewolfState) rawState;
        Map<PlayerSlot, Integer> map = new EnumMap<>(PlayerSlot.class);
        for (PlayerSlot s : state.players) {
            map.put(s, Boolean.TRUE.equals(state.alive.get(s)) ? 1 : 0);
        }
        return map;
    }

    private static PlayerSlot parseSlot(JsonNode node) {
        if (node == null || !node.isTextual()) return null;
        return switch (node.asText().trim().toUpperCase(Locale.ROOT)) {
            case "P1" -> PlayerSlot.P1;
            case "P2" -> PlayerSlot.P2;
            case "P3" -> PlayerSlot.P3;
            case "P4" -> PlayerSlot.P4;
            case "P5" -> PlayerSlot.P5;
            case "P6" -> PlayerSlot.P6;
            default -> null;
        };
    }

    private static String slotLabel(PlayerSlot slot) {
        return "Ghế " + slot.name();
    }
}
