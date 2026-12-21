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

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.random.RandomGenerator;

/**
 * Authoritative 2-to-4 player Vietnamese Ludo (Cờ Cá Ngựa 3D) engine.
 * Core 52-cell track, safe squares, capture, 5-cell home column, exact finish,
 * and 3-consecutive-sixes forfeit rules adapted from Karanvir1729/ludo-lab
 * (packages/rules/src/rules.ts) and Wesam-Soulaiman/Ludo-Game.
 */
@Component
public class LudoGameEngine implements GameEngine {
    public static final int TRACK_SIZE = 52;
    public static final int HOME_ENTRY_PROGRESS = 50;
    public static final int HOME_COLUMN_LENGTH = 5;
    public static final int FINISH_PROGRESS = 56;
    public static final int YARD_PROGRESS = -1;
    public static final int PAWNS_PER_PLAYER = 4;
    public static final int DEFAULT_MAX_PLAYERS = 4;
    public static final int DEFAULT_PAWNS_TO_WIN = 4;
    private static final int MAX_LOGS = 12;

    private static final Set<Integer> ALLOWED_MAX_PLAYERS = Set.of(2, 3, 4);
    private static final Set<Integer> ALLOWED_PAWNS_TO_WIN = Set.of(2, 3, 4);
    public static final Set<Integer> SAFE_CELLS = Set.of(0, 8, 13, 21, 26, 34, 39, 47);

    public enum Phase {
        ROLL,
        MOVE,
        FINISHED
    }

    public enum BotSpeed {
        RELAXED,
        NORMAL,
        FAST;

        public static BotSpeed parseStrict(String raw) {
            if (raw == null || raw.isBlank()) {
                return NORMAL;
            }
            return switch (raw.trim().toUpperCase(Locale.ROOT)) {
                case "RELAXED" -> RELAXED;
                case "NORMAL" -> NORMAL;
                case "FAST" -> FAST;
                default -> throw new IllegalArgumentException("Tốc độ Bot chỉ hỗ trợ RELAXED, NORMAL hoặc FAST.");
            };
        }
    }

    public static int startOffset(PlayerSlot slot) {
        return switch (slot) {
            case P1 -> 0;
            case P2 -> 13;
            case P3 -> 26;
            case P4 -> 39;
            default -> 0;
        };
    }

    public static int globalCell(PlayerSlot slot, int progress) {
        if (progress < 0 || progress > HOME_ENTRY_PROGRESS) {
            return -1;
        }
        return (startOffset(slot) + progress) % TRACK_SIZE;
    }

    public static final class LudoState {
        final List<PlayerSlot> turnOrder;
        final EnumMap<PlayerSlot, int[]> pawns = new EnumMap<>(PlayerSlot.class);
        final EnumMap<PlayerSlot, Boolean> eliminated = new EnumMap<>(PlayerSlot.class);
        final int pawnsToWin;
        final String botSpeed;

        PlayerSlot currentTurn;
        Phase phase = Phase.ROLL;
        Integer currentDie;
        int consecutiveSixes;
        List<Integer> movablePawns = List.of();

        long rollSeq;
        Map<String, Object> lastRoll;
        long moveSeq;
        Map<String, Object> lastMove;
        PlayerSlot winner;
        GameWinReason winReason;
        final Deque<String> logs = new ArrayDeque<>(MAX_LOGS);

        LudoState(List<PlayerSlot> turnOrder, PlayerSlot startingPlayer, int pawnsToWin, String botSpeed) {
            this.turnOrder = List.copyOf(turnOrder);
            this.pawnsToWin = pawnsToWin;
            this.botSpeed = botSpeed;
            for (PlayerSlot slot : this.turnOrder) {
                int[] arr = new int[PAWNS_PER_PLAYER];
                for (int i = 0; i < PAWNS_PER_PLAYER; i++) {
                    arr[i] = YARD_PROGRESS;
                }
                this.pawns.put(slot, arr);
                this.eliminated.put(slot, false);
            }
            this.currentTurn = this.turnOrder.contains(startingPlayer) ? startingPlayer : this.turnOrder.get(0);
            addLog("Ván Cờ Cá Ngựa bắt đầu! Lượt của " + slotLabel(this.currentTurn) + ".");
        }

