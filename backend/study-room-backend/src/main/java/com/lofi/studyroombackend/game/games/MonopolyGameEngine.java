package com.lofi.studyroombackend.game.games;

import com.fasterxml.jackson.databind.JsonNode;
import com.lofi.studyroombackend.game.engine.ActionResult;
import com.lofi.studyroombackend.game.engine.GameCatalogEntry;
import com.lofi.studyroombackend.game.engine.GameEngine;
import com.lofi.studyroombackend.game.engine.GameMode;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.GameWinReason;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard.CardDef;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard.TileDef;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard.TileType;
import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.random.RandomGenerator;

/**
 * Authoritative 1v1 Vietnam Monopoly engine.
 * Core rules state machine adapted from haskaomni/monopoly-3d (src/game/engine.ts),
 * multiplayer server-authoritative pattern adapted from terragady/monopoly-websockets (MIT).
 */
@Component
public class MonopolyGameEngine implements GameEngine {
    public static final int DEFAULT_MAX_ROUNDS = 40;
    public static final int DEFAULT_MAX_PLAYERS = 4;
    private static final Set<Integer> ALLOWED_MAX_ROUNDS = Set.of(0, 30, 40, 50);
    private static final Set<Integer> ALLOWED_MAX_PLAYERS = Set.of(2, 3, 4);
    private static final int MAX_LOGS = 14;
    private static final int MAX_EVENTS = 10;

    public enum BotSpeed {
        RELAXED("Chậm rãi"),
        NORMAL("Chuẩn"),
        FAST("Nhanh");

        private final String label;

        BotSpeed(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }

        public static BotSpeed parseStrict(String raw) {
            if (raw == null || raw.isBlank()) {
                return NORMAL;
            }
            return switch (raw.trim().toUpperCase(java.util.Locale.ROOT)) {
                case "RELAXED" -> RELAXED;
                case "NORMAL" -> NORMAL;
                case "FAST" -> FAST;
                default -> throw new IllegalArgumentException("Tốc độ Bot chỉ hỗ trợ RELAXED, NORMAL hoặc FAST.");
            };
        }
    }

    private final RandomGenerator rng;

    public MonopolyGameEngine() {
        this(new SecureRandom());
    }

    MonopolyGameEngine(RandomGenerator rng) {
        this.rng = rng;
    }

    public enum Phase {
        ROLL,
        BUY_DECISION,
        MANAGE,
        DEBT,
        FINISHED
    }

    public record LogEntry(long seq, String actor, String text, String tone) {}

    public record GameEvent(
            long seq,
            String kind,
            String actor,
            String target,
            Integer tileIndex,
            Integer amount,
            String headline,
            String detail
    ) {}

    public static final class PlayerState {
        int cash = VietnamMonopolyBoard.STARTING_CASH;
        int position = 0;
        boolean inJail = false;
        int jailTurns = 0;
        int jailCards = 0;
        int consecutiveTimeouts = 0;
        boolean eliminated = false;

        Map<String, Object> toView(int netWorth, int ownedCount) {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("cash", cash);
            map.put("position", position);
            map.put("inJail", inJail);
            map.put("jailTurns", jailTurns);
            map.put("jailCards", jailCards);
            map.put("netWorth", netWorth);
            map.put("ownedCount", ownedCount);
            map.put("eliminated", eliminated);
            return map;
        }
    }

    public static final class MonopolyState {
        final List<PlayerSlot> turnOrder;
        final PlayerSlot startingPlayer;
        PlayerSlot currentTurn;
        int currentTurnOrderIndex;
        Phase phase = Phase.ROLL;
        int round = 1;
        final int maxRounds;
        BotSpeed botSpeed;
        int turnCount = 0;
        int doublesCount = 0;
        boolean extraRollPending = false;
        int[] lastDice = new int[]{1, 1};
        long rollSeq = 0;
        long moveSeq = 0;
        long cardSeq = 0;
        long logSeq = 0;
        long eventSeq = 0;
        Integer pendingTile = null;
        PlayerSlot debtCreditor = null;

        final Map<PlayerSlot, PlayerState> players = new EnumMap<>(PlayerSlot.class);
        final PlayerSlot[] owners = new PlayerSlot[VietnamMonopolyBoard.BOARD_SIZE];
        final int[] houses = new int[VietnamMonopolyBoard.BOARD_SIZE];
        final boolean[] mortgaged = new boolean[VietnamMonopolyBoard.BOARD_SIZE];

        final Deque<CardDef> chanceDeck = new ArrayDeque<>();
        final Deque<CardDef> communityDeck = new ArrayDeque<>();
        final List<CardDef> heldChanceJailCards = new ArrayList<>();
        final List<CardDef> heldCommunityJailCards = new ArrayList<>();

        Map<String, Object> lastMove = null;
        Map<String, Object> lastCard = null;
        Map<String, Object> lastEvent = null;
        final Deque<GameEvent> events = new ArrayDeque<>();
        final Deque<LogEntry> logs = new ArrayDeque<>();

        MonopolyState(List<PlayerSlot> activePlayers, PlayerSlot startingPlayer, int maxRounds, RandomGenerator rng) {
            this(activePlayers, startingPlayer, maxRounds, BotSpeed.NORMAL, rng);
        }

        MonopolyState(List<PlayerSlot> activePlayers, PlayerSlot startingPlayer, int maxRounds,
                      BotSpeed botSpeed, RandomGenerator rng) {
            List<PlayerSlot> normalized = (activePlayers == null || activePlayers.size() < 2)
                    ? List.of(PlayerSlot.P1, PlayerSlot.P2)
                    : List.copyOf(activePlayers);
            this.turnOrder = normalized;
            PlayerSlot start = normalized.contains(startingPlayer) ? startingPlayer : normalized.get(0);
            this.startingPlayer = start;
            this.currentTurn = start;
            this.currentTurnOrderIndex = normalized.indexOf(start);
            this.maxRounds = maxRounds;
            this.botSpeed = botSpeed == null ? BotSpeed.NORMAL : botSpeed;
            for (PlayerSlot slot : normalized) {
                players.put(slot, new PlayerState());
            }

            List<CardDef> chance = new ArrayList<>(VietnamMonopolyBoard.chanceCards());
            List<CardDef> community = new ArrayList<>(VietnamMonopolyBoard.communityCards());
            Random randomAdapter = new Random(rng.nextLong());
            Collections.shuffle(chance, randomAdapter);
            Collections.shuffle(community, randomAdapter);
            chanceDeck.addAll(chance);
            communityDeck.addAll(community);
        }

        void addLog(String actor, String text, String tone) {
            logSeq++;
            if (logs.size() >= MAX_LOGS) {
                logs.removeFirst();
            }
            logs.addLast(new LogEntry(logSeq, actor, text, tone));
        }

        void recordEvent(String kind, PlayerSlot actor, PlayerSlot target,
                         Integer tileIndex, Integer amount, String headline, String detail) {
            eventSeq++;
            GameEvent evt = new GameEvent(
                    eventSeq,
                    kind,
                    actor == null ? null : actor.name(),
                    target == null ? null : target.name(),
                    tileIndex,
                    amount,
                    headline,
                    detail
            );
            if (events.size() >= MAX_EVENTS) {
                events.removeFirst();
            }
            events.addLast(evt);
            this.lastEvent = eventToMap(evt);
        }

