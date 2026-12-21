package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard.TileDef;
import com.lofi.studyroombackend.game.games.VietnamMonopolyBoard.TileType;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.random.RandomGenerator;

@Component
public class MonopolyBotStrategy implements GameBotStrategy {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Set<String> HIGH_VALUE_GROUPS = Set.of("amber", "vermilion", "gold", "jade", "indigo", "railroad");
    private static final int MAX_MANAGE_STEPS_PER_TURN = 5;
    private static final long MIN_DELAY_MS = 550L;
    private static final long MAX_DELAY_MS = 6800L;

    @Override
    public GameType type() {
        return GameType.MONOPOLY;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Optional<BotDecision> decide(
            Map<String, Object> view,
            PlayerSlot botSlot,
            BotDifficulty difficulty,
            Map<String, Object> memory,
            RandomGenerator rng
    ) {
        String phase = String.valueOf(view.getOrDefault("phase", ""));
        Map<String, Object> players = (Map<String, Object>) view.get("players");
        if (players == null) return Optional.empty();
        Map<String, Object> me = (Map<String, Object>) players.get(botSlot.name());
        if (me == null || Boolean.TRUE.equals(me.get("eliminated"))) return Optional.empty();

        int cash = asInt(me.get("cash"), 0);
        boolean inJail = Boolean.TRUE.equals(me.get("inJail"));
        int jailCards = asInt(me.get("jailCards"), 0);
        List<String> owners = (List<String>) view.getOrDefault("owners", List.of());
        List<Integer> houses = (List<Integer>) view.getOrDefault("houses", List.of());
        List<Boolean> mortgaged = (List<Boolean>) view.getOrDefault("mortgaged", List.of());

        int doublesCount = asInt(view.get("doublesCount"), 0);
        String botSpeed = String.valueOf(view.getOrDefault("botSpeed", "NORMAL"));
        double speedMultiplier = switch (botSpeed) {
            case "RELAXED" -> 1.40;
            case "FAST" -> 0.62;
            default -> 1.00;
        };

        long animationWaitMs = computeAnimationWaitMs(view, botSlot, memory);

        if ("ROLL".equals(phase)) {
            memory.put("manageSteps", 0);
            if (inJail) {
                long jailDelay = scaleDelay(1250L + rng.nextInt(320), speedMultiplier);
                if (jailCards > 0) {
                    return Optional.of(new BotDecision("USE_JAIL_CARD", null, jailDelay));
                }
                boolean payFine = switch (difficulty) {
                    case EASY -> cash >= 300 && rng.nextDouble() < 0.35;
                    case MEDIUM -> cash >= 250;
                    case HARD -> cash >= 180;
                };
                if (payFine) {
                    return Optional.of(new BotDecision("PAY_JAIL_FINE", null, jailDelay));
                }
            }
            long rollBase = doublesCount > 0
                    ? 1650L + rng.nextInt(350)
                    : 1450L + rng.nextInt(400);
            return Optional.of(new BotDecision("ROLL_DICE", null, scaleDelay(rollBase, speedMultiplier)));
        }

        if ("BUY_DECISION".equals(phase)) {
            long buyDelay = scaleDelay(animationWaitMs + 1100L + rng.nextInt(420), speedMultiplier);
            Integer pendingTile = view.get("pendingTile") instanceof Number n ? n.intValue() : null;
            if (pendingTile == null) {
                return Optional.of(new BotDecision("SKIP_PROPERTY", null, buyDelay));
            }
            TileDef tile = VietnamMonopolyBoard.tile(pendingTile);
            boolean buy = shouldBuy(tile, botSlot, cash, owners, difficulty, rng);
            return Optional.of(new BotDecision(buy ? "BUY_PROPERTY" : "SKIP_PROPERTY", null, buyDelay));
        }

        if ("DEBT".equals(phase)) {
            long debtDelay = scaleDelay(animationWaitMs + 1050L + rng.nextInt(300), speedMultiplier);
            // Try selling highest house in a group first
            for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                if (!botSlot.name().equals(getStr(owners, i))) continue;
                int h = getInt(houses, i);
                if (h <= 0) continue;
                TileDef tile = VietnamMonopolyBoard.tile(i);
                int maxInGroup = maxHousesInGroup(tile.group(), houses);
                if (h >= maxInGroup) {
                    return Optional.of(new BotDecision("SELL_HOUSE", tilePayload(i), debtDelay));
                }
            }
            // Otherwise mortgage lowest-value unmortgaged property with 0 group houses
            List<Integer> candidates = new ArrayList<>();
            for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                if (!botSlot.name().equals(getStr(owners, i))) continue;
                if (getBool(mortgaged, i)) continue;
                TileDef tile = VietnamMonopolyBoard.tile(i);
                if (tile.type() == TileType.PROPERTY && groupHasHouses(tile.group(), houses)) continue;
                candidates.add(i);
            }
            if (!candidates.isEmpty()) {
                candidates.sort(Comparator.comparingInt(idx -> VietnamMonopolyBoard.tile(idx).price()));
                return Optional.of(new BotDecision("MORTGAGE", tilePayload(candidates.get(0)), debtDelay));
            }
            return Optional.of(new BotDecision("DECLARE_BANKRUPTCY", null, debtDelay));
        }