        void addLog(String msg) {
            if (logs.size() >= MAX_LOGS) {
                logs.removeFirst();
            }
            logs.addLast(msg);
        }

        int finishedCount(PlayerSlot slot) {
            int[] arr = pawns.get(slot);
            if (arr == null) return 0;
            int count = 0;
            for (int p : arr) {
                if (p == FINISH_PROGRESS) count++;
            }
            return count;
        }
    }

    private final RandomGenerator rng;

    public LudoGameEngine() {
        this(new SecureRandom());
    }

    LudoGameEngine(RandomGenerator rng) {
        this.rng = rng;
    }

    @Override
    public GameType type() {
        return GameType.LUDO;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.LUDO,
                "Cờ Cá Ngựa 3D",
                "Board Game",
                "Đổ xúc xắc xuất chuồng, đá ngựa đối thủ và đua 4 quân về đích trong bàn 3D sống động.",
                GameMode.TURN_BASED,
                "6–12 phút",
                false,
                30,
                List.of(20, 30, 45, 60),
                Map.of("maxPlayers", DEFAULT_MAX_PLAYERS, "pawnsToWin", DEFAULT_PAWNS_TO_WIN, "botSpeed", "NORMAL"),
                2,
                4
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        int maxPlayers = DEFAULT_MAX_PLAYERS;
        int pawnsToWin = DEFAULT_PAWNS_TO_WIN;
        BotSpeed botSpeed = BotSpeed.NORMAL;
        if (rawConfig != null) {
            if (rawConfig.containsKey("maxPlayers") && rawConfig.get("maxPlayers") != null) {
                if (!(rawConfig.get("maxPlayers") instanceof Number n)) {
                    throw new IllegalArgumentException("Số người chơi không hợp lệ.");
                }
                maxPlayers = n.intValue();
                if (!ALLOWED_MAX_PLAYERS.contains(maxPlayers)) {
                    throw new IllegalArgumentException("Cờ Cá Ngựa hỗ trợ từ 2 đến 4 người chơi.");
                }
            }
            if (rawConfig.containsKey("pawnsToWin") && rawConfig.get("pawnsToWin") != null) {
                if (!(rawConfig.get("pawnsToWin") instanceof Number n)) {
                    throw new IllegalArgumentException("Số quân cần về đích không hợp lệ.");
                }
                pawnsToWin = n.intValue();
                if (!ALLOWED_PAWNS_TO_WIN.contains(pawnsToWin)) {
                    throw new IllegalArgumentException("Số quân cần về đích phải là 2, 3 hoặc 4.");
                }
            }
            if (rawConfig.containsKey("botSpeed") && rawConfig.get("botSpeed") != null) {
                botSpeed = BotSpeed.parseStrict(String.valueOf(rawConfig.get("botSpeed")));
            }
        }
        return Map.of("maxPlayers", maxPlayers, "pawnsToWin", pawnsToWin, "botSpeed", botSpeed.name());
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
        int pawnsToWin = (int) normalized.get("pawnsToWin");
        String botSpeed = String.valueOf(normalized.get("botSpeed"));
        List<PlayerSlot> order = new ArrayList<>();
        if (activePlayers != null) {
            for (PlayerSlot s : activePlayers) {
                if (s != null && s.value() <= 4 && !order.contains(s)) {
                    order.add(s);
                }
            }
        }
        if (order.size() < 2) {
            order = new ArrayList<>(PlayerSlot.slotsForCount(Math.max(2, (int) normalized.get("maxPlayers"))));
        }
        return new LudoState(order, startingPlayer, pawnsToWin, botSpeed);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        if (!(rawState instanceof LudoState state)) {
            return ActionResult.rejected("INVALID_STATE", "Trạng thái bàn chơi không hợp lệ.");
        }
        if (state.phase == Phase.FINISHED) {
            return ActionResult.rejected("MATCH_FINISHED", "Ván đấu đã kết thúc.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa đến lượt của bạn.");
        }
        String action = actionType == null ? "" : actionType.trim().toUpperCase(Locale.ROOT);
        return switch (action) {
            case "ROLL_DICE" -> handleRollDice(state, actor);
            case "MOVE_PAWN" -> handleMovePawn(state, actor, payload);
            default -> ActionResult.rejected("INVALID_ACTION", "Thao tác không hợp lệ trong Cờ Cá Ngựa.");
        };
    }

