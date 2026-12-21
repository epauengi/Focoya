package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.random.RandomGenerator;

@Component
public class WerewolfBotStrategy implements GameBotStrategy {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final List<String> VILLAGE_LINES = List.of(
            "Đêm qua yên bình quá, cảm ơn Bảo Vệ nhé!",
            "Mình nghi %s có gì đó đáng ngờ...",
            "Mọi người bình tĩnh phân tích kỹ trước khi vote nhé.",
            "Tiên Tri có tín hiệu gì cho cả làng không?"
    );

    private static final List<String> WOLF_LINES = List.of(
            "Mình thấy %s khá im lặng, đáng nghi đấy!",
            "Tớ nghĩ nên bỏ qua hôm nay hoặc soi kỹ hơn.",
            "Đừng vội vote nhầm người tốt nhé cả nhà!"
    );

    @Override
    public GameType type() {
        return GameType.WEREWOLF;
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
        int round = view.get("round") instanceof Number n ? n.intValue() : 1;
        Map<String, Object> players = (Map<String, Object>) view.getOrDefault("players", Map.of());
        Map<String, Object> me = (Map<String, Object>) players.get(botSlot.name());
        if (me == null) return Optional.empty();
        boolean isAlive = Boolean.TRUE.equals(me.get("alive"));
        String myRole = String.valueOf(view.getOrDefault("myRole", "VILLAGER"));

        if ("HUNTER_SHOT".equals(phase)) {
            if (!botSlot.name().equals(view.get("hunterSlot"))) return Optional.empty();
            List<String> targets = aliveOthers(players, botSlot);
            if (targets.isEmpty()) return Optional.empty();
            String pick = targets.get(rng.nextInt(targets.size()));
            return Optional.of(new BotDecision("HUNTER_FIRE", targetPayload(pick), 1800L + rng.nextInt(1200)));
        }

        if (!isAlive) return Optional.empty();

        if ("NIGHT".equals(phase)) {
            if (Boolean.TRUE.equals(view.get("myActionSubmitted"))) return Optional.empty();
            long delay = 1400L + rng.nextInt(2600);
            if ("WOLF".equals(myRole)) {
                List<String> nonWolves = aliveNonWolves(players, botSlot);
                List<String> pool = nonWolves.isEmpty() ? aliveOthers(players, botSlot) : nonWolves;
                if (pool.isEmpty()) return Optional.of(new BotDecision("NIGHT_READY", null, delay));
                return Optional.of(new BotDecision("NIGHT_ACTION", targetPayload(pool.get(rng.nextInt(pool.size()))), delay));
            }
            if ("SEER".equals(myRole)) {
                Map<String, String> known = (Map<String, String>) view.getOrDefault("seerResults", Map.of());
                List<String> unknown = aliveOthers(players, botSlot).stream()
                        .filter(s -> !known.containsKey(s))
                        .toList();
                List<String> pool = unknown.isEmpty() ? aliveOthers(players, botSlot) : unknown;
                if (pool.isEmpty()) return Optional.of(new BotDecision("NIGHT_READY", null, delay));
                return Optional.of(new BotDecision("NIGHT_ACTION", targetPayload(pool.get(rng.nextInt(pool.size()))), delay));
            }
            if ("GUARD".equals(myRole)) {
                String lastGuard = view.get("lastGuardTarget") instanceof String s ? s : null;
                List<String> allAlive = aliveAll(players);
                List<String> pool = allAlive.stream().filter(s -> !s.equals(lastGuard)).toList();
                if (pool.isEmpty()) pool = allAlive;
                if (pool.isEmpty()) return Optional.of(new BotDecision("NIGHT_READY", null, delay));
                return Optional.of(new BotDecision("NIGHT_ACTION", targetPayload(pool.get(rng.nextInt(pool.size()))), delay));
            }
            // VILLAGER / HUNTER simply confirm night ready deterministically
            return Optional.of(new BotDecision("NIGHT_READY", null, 900L + rng.nextInt(1400)));
        }

        if ("DAY_DISCUSS".equals(phase)) {
            String spokeKey = "spokeRound:" + round;
            if (!Boolean.TRUE.equals(memory.get(spokeKey)) && rng.nextDouble() < 0.72) {
                memory.put(spokeKey, true);
                String line = composeLine(view, botSlot, myRole, players, rng);
                ObjectNode payload = MAPPER.createObjectNode();
                payload.put("text", line);
                return Optional.of(new BotDecision("SPEAK", payload, 1500L + rng.nextInt(3200)));
            }
            if (!Boolean.TRUE.equals(view.get("myDiscussReady"))) {
                return Optional.of(new BotDecision("END_DISCUSS", null, 4500L + rng.nextInt(3500)));
            }
            return Optional.empty();
        }

        if ("DAY_VOTE".equals(phase)) {
            if (Boolean.TRUE.equals(view.get("myVoted"))) return Optional.empty();
            long delay = 1600L + rng.nextInt(2800);
            String target = chooseVoteTarget(view, botSlot, myRole, players, difficulty, rng);
            return Optional.of(new BotDecision("CAST_VOTE", targetPayload(target), delay));
        }

        return Optional.empty();
    }