        if ("MANAGE".equals(phase)) {
            int steps = asInt(memory.get("manageSteps"), 0);
            if (steps < MAX_MANAGE_STEPS_PER_TURN) {
                int reserve = switch (difficulty) {
                    case EASY -> 420;
                    case MEDIUM -> 280;
                    case HARD -> 180;
                };

                // Build houses on completed monopolies
                if (difficulty != BotDifficulty.EASY || rng.nextDouble() < 0.4) {
                    Integer buildTarget = findBestBuildTile(botSlot, cash, reserve, owners, houses, mortgaged, difficulty);
                    if (buildTarget != null) {
                        memory.put("manageSteps", steps + 1);
                        long buildDelay = scaleDelay(animationWaitMs + 1200L + rng.nextInt(320), speedMultiplier);
                        return Optional.of(new BotDecision("BUILD_HOUSE", tilePayload(buildTarget), buildDelay));
                    }
                }

                // Unmortgage when flush with cash
                if (difficulty != BotDifficulty.EASY) {
                    for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
                        if (!botSlot.name().equals(getStr(owners, i)) || !getBool(mortgaged, i)) continue;
                        TileDef tile = VietnamMonopolyBoard.tile(i);
                        if (cash >= tile.unmortgageCost() + reserve) {
                            memory.put("manageSteps", steps + 1);
                            long unmortgageDelay = scaleDelay(animationWaitMs + 1200L + rng.nextInt(320), speedMultiplier);
                            return Optional.of(new BotDecision("UNMORTGAGE", tilePayload(i), unmortgageDelay));
                        }
                    }
                }
            }
            long endTurnDelay = scaleDelay(animationWaitMs + 1150L + rng.nextInt(320), speedMultiplier);
            return Optional.of(new BotDecision("END_TURN", null, endTurnDelay));
        }

        return Optional.empty();
    }

    private static long scaleDelay(long rawMs, double multiplier) {
        long scaled = Math.round(rawMs * multiplier);
        return Math.max(MIN_DELAY_MS, Math.min(MAX_DELAY_MS, scaled));
    }

    @SuppressWarnings("unchecked")
    private static long computeAnimationWaitMs(Map<String, Object> view, PlayerSlot botSlot, Map<String, Object> memory) {
        long waitMs = 0L;
        Object rawMove = view.get("lastMove");
        if (rawMove instanceof Map<?, ?> moveObj) {
            Map<String, Object> lastMove = (Map<String, Object>) moveObj;
            long moveSeq = asLong(lastMove.get("seq"), 0L);
            long seenMoveSeq = asLong(memory.get("seenMoveSeq"), 0L);
            if (moveSeq > seenMoveSeq && botSlot.name().equals(lastMove.get("actor"))) {
                memory.put("seenMoveSeq", moveSeq);
                boolean sentToJail = Boolean.TRUE.equals(lastMove.get("sentToJail"));
                String reason = String.valueOf(lastMove.getOrDefault("reason", ""));
                int steps;
                if (sentToJail || "JAIL_STAY".equals(reason)) {
                    steps = 0;
                } else {
                    int from = asInt(lastMove.get("from"), 0);
                    int to = asInt(lastMove.get("to"), 0);
                    steps = "CARD_BACK".equals(reason)
                            ? Math.floorMod(from - to, VietnamMonopolyBoard.BOARD_SIZE)
                            : Math.floorMod(to - from, VietnamMonopolyBoard.BOARD_SIZE);
                    steps = Math.min(16, steps);
                }
                long diceMs = 720L;
                long hopMs = steps > 0 ? Math.min(2400L, steps * 195L) : 320L;
                waitMs += diceMs + hopMs;
            }
        }

        Object rawCard = view.get("lastCard");
        if (rawCard instanceof Map<?, ?> cardObj) {
            Map<String, Object> lastCard = (Map<String, Object>) cardObj;
            long cardSeq = asLong(lastCard.get("seq"), 0L);
            long seenCardSeq = asLong(memory.get("seenCardSeq"), 0L);
            if (cardSeq > seenCardSeq && botSlot.name().equals(lastCard.get("actor"))) {
                memory.put("seenCardSeq", cardSeq);
                waitMs += 2000L;
            }
        }

        return waitMs;
    }

    private static boolean shouldBuy(TileDef tile, PlayerSlot slot, int cash,
                                     List<String> owners, BotDifficulty difficulty, RandomGenerator rng) {
        if (cash < tile.price()) return false;
        int remaining = cash - tile.price();
        return switch (difficulty) {
            case EASY -> remaining >= 140 && rng.nextDouble() < 0.65;
            case MEDIUM -> remaining >= 80;
            case HARD -> {
                boolean completesGroup = wouldCompleteGroup(tile, slot, owners);
                if (completesGroup) yield remaining >= 0;
                if (wouldBlockOpponentGroup(tile, slot, owners)) yield remaining >= 20;
                if (HIGH_VALUE_GROUPS.contains(tile.group())) yield remaining >= 40;
                yield remaining >= 120;
            }
        };
    }

    private static boolean wouldBlockOpponentGroup(TileDef tile, PlayerSlot slot, List<String> owners) {
        if (tile.group() == null) return false;
        String opponent = null;
        for (int idx : VietnamMonopolyBoard.groupTiles(tile.group())) {
            if (idx == tile.index()) continue;
            String owner = getStr(owners, idx);
            if (owner == null || slot.name().equals(owner)) return false;
            if (opponent == null) {
                opponent = owner;
            } else if (!opponent.equals(owner)) {
                return false;
            }
        }
        return opponent != null;
    }

    private static boolean wouldCompleteGroup(TileDef tile, PlayerSlot slot, List<String> owners) {
        if (tile.group() == null) return false;
        for (int idx : VietnamMonopolyBoard.groupTiles(tile.group())) {
            if (idx == tile.index()) continue;
            if (!slot.name().equals(getStr(owners, idx))) return false;
        }
        return true;
    }

    private static Integer findBestBuildTile(PlayerSlot slot, int cash, int reserve,
                                             List<String> owners, List<Integer> houses,
                                             List<Boolean> mortgaged, BotDifficulty difficulty) {
        List<Integer> candidates = new ArrayList<>();
        for (int i = 0; i < VietnamMonopolyBoard.BOARD_SIZE; i++) {
            TileDef tile = VietnamMonopolyBoard.tile(i);
            if (tile.type() != TileType.PROPERTY) continue;
            if (!slot.name().equals(getStr(owners, i))) continue;
            if (!ownsFullGroup(tile.group(), slot, owners)) continue;
            if (groupHasMortgaged(tile.group(), mortgaged)) continue;
            int h = getInt(houses, i);
            if (h >= VietnamMonopolyBoard.HOTEL_LEVEL) continue;
            if (h > minHousesInGroup(tile.group(), houses)) continue;
            if (cash - tile.houseCost() < reserve) continue;
            candidates.add(i);
        }
        if (candidates.isEmpty()) return null;
        if (difficulty == BotDifficulty.HARD) {
            candidates.sort(Comparator.comparingInt((Integer idx) -> {
                TileDef t = VietnamMonopolyBoard.tile(idx);
                int h = getInt(houses, idx);
                int bonus = HIGH_VALUE_GROUPS.contains(t.group()) ? 1000 : 0;
                int sweetSpot = h < 3 ? 300 : 0;
                return -(bonus + sweetSpot + t.price());
            }));
        }
        return candidates.get(0);
    }

    private static boolean ownsFullGroup(String group, PlayerSlot slot, List<String> owners) {
        List<Integer> tiles = VietnamMonopolyBoard.groupTiles(group);
        return !tiles.isEmpty() && tiles.stream().allMatch(idx -> slot.name().equals(getStr(owners, idx)));
    }

    private static boolean groupHasMortgaged(String group, List<Boolean> mortgaged) {
        return VietnamMonopolyBoard.groupTiles(group).stream().anyMatch(idx -> getBool(mortgaged, idx));
    }

    private static boolean groupHasHouses(String group, List<Integer> houses) {
        return VietnamMonopolyBoard.groupTiles(group).stream().anyMatch(idx -> getInt(houses, idx) > 0);
    }

    private static int minHousesInGroup(String group, List<Integer> houses) {
        int min = Integer.MAX_VALUE;
        for (int idx : VietnamMonopolyBoard.groupTiles(group)) {
            min = Math.min(min, getInt(houses, idx));
        }
        return min;
    }

    private static int maxHousesInGroup(String group, List<Integer> houses) {
        int max = 0;
        for (int idx : VietnamMonopolyBoard.groupTiles(group)) {
            max = Math.max(max, getInt(houses, idx));
        }
        return max;
    }

    private static ObjectNode tilePayload(int tileIndex) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("tileIndex", tileIndex);
        return node;
    }

    private static String getStr(List<String> list, int i) {
        return (list != null && i >= 0 && i < list.size()) ? list.get(i) : null;
    }

    private static int getInt(List<Integer> list, int i) {
        return (list != null && i >= 0 && i < list.size() && list.get(i) != null) ? list.get(i) : 0;
    }

    private static boolean getBool(List<Boolean> list, int i) {
        return list != null && i >= 0 && i < list.size() && Boolean.TRUE.equals(list.get(i));
    }

    private static int asInt(Object v, int fallback) {
        return v instanceof Number n ? n.intValue() : fallback;
    }

    private static long asLong(Object v, long fallback) {
        return v instanceof Number n ? n.longValue() : fallback;
    }
}