    private ActionResult handleRollDice(LudoState state, PlayerSlot actor) {
        if (state.phase != Phase.ROLL) {
            return ActionResult.rejected("INVALID_PHASE", "Bạn cần di chuyển quân trước khi đổ lại.");
        }
        int die = rng.nextInt(1, 7);
        state.currentDie = die;
        state.rollSeq++;
        Map<String, Object> rollRecord = new LinkedHashMap<>();
        rollRecord.put("seq", state.rollSeq);
        rollRecord.put("actor", actor.name());
        rollRecord.put("die", die);
        state.lastRoll = rollRecord;

        if (die == 6) {
            state.consecutiveSixes++;
            if (state.consecutiveSixes >= 3) {
                state.consecutiveSixes = 0;
                state.currentDie = null;
                state.movablePawns = List.of();
                state.addLog(slotLabel(actor) + " đổ 3 lần liên tiếp mặt 6 — mất lượt!");
                advanceTurn(state);
                return ActionResult.ok(true);
            }
        } else {
            state.consecutiveSixes = 0;
        }

        List<Integer> movable = computeMovablePawns(state, actor, die);
        if (movable.isEmpty()) {
            state.addLog(slotLabel(actor) + " đổ được " + die + " nhưng không có quân hợp lệ.");
            state.currentDie = null;
            state.movablePawns = List.of();
            state.consecutiveSixes = 0;
            advanceTurn(state);
            return ActionResult.ok(true);
        }

        state.movablePawns = movable;
        state.phase = Phase.MOVE;
        state.addLog(slotLabel(actor) + " đổ được " + die + " — chọn quân để đi.");
        return ActionResult.ok(true);
    }

