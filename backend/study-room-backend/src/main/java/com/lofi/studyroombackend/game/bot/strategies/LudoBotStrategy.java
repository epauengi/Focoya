package com.lofi.studyroombackend.game.bot.strategies;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lofi.studyroombackend.game.bot.BotDecision;
import com.lofi.studyroombackend.game.bot.BotDifficulty;
import com.lofi.studyroombackend.game.bot.GameBotStrategy;
import com.lofi.studyroombackend.game.engine.GameType;
import com.lofi.studyroombackend.game.engine.PlayerSlot;
import com.lofi.studyroombackend.game.games.LudoGameEngine;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.random.RandomGenerator;

@Component
public class LudoBotStrategy implements GameBotStrategy {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public GameType type() {
        return GameType.LUDO;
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
        String botSpeed = String.valueOf(view.getOrDefault("botSpeed", "NORMAL"));
        double mult = switch (botSpeed) {
            case "RELAXED" -> 1.38;
            case "FAST" -> 0.62;
            default -> 1.0;
        };

        long animWait = computeAnimWaitMs(view, botSlot, memory);

        if ("ROLL".equals(phase)) {
            long delay = clamp(Math.round((animWait + 980L + rng.nextInt(320)) * mult));
            return Optional.of(new BotDecision("ROLL_DICE", null, delay));
        }

        if ("MOVE".equals(phase)) {
            List<Integer> movable = (List<Integer>) view.getOrDefault("movablePawns", List.of());
            if (movable.isEmpty()) return Optional.empty();

            int die = view.get("currentDie") instanceof Number n ? n.intValue() : 1;
            int chosen;
            if (difficulty == BotDifficulty.EASY && rng.nextDouble() < 0.45) {
                chosen = movable.get(rng.nextInt(movable.size()));
            } else {
                chosen = scoreBestPawn(view, botSlot, movable, die, difficulty);
            }
            ObjectNode payload = MAPPER.createObjectNode();
            payload.put("pawnIndex", chosen);
            long delay = clamp(Math.round((animWait + 820L + rng.nextInt(320)) * mult));
            return Optional.of(new BotDecision("MOVE_PAWN", payload, delay));
        }

        return Optional.empty();
    }

    @SuppressWarnings("unchecked")
    private static int scoreBestPawn(
            Map<String, Object> view,
            PlayerSlot botSlot,
            List<Integer> movable,
            int die,
            BotDifficulty difficulty
    ) {
        Map<String, Object> players = (Map<String, Object>) view.getOrDefault("players", Map.of());
        Map<String, Object> me = (Map<String, Object>) players.getOrDefault(botSlot.name(), Map.of());
        List<Integer> myPawns = (List<Integer>) me.getOrDefault("pawns", List.of());
        int best = movable.get(0);
        int bestScore = Integer.MIN_VALUE;

        for (int idx : movable) {
            int from = idx < myPawns.size() ? myPawns.get(idx) : LudoGameEngine.YARD_PROGRESS;
            int to = from == LudoGameEngine.YARD_PROGRESS ? 0 : from + die;
            int score = to * 2;
            if (to == LudoGameEngine.FINISH_PROGRESS) score += 1200;
            if (to > LudoGameEngine.HOME_ENTRY_PROGRESS) score += 320;
            if (from == LudoGameEngine.YARD_PROGRESS) score += (difficulty == BotDifficulty.HARD ? 380 : 280);

            int globalTo = LudoGameEngine.globalCell(botSlot, to);
            if (globalTo >= 0 && LudoGameEngine.SAFE_CELLS.contains(globalTo)) {
                score += 180;
            }
            if (globalTo >= 0 && !LudoGameEngine.SAFE_CELLS.contains(globalTo)) {
                for (Map.Entry<String, Object> entry : players.entrySet()) {
                    if (botSlot.name().equals(entry.getKey())) continue;
                    Map<String, Object> other = (Map<String, Object>) entry.getValue();
                    if (Boolean.TRUE.equals(other.get("eliminated"))) continue;
                    PlayerSlot otherSlot = PlayerSlot.valueOf(entry.getKey());
                    List<Integer> opawns = (List<Integer>) other.getOrDefault("pawns", List.of());
                    for (int op : opawns) {
                        if (op >= 0 && op <= LudoGameEngine.HOME_ENTRY_PROGRESS
                                && LudoGameEngine.globalCell(otherSlot, op) == globalTo) {
                            score += 750;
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

    @SuppressWarnings("unchecked")
    private static long computeAnimWaitMs(Map<String, Object> view, PlayerSlot botSlot, Map<String, Object> memory) {
        long wait = 0L;
        if (view.get("lastMove") instanceof Map<?, ?> move) {
            long seq = move.get("seq") instanceof Number n ? n.longValue() : 0L;
            long seen = memory.get("seenMoveSeq") instanceof Number n ? n.longValue() : 0L;
            if (seq > seen && botSlot.name().equals(move.get("actor"))) {
                memory.put("seenMoveSeq", seq);
                int die = move.get("die") instanceof Number n ? n.intValue() : 1;
                boolean captured = Boolean.TRUE.equals(move.get("captured"));
                wait += Math.min(1800L, die * 190L) + (captured ? 550L : 200L);
            }
        }
        return wait;
    }

    private static long clamp(long ms) {
        return Math.max(450L, Math.min(4800L, ms));
    }
}