    @SuppressWarnings("unchecked")
    private static String chooseVoteTarget(
            Map<String, Object> view,
            PlayerSlot botSlot,
            String myRole,
            Map<String, Object> players,
            BotDifficulty difficulty,
            RandomGenerator rng
    ) {
        if ("SEER".equals(myRole)) {
            Map<String, String> known = (Map<String, String>) view.getOrDefault("seerResults", Map.of());
            for (Map.Entry<String, String> e : known.entrySet()) {
                if ("WOLF".equals(e.getValue())) {
                    Map<String, Object> p = (Map<String, Object>) players.get(e.getKey());
                    if (p != null && Boolean.TRUE.equals(p.get("alive"))) {
                        return e.getKey();
                    }
                }
            }
        }
        if ("WOLF".equals(myRole)) {
            List<String> nonWolves = aliveNonWolves(players, botSlot);
            if (!nonWolves.isEmpty()) {
                return nonWolves.get(rng.nextInt(nonWolves.size()));
            }
        }
        List<String> others = aliveOthers(players, botSlot);
        if (others.isEmpty() || (difficulty == BotDifficulty.EASY && rng.nextDouble() < 0.3)) {
            return "SKIP";
        }
        return others.get(rng.nextInt(others.size()));
    }

    @SuppressWarnings("unchecked")
    private static String composeLine(
            Map<String, Object> view,
            PlayerSlot botSlot,
            String myRole,
            Map<String, Object> players,
            RandomGenerator rng
    ) {
        List<String> others = aliveOthers(players, botSlot);
        String target = others.isEmpty() ? "ai đó" : others.get(rng.nextInt(others.size()));
        if ("SEER".equals(myRole)) {
            Map<String, String> known = (Map<String, String>) view.getOrDefault("seerResults", Map.of());
            for (Map.Entry<String, String> e : known.entrySet()) {
                Map<String, Object> p = (Map<String, Object>) players.get(e.getKey());
                if (p != null && Boolean.TRUE.equals(p.get("alive")) && "WOLF".equals(e.getValue())) {
                    return "Mình là Tiên Tri! " + e.getKey() + " chính là MA SÓI!";
                }
            }
        }
        List<String> pool = "WOLF".equals(myRole) ? WOLF_LINES : VILLAGE_LINES;
        String tpl = pool.get(rng.nextInt(pool.size()));
        return String.format(tpl, target);
    }

    @SuppressWarnings("unchecked")
    private static List<String> aliveAll(Map<String, Object> players) {
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, Object> e : players.entrySet()) {
            Map<String, Object> p = (Map<String, Object>) e.getValue();
            if (Boolean.TRUE.equals(p.get("alive"))) out.add(e.getKey());
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static List<String> aliveOthers(Map<String, Object> players, PlayerSlot self) {
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, Object> e : players.entrySet()) {
            if (self.name().equals(e.getKey())) continue;
            Map<String, Object> p = (Map<String, Object>) e.getValue();
            if (Boolean.TRUE.equals(p.get("alive"))) out.add(e.getKey());
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static List<String> aliveNonWolves(Map<String, Object> players, PlayerSlot self) {
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, Object> e : players.entrySet()) {
            if (self.name().equals(e.getKey())) continue;
            Map<String, Object> p = (Map<String, Object>) e.getValue();
            if (Boolean.TRUE.equals(p.get("alive")) && !"WOLF".equals(p.get("role"))) {
                out.add(e.getKey());
            }
        }
        return out;
    }

    private static ObjectNode targetPayload(String target) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("target", target);
        return node;
    }
}