    private ActionResult handleMovePawn(LudoState state, PlayerSlot actor, JsonNode payload) {
        if (state.phase != Phase.MOVE || state.currentDie == null) {
            return ActionResult.rejected("INVALID_PHASE", "Hãy đổ xúc xắc trước.");
        }
        if (payload == null || !payload.has("pawnIndex") || !payload.get("pawnIndex").isIntegralNumber()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu chỉ số quân cờ hợp lệ.");
        }
        int pawnIndex = payload.get("pawnIndex").asInt();
        if (!state.movablePawns.contains(pawnIndex)) {
            return ActionResult.rejected("ILLEGAL_MOVE", "Quân cờ này không thể di chuyển với số xúc xắc hiện tại.");
        }

        int die = state.currentDie;
        int[] actorPawns = state.pawns.get(actor);
        int from = actorPawns[pawnIndex];
        boolean entered = (from == YARD_PROGRESS);
        int to = entered ? 0 : from + die;
        int globalFrom = globalCell(actor, from);
        int globalTo = globalCell(actor, to);

        actorPawns[pawnIndex] = to;

        // Check capture ("đá ngựa") on non-safe shared cells
        List<Map<String, Object>> capturedList = new ArrayList<>();
        if (globalTo >= 0 && !SAFE_CELLS.contains(globalTo)) {
            for (PlayerSlot other : state.turnOrder) {
                if (other == actor || Boolean.TRUE.equals(state.eliminated.get(other))) continue;
                int[] otherPawns = state.pawns.get(other);
                for (int j = 0; j < PAWNS_PER_PLAYER; j++) {
                    if (otherPawns[j] >= 0 && otherPawns[j] <= HOME_ENTRY_PROGRESS
                            && globalCell(other, otherPawns[j]) == globalTo) {
                        otherPawns[j] = YARD_PROGRESS;
                        Map<String, Object> cap = new LinkedHashMap<>();
                        cap.put("slot", other.name());
                        cap.put("pawnIndex", j);
                        cap.put("fromGlobal", globalTo);
                        capturedList.add(cap);
                    }
                }
            }
        }
        boolean captured = !capturedList.isEmpty();
        boolean reachedFinish = (to == FINISH_PROGRESS);

        state.moveSeq++;
        Map<String, Object> moveRecord = new LinkedHashMap<>();
        moveRecord.put("seq", state.moveSeq);
        moveRecord.put("actor", actor.name());
        moveRecord.put("pawnIndex", pawnIndex);
        moveRecord.put("from", from);
        moveRecord.put("to", to);
        moveRecord.put("die", die);
        moveRecord.put("entered", entered);
        moveRecord.put("captured", captured);
        moveRecord.put("finished", reachedFinish);
        moveRecord.put("globalFrom", globalFrom);
        moveRecord.put("globalTo", globalTo);
        moveRecord.put("capturedList", capturedList);
        state.lastMove = moveRecord;

        if (entered) {
            state.addLog(slotLabel(actor) + " xuất chuồng quân #" + (pawnIndex + 1) + (captured ? " và đá ngựa!" : "!"));
        } else if (reachedFinish) {
            state.addLog(slotLabel(actor) + " đưa quân #" + (pawnIndex + 1) + " về chuồng đích!");
        } else if (captured) {
            state.addLog(slotLabel(actor) + " đá bay quân đối thủ ở ô " + (globalTo + 1) + "!");
        } else {
            state.addLog(slotLabel(actor) + " tiến quân #" + (pawnIndex + 1) + " thêm " + die + " bước.");
        }

        state.currentDie = null;
        state.movablePawns = List.of();

        // Win check
        if (state.finishedCount(actor) >= state.pawnsToWin) {
            state.phase = Phase.FINISHED;
            state.winner = actor;
            state.winReason = GameWinReason.NORMAL;
            state.addLog(slotLabel(actor) + " đã giành chiến thắng!");
            return ActionResult.finished(actor, GameWinReason.NORMAL);
        }

        // Bonus turn on rolling 6, capturing, or finishing a pawn
        boolean bonusTurn = (die == 6 || captured || reachedFinish);
        if (bonusTurn) {
            state.phase = Phase.ROLL;
            state.addLog(slotLabel(actor) + " được thưởng thêm 1 lượt đổ!");
        } else {
            state.consecutiveSixes = 0;
            advanceTurn(state);
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onPlayerEliminated(Object rawState, PlayerSlot eliminated, GameWinReason reason, Instant now) {
        if (!(rawState instanceof LudoState state) || state.phase == Phase.FINISHED) {
            return ActionResult.noop();
        }
        if (eliminated == null || Boolean.TRUE.equals(state.eliminated.get(eliminated))) {
            return ActionResult.noop();
        }
        state.eliminated.put(eliminated, true);
        int[] arr = state.pawns.get(eliminated);
        if (arr != null) {
            for (int i = 0; i < arr.length; i++) {
                arr[i] = YARD_PROGRESS;
            }
        }
        state.addLog(slotLabel(eliminated) + " đã rời cuộc chơi.");

        List<PlayerSlot> alive = new ArrayList<>();
        for (PlayerSlot s : state.turnOrder) {
            if (!Boolean.TRUE.equals(state.eliminated.get(s))) {
                alive.add(s);
            }
        }
        if (alive.size() <= 1) {
            PlayerSlot winner = alive.isEmpty() ? null : alive.get(0);
            state.phase = Phase.FINISHED;
            state.winner = winner;
            state.winReason = reason;
            return ActionResult.finished(winner, reason);
        }
        if (state.currentTurn == eliminated) {
            state.currentDie = null;
            state.movablePawns = List.of();
            state.consecutiveSixes = 0;
            advanceTurn(state);
        }
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        if (!(rawState instanceof LudoState state) || state.phase == Phase.FINISHED) {
            return ActionResult.noop();
        }
        PlayerSlot actor = state.currentTurn;
        if (state.phase == Phase.ROLL) {
            return handleRollDice(state, actor);
        }
        if (state.phase == Phase.MOVE && !state.movablePawns.isEmpty()) {
            int bestPawn = pickHeuristicPawn(state, actor, state.currentDie == null ? 1 : state.currentDie);
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            var node = mapper.createObjectNode();
            node.put("pawnIndex", bestPawn);
            return handleMovePawn(state, actor, node);
        }
        advanceTurn(state);
        return ActionResult.ok(true);
    }

    private int pickHeuristicPawn(LudoState state, PlayerSlot actor, int die) {
        int[] mine = state.pawns.get(actor);
        int best = state.movablePawns.get(0);
        int bestScore = Integer.MIN_VALUE;
        for (int idx : state.movablePawns) {
            int from = mine[idx];
            int to = (from == YARD_PROGRESS) ? 0 : from + die;
            int score = to;
            if (to == FINISH_PROGRESS) score += 1000;
            if (from == YARD_PROGRESS) score += 250;
            int globalTo = globalCell(actor, to);
            if (globalTo >= 0 && SAFE_CELLS.contains(globalTo)) score += 100;
            if (globalTo >= 0 && !SAFE_CELLS.contains(globalTo)) {
                for (PlayerSlot other : state.turnOrder) {
                    if (other == actor || Boolean.TRUE.equals(state.eliminated.get(other))) continue;
                    for (int op : state.pawns.get(other)) {
                        if (op >= 0 && op <= HOME_ENTRY_PROGRESS && globalCell(other, op) == globalTo) {
                            score += 600;
                        }
                    }
                }
            }
            if (score > bestScore) {
                bestScore = score;
                best = idx;
            }
        }
        return best;
    }

    private static List<Integer> computeMovablePawns(LudoState state, PlayerSlot actor, int die) {
        int[] mine = state.pawns.get(actor);
        List<Integer> list = new ArrayList<>();
        if (mine == null) return list;
        for (int i = 0; i < PAWNS_PER_PLAYER; i++) {
            int p = mine[i];
            if (p == FINISH_PROGRESS) continue;
            if (p == YARD_PROGRESS) {
                if (die == 6) list.add(i);
            } else if (p + die <= FINISH_PROGRESS) {
                list.add(i);
            }
        }
        return list;
    }

    private void advanceTurn(LudoState state) {
        int size = state.turnOrder.size();
        int idx = state.turnOrder.indexOf(state.currentTurn);
        for (int step = 1; step <= size; step++) {
            PlayerSlot next = state.turnOrder.get((idx + step) % size);
            if (!Boolean.TRUE.equals(state.eliminated.get(next))) {
                state.currentTurn = next;
                state.phase = Phase.ROLL;
                return;
            }
        }
        state.phase = Phase.FINISHED;
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        LudoState state = (LudoState) rawState;
        Map<String, Object> playersMap = new LinkedHashMap<>();
        for (PlayerSlot slot : state.turnOrder) {
            int[] arr = state.pawns.get(slot);
            List<Integer> pawnList = new ArrayList<>(PAWNS_PER_PLAYER);
            for (int p : arr) {
                pawnList.add(p);
            }
            Map<String, Object> pMap = new LinkedHashMap<>();
            pMap.put("pawns", pawnList);
            pMap.put("finishedCount", state.finishedCount(slot));
            pMap.put("eliminated", Boolean.TRUE.equals(state.eliminated.get(slot)));
            pMap.put("startOffset", startOffset(slot));
            playersMap.put(slot.name(), pMap);
        }

        Map<String, Object> view = new LinkedHashMap<>();
        view.put("phase", state.phase.name());
        view.put("currentTurn", state.currentTurn == null ? null : state.currentTurn.name());
        view.put("turnOrder", state.turnOrder.stream().map(Enum::name).toList());
        view.put("currentDie", state.currentDie);
        view.put("consecutiveSixes", state.consecutiveSixes);
        view.put("movablePawns", state.movablePawns);
        view.put("pawnsToWin", state.pawnsToWin);
        view.put("botSpeed", state.botSpeed);
        view.put("safeCells", SAFE_CELLS.stream().sorted().toList());
        view.put("players", playersMap);
        view.put("lastRoll", state.lastRoll);
        view.put("lastMove", state.lastMove);
        view.put("logs", new ArrayList<>(state.logs));
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        LudoState state = (LudoState) rawState;
        return state.phase == Phase.FINISHED ? null : state.currentTurn;
    }

    @Override
    public Map<PlayerSlot, Integer> inMatchScoresBySlot(Object rawState) {
        LudoState state = (LudoState) rawState;
        Map<PlayerSlot, Integer> map = new EnumMap<>(PlayerSlot.class);
        for (PlayerSlot slot : state.turnOrder) {
            map.put(slot, state.finishedCount(slot));
        }
        return map;
    }

    private static String slotLabel(PlayerSlot slot) {
        return switch (slot) {
            case P1 -> "Đội Đỏ";
            case P2 -> "Đội Xanh";
            case P3 -> "Đội Vàng";
            case P4 -> "Đội Lục";
            default -> slot.name();
        };
    }
}