        private static Map<String, Object> eventToMap(GameEvent evt) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("seq", evt.seq());
            m.put("kind", evt.kind());
            m.put("actor", evt.actor());
            m.put("target", evt.target());
            m.put("tileIndex", evt.tileIndex());
            m.put("amount", evt.amount());
            m.put("headline", evt.headline());
            m.put("detail", evt.detail());
            return m;
        }

        void recordMove(PlayerSlot actor, int from, int to, boolean passedGo,
                        int[] dice, boolean isDoubles, boolean sentToJail, String reason) {
            moveSeq++;
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("seq", moveSeq);
            map.put("actor", actor.name());
            map.put("from", from);
            map.put("to", to);
            map.put("passedGo", passedGo);
            map.put("dice", List.of(dice[0], dice[1]));
            map.put("isDoubles", isDoubles);
            map.put("sentToJail", sentToJail);
            map.put("reason", reason);
            this.lastMove = map;
        }
    }

    @Override
    public GameType type() {
        return GameType.MONOPOLY;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.MONOPOLY,
                "Cờ Tỷ Phú Việt Nam",
                "Chiến thuật",
                "Chinh phục 40 địa danh Việt Nam trên bàn cờ 3D (2–4 người chơi) bằng chính nhân vật /character của bạn.",
                GameMode.TURN_BASED,
                "10–25 phút",
                false,
                45,
                List.of(30, 45, 60, 90),
                Map.of("maxRounds", DEFAULT_MAX_ROUNDS, "maxPlayers", DEFAULT_MAX_PLAYERS, "botSpeed", BotSpeed.NORMAL.name()),
                2,
                4
        );
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        int maxRounds = DEFAULT_MAX_ROUNDS;
        int maxPlayers = DEFAULT_MAX_PLAYERS;
        BotSpeed botSpeed = BotSpeed.NORMAL;
        if (rawConfig != null && rawConfig.containsKey("maxRounds") && rawConfig.get("maxRounds") != null) {
            Object raw = rawConfig.get("maxRounds");
            if (raw instanceof Number num) {
                double d = num.doubleValue();
                if (d != Math.rint(d)) {
                    throw new IllegalArgumentException("Số vòng chơi không hợp lệ.");
                }
                maxRounds = num.intValue();
            } else {
                throw new IllegalArgumentException("Số vòng chơi không hợp lệ.");
            }
        }
        if (!ALLOWED_MAX_ROUNDS.contains(maxRounds)) {
            throw new IllegalArgumentException("Số vòng chơi chỉ hỗ trợ 30, 40, 50 hoặc Không giới hạn (0).");
        }
        if (rawConfig != null && rawConfig.containsKey("maxPlayers") && rawConfig.get("maxPlayers") != null) {
            Object raw = rawConfig.get("maxPlayers");
            if (raw instanceof Number num) {
                double d = num.doubleValue();
                if (d != Math.rint(d)) {
                    throw new IllegalArgumentException("Số người chơi tối đa không hợp lệ.");
                }
                maxPlayers = num.intValue();
            } else {
                throw new IllegalArgumentException("Số người chơi tối đa không hợp lệ.");
            }
        }
        if (!ALLOWED_MAX_PLAYERS.contains(maxPlayers)) {
            throw new IllegalArgumentException("Số người chơi tối đa chỉ hỗ trợ 2, 3 hoặc 4 người.");
        }
        if (rawConfig != null && rawConfig.containsKey("botSpeed") && rawConfig.get("botSpeed") != null) {
            Object raw = rawConfig.get("botSpeed");
            if (raw instanceof String str) {
                botSpeed = BotSpeed.parseStrict(str);
            } else {
                throw new IllegalArgumentException("Tốc độ Bot chỉ hỗ trợ RELAXED, NORMAL hoặc FAST.");
            }
        }
        return Map.of("maxRounds", maxRounds, "maxPlayers", maxPlayers, "botSpeed", botSpeed.name());
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return createInitialState(config, List.of(PlayerSlot.P1, PlayerSlot.P2), startingPlayer, now);
    }

    @Override
    public Object createInitialState(Map<String, Object> config, List<PlayerSlot> activePlayers,
                                     PlayerSlot startingPlayer, Instant now) {
        int maxRounds = DEFAULT_MAX_ROUNDS;
        BotSpeed botSpeed = BotSpeed.NORMAL;
        if (config != null && config.get("maxRounds") instanceof Number num) {
            maxRounds = num.intValue();
        }
        if (!ALLOWED_MAX_ROUNDS.contains(maxRounds)) {
            maxRounds = DEFAULT_MAX_ROUNDS;
        }
        if (config != null && config.get("botSpeed") instanceof String str) {
            try {
                botSpeed = BotSpeed.parseStrict(str);
            } catch (IllegalArgumentException ignored) {
                botSpeed = BotSpeed.NORMAL;
            }
        }
        MonopolyState state = new MonopolyState(activePlayers, startingPlayer, maxRounds, botSpeed, rng);
        state.addLog(null, "Ván đấu Cờ Tỷ Phú Việt Nam bắt đầu (" + state.turnOrder.size() + " người chơi)! Mỗi bên nhận 1.500 Tr.", "info");
        return state;
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        MonopolyState state = (MonopolyState) rawState;
        if (state.phase == Phase.FINISHED || state.currentTurn == null) {
            return ActionResult.rejected("MATCH_FINISHED", "Ván đấu đã kết thúc.");
        }
        if ("SET_BOT_SPEED".equals(actionType)) {
            return handleSetBotSpeed(state, actor, payload);
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt của bạn.");
        }

        ActionResult result = switch (actionType) {
            case "ROLL_DICE" -> handleRollDice(state, actor);
            case "PAY_JAIL_FINE" -> handlePayJailFine(state, actor);
            case "USE_JAIL_CARD" -> handleUseJailCard(state, actor);
            case "BUY_PROPERTY" -> handleBuyProperty(state, actor);
            case "SKIP_PROPERTY" -> handleSkipProperty(state, actor);
            case "BUILD_HOUSE" -> handleBuildHouse(state, actor, readTileIndex(payload));
            case "SELL_HOUSE" -> handleSellHouse(state, actor, readTileIndex(payload));
            case "MORTGAGE" -> handleMortgage(state, actor, readTileIndex(payload));
            case "UNMORTGAGE" -> handleUnmortgage(state, actor, readTileIndex(payload));
            case "DECLARE_BANKRUPTCY" -> handleDeclareBankruptcy(state, actor);
            case "END_TURN" -> handleEndTurn(state, actor);
            default -> ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        };

        if (result.accepted()) {
            state.players.get(actor).consecutiveTimeouts = 0;
        }
        return result;
    }

    private ActionResult handleSetBotSpeed(MonopolyState state, PlayerSlot actor, JsonNode payload) {
        if (actor == null || state.players.get(actor) == null) {
            return ActionResult.rejected("NOT_IN_MATCH", "Bạn không ở trong ván đấu này.");
        }
        if (payload == null || !payload.has("speed") || !payload.get("speed").isTextual()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu thông tin tốc độ Bot.");
        }
        BotSpeed nextSpeed;
        try {
            nextSpeed = BotSpeed.parseStrict(payload.get("speed").asText());
        } catch (IllegalArgumentException ex) {
            return ActionResult.rejected("INVALID_PAYLOAD", ex.getMessage());
        }
        if (state.botSpeed != nextSpeed) {
            state.botSpeed = nextSpeed;
            state.addLog(actor.name(), "Đã chuyển tốc độ Bot sang " + nextSpeed.label() + ".", "info");
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleRollDice(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.ROLL) {
            return ActionResult.rejected("INVALID_PHASE", "Bạn không thể tung xúc xắc lúc này.");
        }
        PlayerState player = state.players.get(actor);
        int d1 = rng.nextInt(1, 7);
        int d2 = rng.nextInt(1, 7);
        int sum = d1 + d2;
        boolean isDoubles = d1 == d2;
        state.lastDice = new int[]{d1, d2};
        state.rollSeq++;

        if (player.inJail) {
            if (isDoubles) {
                player.inJail = false;
                player.jailTurns = 0;
                state.doublesCount = 0;
                state.extraRollPending = false;
                state.addLog(actor.name(), "Tung đôi " + d1 + " + " + d2 + " và được rời Trại Tạm Giam!", "good");
                state.recordEvent("JAIL_ESCAPE", actor, null, player.position, null, "Thoát trại bằng đôi " + d1 + "-" + d2, "Rời Trại Tạm Giam");
                return moveAndResolve(state, actor, sum, false, "JAIL_ESCAPE_DOUBLES");
            }
            player.jailTurns++;
            if (player.jailTurns >= VietnamMonopolyBoard.MAX_JAIL_TURNS) {
                player.inJail = false;
                player.jailTurns = 0;
                player.cash -= VietnamMonopolyBoard.JAIL_FINE;
                state.extraRollPending = false;
                state.addLog(actor.name(), "Lượt 3 trong trại: nộp phạt 50 Tr và di chuyển " + sum + " ô.", "warn");
                state.recordEvent("JAIL_ESCAPE", actor, null, player.position, -VietnamMonopolyBoard.JAIL_FINE, "Ra tù (nộp phạt bắt buộc)", "Lượt 3 trong trại");
                if (player.cash < 0) {
                    ActionResult debtRes = handleNegativeCash(state, actor, null);
                    if (debtRes != null) {
                        state.recordMove(actor, player.position, player.position, false, state.lastDice, false, false, "JAIL_AUTO_FINE_DEBT");
                        return debtRes;
                    }
                }
                return moveAndResolve(state, actor, sum, false, "JAIL_AUTO_FINE");
            }
            state.phase = Phase.MANAGE;
            state.extraRollPending = false;
            state.recordMove(actor, player.position, player.position, false, state.lastDice, false, false, "JAIL_STAY");
            state.addLog(actor.name(), "Tung " + d1 + " + " + d2 + " (không đôi). Còn trong trại (" + player.jailTurns + "/3).", "warn");
            state.recordEvent("ROLL", actor, null, player.position, null, "Tung " + d1 + " + " + d2 + " (không đôi)", "Còn trong trại (" + player.jailTurns + "/3)");
            return ActionResult.ok(true);
        }

        if (isDoubles) {
            state.doublesCount++;
            if (state.doublesCount >= 3) {
                sendToJail(state, actor, "Tung đôi 3 lần liên tiếp — vào Trại Tạm Giam!");
                return ActionResult.ok(true);
            }
            state.extraRollPending = true;
            state.addLog(actor.name(), "Tung đôi " + d1 + " + " + d2 + " (" + sum + " ô) — được tung thêm!", "good");
            state.recordEvent("ROLL", actor, null, player.position, sum, "Tung đôi " + d1 + " + " + d2 + "!", "Được tung thêm lượt");
        } else {
            state.extraRollPending = false;
            state.addLog(actor.name(), "Tung xúc xắc được " + d1 + " + " + d2 + " (" + sum + " ô).", "info");
            state.recordEvent("ROLL", actor, null, player.position, sum, "Tung được " + d1 + " + " + d2, "Di chuyển " + sum + " ô");
        }

        return moveAndResolve(state, actor, sum, isDoubles, "ROLL");
    }

    private ActionResult moveAndResolve(MonopolyState state, PlayerSlot actor, int steps, boolean isDoubles, String reason) {
        PlayerState player = state.players.get(actor);
        int from = player.position;
        int rawNext = from + steps;
        boolean passedGo = rawNext >= VietnamMonopolyBoard.BOARD_SIZE;
        int to = Math.floorMod(rawNext, VietnamMonopolyBoard.BOARD_SIZE);
        player.position = to;

        if (passedGo) {
            player.cash += VietnamMonopolyBoard.GO_SALARY;
            state.addLog(actor.name(), "Đi qua ô Xuất Phát, nhận +" + VietnamMonopolyBoard.GO_SALARY + " Tr.", "good");
            state.recordEvent("PASS_GO", actor, null, 0, VietnamMonopolyBoard.GO_SALARY, "Qua Xuất Phát!", "Nhận lương vòng mới");
        }

        state.recordMove(actor, from, to, passedGo, state.lastDice, isDoubles, false, reason);
        return resolveLandedTile(state, actor, to, 1, false);
    }

    private ActionResult resolveLandedTile(MonopolyState state, PlayerSlot actor, int tileIndex,
                                           int railroadMultiplier, boolean forceTenXUtility) {
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        PlayerState player = state.players.get(actor);

        switch (tile.type()) {
            case GO, JAIL, FREE_PARKING -> {
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case GO_TO_JAIL -> {
                sendToJail(state, actor, "Bị điều tới Trại Tạm Giam!");
                return ActionResult.ok(true);
            }
            case TAX -> {
                player.cash -= tile.price();
                state.addLog(actor.name(), "Nộp " + tile.name() + ": -" + tile.price() + " Tr.", "warn");
                state.recordEvent("TAX", actor, null, tileIndex, -tile.price(), tile.name(), "Nộp ngân sách");
                ActionResult debt = handleNegativeCash(state, actor, null);
                if (debt != null) {
                    return debt;
                }
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case CHANCE -> {
                CardDef card = drawCard(state, true);
                return applyCard(state, actor, card);
            }
            case COMMUNITY_CHEST -> {
                CardDef card = drawCard(state, false);
                return applyCard(state, actor, card);
            }
            case PROPERTY, RAILROAD, UTILITY -> {
                PlayerSlot owner = state.owners[tileIndex];
                if (owner == null) {
                    state.pendingTile = tileIndex;
                    state.phase = Phase.BUY_DECISION;
                    return ActionResult.ok(true);
                }
                if (owner == actor) {
                    state.addLog(actor.name(), "Ghé thăm tài sản của mình tại " + tile.name() + ".", "info");
                    state.phase = Phase.MANAGE;
                    return ActionResult.ok(true);
                }
                if (state.mortgaged[tileIndex]) {
                    state.addLog(actor.name(), tile.name() + " đang thế chấp — miễn phí thuê.", "info");
                    state.phase = Phase.MANAGE;
                    return ActionResult.ok(true);
                }
                int rent = calculateRent(state, tile, owner, railroadMultiplier, forceTenXUtility);
                player.cash -= rent;
                state.players.get(owner).cash += rent;
                state.addLog(actor.name(), "Trả tiền thuê " + tile.name() + ": " + rent + " Tr cho " + owner.name() + ".", "warn");
                state.recordEvent("RENT", actor, owner, tileIndex, rent, "Trả tiền thuê", tile.name());
                ActionResult debt = handleNegativeCash(state, actor, owner);
                if (debt != null) {
                    return debt;
                }
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
        }
        state.phase = Phase.MANAGE;
        return ActionResult.ok(true);
    }

    private ActionResult applyCard(MonopolyState state, PlayerSlot actor, CardDef card) {
        state.cardSeq++;
        Map<String, Object> cardView = new LinkedHashMap<>();
        cardView.put("seq", state.cardSeq);
        cardView.put("id", card.id());
        cardView.put("deck", card.deck());
        cardView.put("title", card.title());
        cardView.put("description", card.description());
        cardView.put("actor", actor.name());
        state.lastCard = cardView;

        PlayerState player = state.players.get(actor);
        state.addLog(actor.name(), "Rút thẻ " + (card.deck().equals("CHANCE") ? "Cơ Hội" : "Khí Vận") + ": " + card.title() + ".", "info");
        Integer cardAmount = switch (card.effect()) {
            case CASH -> card.amount();
            case COLLECT_FROM_OPPONENT -> card.amount();
            case PAY_OPPONENT -> -card.amount();
            default -> null;
        };
        state.recordEvent("CARD", actor, null, player.position, cardAmount, card.title(), card.description());

        switch (card.effect()) {
            case CASH -> {
                player.cash += card.amount();
                if (player.cash < 0) {
                    ActionResult debt = handleNegativeCash(state, actor, null);
                    if (debt != null) return debt;
                }
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case MOVE_TO -> {
                int from = player.position;
                int target = card.targetTile();
                boolean passedGo = target < from || target == 0;
                if (target == 0 && from == 0) {
                    passedGo = true;
                }
                player.position = target;
                if (passedGo) {
                    player.cash += VietnamMonopolyBoard.GO_SALARY;
                    state.addLog(actor.name(), "Nhận +" + VietnamMonopolyBoard.GO_SALARY + " Tr khi qua ô Xuất Phát.", "good");
                }
                state.recordMove(actor, from, target, passedGo, state.lastDice, false, false, "CARD_MOVE");
                return resolveLandedTile(state, actor, target, 1, false);
            }
            case MOVE_BACK -> {
                int from = player.position;
                int target = Math.floorMod(from - card.amount(), VietnamMonopolyBoard.BOARD_SIZE);
                player.position = target;
                state.recordMove(actor, from, target, false, state.lastDice, false, false, "CARD_BACK");
                return resolveLandedTile(state, actor, target, 1, false);
            }
            case NEAREST_RAILROAD -> {
                int from = player.position;
                int target = nextTileOfType(from, TileType.RAILROAD);
                boolean passedGo = target < from;
                player.position = target;
                if (passedGo) {
                    player.cash += VietnamMonopolyBoard.GO_SALARY;
                    state.addLog(actor.name(), "Nhận +" + VietnamMonopolyBoard.GO_SALARY + " Tr khi qua ô Xuất Phát.", "good");
                }
                state.recordMove(actor, from, target, passedGo, state.lastDice, false, false, "CARD_RAIL");
                return resolveLandedTile(state, actor, target, 2, false);
            }
            case NEAREST_UTILITY -> {
                int from = player.position;
                int target = nextTileOfType(from, TileType.UTILITY);
                boolean passedGo = target < from;
                player.position = target;
                if (passedGo) {
                    player.cash += VietnamMonopolyBoard.GO_SALARY;
                    state.addLog(actor.name(), "Nhận +" + VietnamMonopolyBoard.GO_SALARY + " Tr khi qua ô Xuất Phát.", "good");
                }
                state.recordMove(actor, from, target, passedGo, state.lastDice, false, false, "CARD_UTIL");
                return resolveLandedTile(state, actor, target, 1, true);
            }
            case GO_TO_JAIL -> {
                sendToJail(state, actor, "Theo thẻ bài: đi thẳng vào Trại Tạm Giam!");
                return ActionResult.ok(true);
            }
            case GET_OUT_OF_JAIL -> {
                player.jailCards++;
                if ("CHANCE".equals(card.deck())) {
                    state.heldChanceJailCards.add(card);
                } else {
                    state.heldCommunityJailCards.add(card);
                }
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case REPAIRS -> {
                int total = 0;
                for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                    if (state.owners[i] == actor && state.houses[i] > 0) {
                        if (state.houses[i] >= VietnamMonopolyBoard.HOTEL_LEVEL) {
                            total += card.targetTile();
                        } else {
                            total += state.houses[i] * card.amount();
                        }
                    }
                }
                if (total > 0) {
                    player.cash -= total;
                    state.addLog(actor.name(), "Thanh toán phí bảo dưỡng: -" + total + " Tr.", "warn");
                    ActionResult debt = handleNegativeCash(state, actor, null);
                    if (debt != null) return debt;
                }
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case COLLECT_FROM_OPPONENT -> {
                int amt = card.amount();
                int collected = 0;
                for (PlayerSlot otherSlot : state.turnOrder) {
                    if (otherSlot == actor) continue;
                    PlayerState other = state.players.get(otherSlot);
                    if (other == null || other.eliminated) continue;
                    int transfer = Math.min(amt, Math.max(0, other.cash));
                    other.cash -= transfer;
                    collected += transfer;
                }
                player.cash += collected;
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
            case PAY_OPPONENT -> {
                int amt = card.amount();
                int totalPay = 0;
                for (PlayerSlot otherSlot : state.turnOrder) {
                    if (otherSlot == actor) continue;
                    PlayerState other = state.players.get(otherSlot);
                    if (other == null || other.eliminated) continue;
                    other.cash += amt;
                    totalPay += amt;
                }
                player.cash -= totalPay;
                ActionResult debt = handleNegativeCash(state, actor, null);
                if (debt != null) return debt;
                state.phase = Phase.MANAGE;
                return ActionResult.ok(true);
            }
        }
        state.phase = Phase.MANAGE;
        return ActionResult.ok(true);
    }

    private ActionResult handlePayJailFine(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.ROLL) {
            return ActionResult.rejected("INVALID_PHASE", "Chỉ có thể nộp phạt trước khi tung xúc xắc.");
        }
        PlayerState player = state.players.get(actor);
        if (!player.inJail) {
            return ActionResult.rejected("NOT_IN_JAIL", "Bạn không ở trong Trại Tạm Giam.");
        }
        if (player.cash < VietnamMonopolyBoard.JAIL_FINE) {
            return ActionResult.rejected("INSUFFICIENT_FUNDS", "Bạn không đủ 50 Tr để nộp phạt.");
        }
        player.cash -= VietnamMonopolyBoard.JAIL_FINE;
        player.inJail = false;
        player.jailTurns = 0;
        state.addLog(actor.name(), "Nộp phạt 50 Tr để ra khỏi Trại Tạm Giam.", "info");
        state.recordEvent("JAIL_ESCAPE", actor, null, player.position, -VietnamMonopolyBoard.JAIL_FINE, "Nộp phạt ra tù", "Đã rời Trại Tạm Giam");
        return ActionResult.ok(false);
    }

    private ActionResult handleUseJailCard(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.ROLL) {
            return ActionResult.rejected("INVALID_PHASE", "Chỉ có thể dùng thẻ trước khi tung xúc xắc.");
        }
        PlayerState player = state.players.get(actor);
        if (!player.inJail) {
            return ActionResult.rejected("NOT_IN_JAIL", "Bạn không ở trong Trại Tạm Giam.");
        }
        if (player.jailCards <= 0) {
            return ActionResult.rejected("NO_JAIL_CARD", "Bạn không có thẻ Miễn Vào Tù.");
        }
        player.jailCards--;
        player.inJail = false;
        player.jailTurns = 0;
        returnJailCardToDeck(state);
        state.addLog(actor.name(), "Sử dụng thẻ Miễn Vào Tù.", "good");
        state.recordEvent("JAIL_ESCAPE", actor, null, player.position, null, "Dùng thẻ Miễn Vào Tù", "Đã rời Trại Tạm Giam");
        return ActionResult.ok(false);
    }

    private ActionResult handleBuyProperty(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.BUY_DECISION || state.pendingTile == null) {
            return ActionResult.rejected("INVALID_PHASE", "Hiện không có bất động sản để mua.");
        }
        int tileIndex = state.pendingTile;
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        if (!VietnamMonopolyBoard.isBuyable(tile) || state.owners[tileIndex] != null) {
            return ActionResult.rejected("NOT_AVAILABLE", "Ô này không thể mua.");
        }
        PlayerState player = state.players.get(actor);
        if (player.cash < tile.price()) {
            return ActionResult.rejected("INSUFFICIENT_FUNDS", "Bạn không đủ " + tile.price() + " Tr để mua " + tile.name() + ".");
        }
        player.cash -= tile.price();
        state.owners[tileIndex] = actor;
        state.pendingTile = null;
        state.phase = Phase.MANAGE;
        state.addLog(actor.name(), "Mua " + tile.name() + " với giá " + tile.price() + " Tr.", "good");
        state.recordEvent("BUY", actor, null, tileIndex, -tile.price(), "Mua " + tile.name(), "Đầu tư bất động sản");
        if (tile.type() == TileType.PROPERTY && hasFullGroup(state, actor, tile.group())) {
            state.recordEvent("MONOPOLY_SET", actor, null, tileIndex, null, "Đủ bộ màu!", tile.name());
            state.addLog(actor.name(), "Hoàn thành trọn bộ màu tại " + tile.name() + " (×2 tiền thuê)!", "good");
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleSkipProperty(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.BUY_DECISION || state.pendingTile == null) {
            return ActionResult.rejected("INVALID_PHASE", "Hiện không có giao dịch mua đất.");
        }
        int tileIndex = state.pendingTile;
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        state.pendingTile = null;
        state.phase = Phase.MANAGE;
        state.addLog(actor.name(), "Bỏ qua không mua " + tile.name() + ".", "info");
        state.recordEvent("SKIP", actor, null, tileIndex, null, "Bỏ qua " + tile.name(), "Không mua đất");
        return ActionResult.ok(false);
    }

    private ActionResult handleBuildHouse(MonopolyState state, PlayerSlot actor, Integer tileIndex) {
        if (state.phase != Phase.ROLL && state.phase != Phase.MANAGE) {
            return ActionResult.rejected("INVALID_PHASE", "Không thể xây nhà lúc này.");
        }
        if (tileIndex == null || tileIndex < 0 || tileIndex >= VietnamMonopolyBoard.BOARD_SIZE) {
            return ActionResult.rejected("INVALID_TILE", "Ô đất không hợp lệ.");
        }
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        if (tile.type() != TileType.PROPERTY) {
            return ActionResult.rejected("NOT_BUILDABLE", "Chỉ có thể xây nhà trên ô thành phố.");
        }
        if (state.owners[tileIndex] != actor) {
            return ActionResult.rejected("NOT_OWNER", "Bạn không sở hữu ô đất này.");
        }
        if (!hasFullGroup(state, actor, tile.group())) {
            return ActionResult.rejected("NO_MONOPOLY", "Cần sở hữu trọn bộ màu để xây nhà.");
        }
        List<Integer> group = VietnamMonopolyBoard.groupTiles(tile.group());
        int minHouses = Integer.MAX_VALUE;
        for (int idx : group) {
            if (state.mortgaged[idx]) {
                return ActionResult.rejected("GROUP_MORTGAGED", "Không thể xây khi trong bộ màu có ô đang thế chấp.");
            }
            minHouses = Math.min(minHouses, state.houses[idx]);
        }
        int current = state.houses[tileIndex];
        if (current >= VietnamMonopolyBoard.HOTEL_LEVEL) {
            return ActionResult.rejected("MAX_LEVEL", "Ô đất đã có Khách sạn (cấp tối đa).");
        }
        if (current > minHouses) {
            return ActionResult.rejected("UNEVEN_BUILD", "Cần xây đều giữa các ô cùng màu (chênh lệch tối đa 1 cấp).");
        }
        PlayerState player = state.players.get(actor);
        if (player.cash < tile.houseCost()) {
            return ActionResult.rejected("INSUFFICIENT_FUNDS", "Không đủ " + tile.houseCost() + " Tr để xây dựng.");
        }
        player.cash -= tile.houseCost();
        state.houses[tileIndex] = current + 1;
        String built = state.houses[tileIndex] == VietnamMonopolyBoard.HOTEL_LEVEL ? "Khách sạn" : ("Nhà cấp " + state.houses[tileIndex]);
        state.addLog(actor.name(), "Xây " + built + " tại " + tile.name() + " (-" + tile.houseCost() + " Tr).", "good");
        state.recordEvent("BUILD", actor, null, tileIndex, -tile.houseCost(), "Xây " + built, tile.name());
        return ActionResult.ok(false);
    }

    private ActionResult handleSellHouse(MonopolyState state, PlayerSlot actor, Integer tileIndex) {
        if (state.phase != Phase.ROLL && state.phase != Phase.MANAGE
                && state.phase != Phase.BUY_DECISION && state.phase != Phase.DEBT) {
            return ActionResult.rejected("INVALID_PHASE", "Không thể bán nhà lúc này.");
        }
        if (tileIndex == null || tileIndex < 0 || tileIndex >= VietnamMonopolyBoard.BOARD_SIZE) {
            return ActionResult.rejected("INVALID_TILE", "Ô đất không hợp lệ.");
        }
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        if (tile.type() != TileType.PROPERTY || state.owners[tileIndex] != actor) {
            return ActionResult.rejected("NOT_OWNER", "Bạn không sở hữu ô đất này.");
        }
        int current = state.houses[tileIndex];
        if (current <= 0) {
            return ActionResult.rejected("NO_HOUSE", "Ô đất chưa có nhà để bán.");
        }
        int maxHouses = 0;
        for (int idx : VietnamMonopolyBoard.groupTiles(tile.group())) {
            maxHouses = Math.max(maxHouses, state.houses[idx]);
        }
        if (current < maxHouses) {
            return ActionResult.rejected("UNEVEN_SELL", "Cần bán nhà ở ô cao nhất trong bộ màu trước.");
        }
        int refund = tile.houseCost() / 2;
        state.houses[tileIndex] = current - 1;
        PlayerState player = state.players.get(actor);
        player.cash += refund;
        state.addLog(actor.name(), "Bán 1 công trình tại " + tile.name() + " (+" + refund + " Tr).", "info");
        state.recordEvent("SELL", actor, null, tileIndex, refund, "Bán công trình", tile.name());

        if (state.phase == Phase.DEBT && player.cash >= 0) {
            state.debtCreditor = null;
            state.phase = Phase.MANAGE;
            state.addLog(actor.name(), "Đã thanh toán đủ nợ!", "good");
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleMortgage(MonopolyState state, PlayerSlot actor, Integer tileIndex) {
        if (state.phase != Phase.ROLL && state.phase != Phase.MANAGE
                && state.phase != Phase.BUY_DECISION && state.phase != Phase.DEBT) {
            return ActionResult.rejected("INVALID_PHASE", "Không thể thế chấp lúc này.");
        }
        if (tileIndex == null || tileIndex < 0 || tileIndex >= VietnamMonopolyBoard.BOARD_SIZE) {
            return ActionResult.rejected("INVALID_TILE", "Ô đất không hợp lệ.");
        }
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        if (!VietnamMonopolyBoard.isBuyable(tile) || state.owners[tileIndex] != actor) {
            return ActionResult.rejected("NOT_OWNER", "Bạn không sở hữu ô đất này.");
        }
        if (state.mortgaged[tileIndex]) {
            return ActionResult.rejected("ALREADY_MORTGAGED", "Ô đất này đang được thế chấp.");
        }
        if (tile.type() == TileType.PROPERTY) {
            for (int idx : VietnamMonopolyBoard.groupTiles(tile.group())) {
                if (state.houses[idx] > 0) {
                    return ActionResult.rejected("HAS_HOUSES", "Cần bán hết nhà trong bộ màu trước khi thế chấp.");
                }
            }
        }
        state.mortgaged[tileIndex] = true;
        int gain = tile.mortgageValue();
        PlayerState player = state.players.get(actor);
        player.cash += gain;
        state.addLog(actor.name(), "Thế chấp " + tile.name() + " nhận +" + gain + " Tr.", "warn");
        state.recordEvent("MORTGAGE", actor, null, tileIndex, gain, "Thế chấp " + tile.name(), "Nhận tiền mặt tạm thời");

        if (state.phase == Phase.DEBT && player.cash >= 0) {
            state.debtCreditor = null;
            state.phase = Phase.MANAGE;
            state.addLog(actor.name(), "Đã thanh toán đủ nợ!", "good");
        }
        return ActionResult.ok(false);
    }

    private ActionResult handleUnmortgage(MonopolyState state, PlayerSlot actor, Integer tileIndex) {
        if (state.phase != Phase.ROLL && state.phase != Phase.MANAGE) {
            return ActionResult.rejected("INVALID_PHASE", "Không thể chuộc đất lúc này.");
        }
        if (tileIndex == null || tileIndex < 0 || tileIndex >= VietnamMonopolyBoard.BOARD_SIZE) {
            return ActionResult.rejected("INVALID_TILE", "Ô đất không hợp lệ.");
        }
        TileDef tile = VietnamMonopolyBoard.tile(tileIndex);
        if (!VietnamMonopolyBoard.isBuyable(tile) || state.owners[tileIndex] != actor) {
            return ActionResult.rejected("NOT_OWNER", "Bạn không sở hữu ô đất này.");
        }
        if (!state.mortgaged[tileIndex]) {
            return ActionResult.rejected("NOT_MORTGAGED", "Ô đất này chưa thế chấp.");
        }
        int cost = tile.unmortgageCost();
        PlayerState player = state.players.get(actor);
        if (player.cash < cost) {
            return ActionResult.rejected("INSUFFICIENT_FUNDS", "Cần " + cost + " Tr để chuộc lại " + tile.name() + ".");
        }
        player.cash -= cost;
        state.mortgaged[tileIndex] = false;
        state.addLog(actor.name(), "Chuộc lại " + tile.name() + " (-" + cost + " Tr).", "good");
        state.recordEvent("UNMORTGAGE", actor, null, tileIndex, -cost, "Chuộc lại " + tile.name(), "Khôi phục thu tiền thuê");
        return ActionResult.ok(false);
    }

    private ActionResult handleDeclareBankruptcy(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.DEBT) {
            return ActionResult.rejected("INVALID_PHASE", "Bạn chỉ có thể tuyên bố phá sản khi đang nợ.");
        }
        return declareBankruptcy(state, actor, GameWinReason.BANKRUPTCY);
    }

    @Override
    public ActionResult onPlayerEliminated(Object rawState, PlayerSlot eliminated, GameWinReason reason, Instant now) {
        MonopolyState state = (MonopolyState) rawState;
        if (state.phase == Phase.FINISHED || eliminated == null) {
            return ActionResult.noop();
        }
        PlayerState ps = state.players.get(eliminated);
        if (ps == null || ps.eliminated) {
            return ActionResult.noop();
        }
        state.debtCreditor = null;
        String label = switch (reason) {
            case RESIGN -> "đã đầu hàng và rời cuộc chơi";
            case FORFEIT_DISCONNECT -> "mất kết nối quá thời gian chờ";
            case TIMEOUT -> "hết thời gian lượt chơi";
            default -> "đã bị loại";
        };
        state.addLog(eliminated.name(), eliminated.name() + " " + label + " — tài sản trả về Ngân hàng.", "warn");
        return declareBankruptcy(state, eliminated, reason);
    }

    private ActionResult handleEndTurn(MonopolyState state, PlayerSlot actor) {
        if (state.phase != Phase.MANAGE) {
            return ActionResult.rejected("INVALID_PHASE", "Hãy hoàn tất bước hiện tại trước khi kết thúc lượt.");
        }
        PlayerState player = state.players.get(actor);
        if (state.extraRollPending && !player.inJail) {
            state.extraRollPending = false;
            state.phase = Phase.ROLL;
            state.addLog(actor.name(), "Được tung xúc xắc thêm một lượt do tung đôi!", "good");
            return ActionResult.ok(true);
        }
        return advanceToNextPlayer(state, actor);
    }

    private ActionResult advanceToNextPlayer(MonopolyState state, PlayerSlot actor) {
        state.turnCount++;
        state.doublesCount = 0;
        state.extraRollPending = false;
        state.pendingTile = null;
        state.debtCreditor = null;

        int prevIdx = state.currentTurnOrderIndex;
        int nextIdx = findNextActiveIndex(state, prevIdx);
        if (nextIdx == -1) {
            return finishByNetWorth(state);
        }

        boolean wrapped = nextIdx <= prevIdx;
        state.currentTurnOrderIndex = nextIdx;
        state.currentTurn = state.turnOrder.get(nextIdx);
        state.phase = Phase.ROLL;

        if (wrapped) {
            state.round++;
            if (state.maxRounds > 0 && state.round > state.maxRounds) {
                return finishByNetWorth(state);
            }
        }
        return ActionResult.ok(true);
    }

    private static int findNextActiveIndex(MonopolyState state, int fromIdx) {
        int n = state.turnOrder.size();
        for (int offset = 1; offset <= n; offset++) {
            int candidate = (fromIdx + offset) % n;
            PlayerSlot slot = state.turnOrder.get(candidate);
            PlayerState ps = state.players.get(slot);
            if (ps != null && !ps.eliminated) {
                return candidate;
            }
        }
        return -1;
    }

    private ActionResult finishByNetWorth(MonopolyState state) {
        int bestWorth = Integer.MIN_VALUE;
        PlayerSlot leader = null;
        boolean tied = false;
        for (PlayerSlot slot : state.turnOrder) {
            PlayerState ps = state.players.get(slot);
            if (ps == null || ps.eliminated) continue;
            int nw = netWorth(state, slot);
            if (nw > bestWorth) {
                bestWorth = nw;
                leader = slot;
                tied = false;
            } else if (nw == bestWorth) {
                tied = true;
            }
        }
        state.phase = Phase.FINISHED;
        state.currentTurn = null;
        state.round = state.maxRounds > 0 ? state.maxRounds : state.round;
        if (tied || leader == null) {
            state.addLog(null, "Hết số vòng! Nhiều người đồng hạng dẫn đầu với " + Math.max(0, bestWorth) + " Tr.", "info");
            return ActionResult.finished(null, GameWinReason.DRAW);
        }
        state.addLog(leader.name(), "Hết số vòng! " + leader.name() + " thắng với tổng tài sản " + bestWorth + " Tr.", "good");
        return ActionResult.finished(leader, GameWinReason.SCORE_HIGHER);
    }

    private ActionResult handleNegativeCash(MonopolyState state, PlayerSlot actor, PlayerSlot creditor) {
        PlayerState player = state.players.get(actor);
        if (player.cash >= 0) {
            return null;
        }
        int liquidatable = maxLiquidatableValue(state, actor);
        state.debtCreditor = creditor;
        if (player.cash + liquidatable < 0) {
            return declareBankruptcy(state, actor, GameWinReason.BANKRUPTCY);
        }
        state.phase = Phase.DEBT;
        state.extraRollPending = false;
        state.addLog(actor.name(), "Đang thiếu " + (-player.cash) + " Tr — hãy bán nhà hoặc thế chấp đất.", "warn");
        return ActionResult.ok(false);
    }

    private ActionResult declareBankruptcy(MonopolyState state, PlayerSlot loser, GameWinReason reason) {
        PlayerState loserState = state.players.get(loser);
        PlayerSlot creditor = (reason == GameWinReason.BANKRUPTCY) ? state.debtCreditor : null;
        PlayerState creditorState = creditor == null ? null : state.players.get(creditor);

        if (creditorState != null && !creditorState.eliminated) {
            int remainingCash = Math.max(0, loserState.cash);
            creditorState.cash += remainingCash;
            for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                if (state.owners[i] == loser) {
                    state.owners[i] = creditor;
                    state.houses[i] = 0;
                }
            }
            state.addLog(loser.name(), loser.name() + " phá sản! Toàn bộ tài sản chuyển cho " + creditor.name() + ".", "warn");
        } else {
            for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                if (state.owners[i] == loser) {
                    state.owners[i] = null;
                    state.houses[i] = 0;
                    state.mortgaged[i] = false;
                }
            }
            if (reason == GameWinReason.BANKRUPTCY) {
                state.addLog(loser.name(), loser.name() + " phá sản! Tài sản hoàn trả về Ngân hàng.", "warn");
            }
        }

        loserState.eliminated = true;
        loserState.cash = 0;
        loserState.inJail = false;
        loserState.jailTurns = 0;
        state.debtCreditor = null;
        state.recordEvent("BANKRUPT", loser, creditor, loserState.position, null, "Phá sản!", creditor != null ? "Tài sản chuyển cho " + creditor.name() : "Tài sản trả về Ngân hàng");

        List<PlayerSlot> survivors = new ArrayList<>();
        for (PlayerSlot slot : state.turnOrder) {
            PlayerState ps = state.players.get(slot);
            if (ps != null && !ps.eliminated) {
                survivors.add(slot);
            }
        }

        if (survivors.size() <= 1) {
            PlayerSlot winner = survivors.isEmpty() ? null : survivors.get(0);
            state.phase = Phase.FINISHED;
            state.currentTurn = null;
            state.pendingTile = null;
            if (winner != null) {
                state.addLog(winner.name(), winner.name() + " là người cuối cùng còn lại và giành chiến thắng!", "good");
            }
            return ActionResult.finished(winner, reason);
        }

        if (state.currentTurn == loser) {
            return advanceToNextPlayer(state, loser);
        }
        return ActionResult.ok(false);
    }

    private void sendToJail(MonopolyState state, PlayerSlot actor, String message) {
        PlayerState player = state.players.get(actor);
        int from = player.position;
        player.position = VietnamMonopolyBoard.JAIL_TILE;
        player.inJail = true;
        player.jailTurns = 0;
        state.doublesCount = 0;
        state.extraRollPending = false;
        state.pendingTile = null;
        state.phase = Phase.MANAGE;
        state.recordMove(actor, from, VietnamMonopolyBoard.JAIL_TILE, false, state.lastDice, false, true, "GO_TO_JAIL");
        state.addLog(actor.name(), message, "warn");
        state.recordEvent("JAIL", actor, null, VietnamMonopolyBoard.JAIL_TILE, null, "Vào Trại Tạm Giam!", message);
    }

    private int calculateRent(MonopolyState state, TileDef tile, PlayerSlot owner,
                              int railroadMultiplier, boolean forceTenXUtility) {
        int tileIndex = tile.index();
        if (tile.type() == TileType.RAILROAD) {
            int count = countOwnedInGroup(state, owner, "railroad");
            int base = tile.rents()[Math.min(Math.max(count - 1, 0), tile.rents().length - 1)];
            return base * railroadMultiplier;
        }
        if (tile.type() == TileType.UTILITY) {
            int count = countOwnedInGroup(state, owner, "utility");
            int diceSum = state.lastDice[0] + state.lastDice[1];
            int factor = (forceTenXUtility || count >= 2) ? 10 : 4;
            return diceSum * factor;
        }
        int level = state.houses[tileIndex];
        if (level > 0) {
            return tile.rents()[Math.min(level, tile.rents().length - 1)];
        }
        int base = tile.rents()[0];
        if (hasFullGroup(state, owner, tile.group())) {
            return base * 2;
        }
        return base;
    }

    private CardDef drawCard(MonopolyState state, boolean chance) {
        Deque<CardDef> deck = chance ? state.chanceDeck : state.communityDeck;
        if (deck.isEmpty()) {
            List<CardDef> source = new ArrayList<>(chance ? VietnamMonopolyBoard.chanceCards() : VietnamMonopolyBoard.communityCards());
            List<CardDef> held = chance ? state.heldChanceJailCards : state.heldCommunityJailCards;
            source.removeAll(held);
            Collections.shuffle(source, new Random(rng.nextLong()));
            deck.addAll(source);
        }
        CardDef card = deck.removeFirst();
        if (card.effect() != VietnamMonopolyBoard.CardEffect.GET_OUT_OF_JAIL) {
            deck.addLast(card);
        }
        return card;
    }

    private void returnJailCardToDeck(MonopolyState state) {
        if (!state.heldChanceJailCards.isEmpty()) {
            CardDef card = state.heldChanceJailCards.remove(0);
            state.chanceDeck.addLast(card);
        } else if (!state.heldCommunityJailCards.isEmpty()) {
            CardDef card = state.heldCommunityJailCards.remove(0);
            state.communityDeck.addLast(card);
        }
    }

    private static int nextTileOfType(int from, TileType type) {
        for (int step = 1; step < VietnamMonopolyBoard.BOARD_SIZE; step++) {
            int idx = (from + step) % VietnamMonopolyBoard.BOARD_SIZE;
            if (VietnamMonopolyBoard.tile(idx).type() == type) {
                return idx;
            }
        }
        return from;
    }

    private static boolean hasFullGroup(MonopolyState state, PlayerSlot owner, String group) {
        List<Integer> groupTiles = VietnamMonopolyBoard.groupTiles(group);
        if (groupTiles.isEmpty()) {
            return false;
        }
        for (int idx : groupTiles) {
            if (state.owners[idx] != owner) {
                return false;
            }
        }
        return true;
    }

    private static int countOwnedInGroup(MonopolyState state, PlayerSlot owner, String group) {
        int count = 0;
        for (int idx : VietnamMonopolyBoard.groupTiles(group)) {
            if (state.owners[idx] == owner) {
                count++;
            }
        }
        return count;
    }

    private static int ownedCount(MonopolyState state, PlayerSlot owner) {
        int count = 0;
        for (PlayerSlot slot : state.owners) {
            if (slot == owner) {
                count++;
            }
        }
        return count;
    }

    private static int maxLiquidatableValue(MonopolyState state, PlayerSlot owner) {
        int total = 0;
        for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
            if (state.owners[i] != owner) {
                continue;
            }
            TileDef tile = VietnamMonopolyBoard.tile(i);
            if (!state.mortgaged[i]) {
                total += tile.mortgageValue();
            }
            if (state.houses[i] > 0) {
                total += state.houses[i] * (tile.houseCost() / 2);
            }
        }
        return total;
    }

    static int netWorth(MonopolyState state, PlayerSlot owner) {
        int total = state.players.get(owner).cash;
        for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
            if (state.owners[i] != owner) {
                continue;
            }
            TileDef tile = VietnamMonopolyBoard.tile(i);
            total += state.mortgaged[i] ? tile.mortgageValue() : tile.price();
            if (state.houses[i] > 0) {
                total += state.houses[i] * (tile.houseCost() / 2);
            }
        }
        return total;
    }

    private static Integer readTileIndex(JsonNode payload) {
        if (payload == null || !payload.has("tileIndex") || !payload.get("tileIndex").isInt()) {
            return null;
        }
        return payload.get("tileIndex").asInt();
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        MonopolyState state = (MonopolyState) rawState;
        if (state.phase == Phase.FINISHED || state.currentTurn == null) {
            return ActionResult.noop();
        }
        PlayerSlot actor = state.currentTurn;
        PlayerState player = state.players.get(actor);
        if ((state.phase == Phase.BUY_DECISION || state.phase == Phase.MANAGE)
                && player.consecutiveTimeouts == 0) {
            player.consecutiveTimeouts++;
            state.pendingTile = null;
            state.extraRollPending = false;
            state.addLog(actor.name(), actor.name() + " hết giờ — hệ thống tự động kết thúc lượt.", "warn");
            return advanceToNextPlayer(state, actor);
        }
        state.debtCreditor = null;
        state.addLog(actor.name(), actor.name() + " hết thời gian lượt chơi — bị loại khỏi ván đấu.", "warn");
        return declareBankruptcy(state, actor, GameWinReason.TIMEOUT);
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        MonopolyState state = (MonopolyState) rawState;

        List<String> ownersList = new ArrayList<>(VietnamMonopolyBoard.BOARD_SIZE);
        List<Integer> housesList = new ArrayList<>(VietnamMonopolyBoard.BOARD_SIZE);
        List<Boolean> mortgagedList = new ArrayList<>(VietnamMonopolyBoard.BOARD_SIZE);
        for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
            ownersList.add(state.owners[i] == null ? null : state.owners[i].name());
            housesList.add(state.houses[i]);
            mortgagedList.add(state.mortgaged[i]);
        }

        Map<String, Object> playersMap = new LinkedHashMap<>();
        List<String> orderList = new ArrayList<>(state.turnOrder.size());
        for (PlayerSlot slot : state.turnOrder) {
            orderList.add(slot.name());
            PlayerState ps = state.players.get(slot);
            playersMap.put(slot.name(), ps.toView(ps.eliminated ? 0 : netWorth(state, slot), ownedCount(state, slot)));
        }

        List<Map<String, Object>> logsList = new ArrayList<>(state.logs.size());
        for (LogEntry entry : state.logs) {
            Map<String, Object> l = new LinkedHashMap<>();
            l.put("seq", entry.seq());
            l.put("actor", entry.actor());
            l.put("text", entry.text());
            l.put("tone", entry.tone());
            logsList.add(l);
        }

        List<Map<String, Object>> eventsList = new ArrayList<>(state.events.size());
        for (GameEvent evt : state.events) {
            eventsList.add(MonopolyState.eventToMap(evt));
        }

        Map<String, Object> view = new HashMap<>();
        view.put("phase", state.phase.name());
        view.put("round", state.round);
        view.put("maxRounds", state.maxRounds);
        view.put("botSpeed", state.botSpeed.name());
        view.put("turnCount", state.turnCount);
        view.put("turnOrder", orderList);
        view.put("dice", List.of(state.lastDice[0], state.lastDice[1]));
        view.put("doublesCount", state.doublesCount);
        view.put("extraRollPending", state.extraRollPending);
        view.put("rollSeq", state.rollSeq);
        view.put("pendingTile", state.pendingTile);
        view.put("players", playersMap);
        view.put("owners", ownersList);
        view.put("houses", housesList);
        view.put("mortgaged", mortgagedList);
        view.put("lastMove", state.lastMove);
        view.put("lastCard", state.lastCard);
        view.put("lastEvent", state.lastEvent);
        view.put("events", eventsList);
        view.put("logs", logsList);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((MonopolyState) rawState).currentTurn;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        MonopolyState state = (MonopolyState) rawState;
        PlayerState p1 = state.players.get(PlayerSlot.P1);
        PlayerState p2 = state.players.get(PlayerSlot.P2);
        int s1 = (p1 == null || p1.eliminated) ? 0 : netWorth(state, PlayerSlot.P1);
        int s2 = (p2 == null || p2.eliminated) ? 0 : netWorth(state, PlayerSlot.P2);
        return new int[]{s1, s2};
    }

    @Override
    public Map<PlayerSlot, Integer> inMatchScoresBySlot(Object rawState) {
        MonopolyState state = (MonopolyState) rawState;
        Map<PlayerSlot, Integer> map = new EnumMap<>(PlayerSlot.class);
        for (PlayerSlot slot : state.turnOrder) {
            PlayerState ps = state.players.get(slot);
            map.put(slot, (ps == null || ps.eliminated) ? 0 : netWorth(state, slot));
        }
        return map;
    }
}
