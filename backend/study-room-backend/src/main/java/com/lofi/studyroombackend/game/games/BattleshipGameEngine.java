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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 10x10 Battleship inspired by kbennett2000/lan-games.
 * Never leaks un-sunk enemy ship coordinates in toPublicView().
 */
@Component
public class BattleshipGameEngine implements GameEngine {
    public static final int GRID_SIZE = 10;
    public static final int SETUP_SECONDS = 60;
    public static final int TOTAL_SHIP_CELLS = 17;
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final Map<String, Integer> FLEET_SPEC = new LinkedHashMap<>();
    static {
        FLEET_SPEC.put("CARRIER", 5);
        FLEET_SPEC.put("BATTLESHIP", 4);
        FLEET_SPEC.put("CRUISER", 3);
        FLEET_SPEC.put("SUBMARINE", 3);
        FLEET_SPEC.put("DESTROYER", 2);
    }

    public record ShipPlacement(String id, int row, int col, boolean horizontal, int size) {
        boolean occupies(int r, int c) {
            if (horizontal) {
                return r == row && c >= col && c < col + size;
            }
            return c == col && r >= row && r < row + size;
        }

        boolean isSunk(int[][] shotsOnFleet) {
            for (int i = 0; i < size; i++) {
                int r = horizontal ? row : row + i;
                int c = horizontal ? col + i : col;
                if (shotsOnFleet[r][c] != 2) {
                    return false;
                }
            }
            return true;
        }
    }

    public static final class BattleshipState {
        private String phase = "SETUP";
        private Long setupDeadlineEpochMs;
        private List<ShipPlacement> shipsP1;
        private List<ShipPlacement> shipsP2;
        private final int[][] shotsOnP1 = new int[GRID_SIZE][GRID_SIZE]; // 0=none, 1=miss, 2=hit
        private final int[][] shotsOnP2 = new int[GRID_SIZE][GRID_SIZE];
        private int hitsByP1;
        private int hitsByP2;
        private final PlayerSlot startingPlayer;
        private PlayerSlot currentTurn;
        private Map<String, Object> lastShot;

        public BattleshipState(PlayerSlot startingPlayer, Instant now) {
            this.startingPlayer = startingPlayer;
            this.setupDeadlineEpochMs = now.plusSeconds(SETUP_SECONDS).toEpochMilli();
        }
    }

    @Override
    public GameType type() {
        return GameType.BATTLESHIP;
    }

    @Override
    public GameCatalogEntry catalogEntry() {
        return new GameCatalogEntry(
                GameType.BATTLESHIP,
                "Bắn thuyền (Battleship)",
                "Chiến thuật",
                "Dàn 5 chiến hạm trên vùng biển 10×10 và truy tìm hạm đội đối thủ.",
                GameMode.TURN_BASED,
                "4–6 phút",
                true,
                25,
                List.of(15, 25, 35, 45),
                Map.of()
        );
    }

    @Override
    public boolean hasHiddenState() {
        return true;
    }

    @Override
    public Map<String, Object> validateAndNormalizeConfig(Map<String, Object> rawConfig) {
        return Map.of();
    }

    @Override
    public Object createInitialState(Map<String, Object> config, PlayerSlot startingPlayer, Instant now) {
        return new BattleshipState(startingPlayer, now);
    }

    @Override
    public ActionResult applyAction(Object rawState, PlayerSlot actor, String actionType, JsonNode payload, Instant now) {
        BattleshipState state = (BattleshipState) rawState;
        if ("SETUP".equals(state.phase)) {
            List<ShipPlacement> placed;
            if ("AUTO_PLACE".equals(actionType)) {
                placed = generateRandomFleet();
            } else if ("PLACE_FLEET".equals(actionType)) {
                placed = parseAndValidateFleet(payload);
                if (placed == null) {
                    return ActionResult.rejected("INVALID_FLEET", "Đội hình 5 tàu không hợp lệ hoặc bị chồng lấn.");
                }
            } else {
                return ActionResult.rejected("INVALID_PHASE", "Hãy hoàn tất dàn tàu trước khi khai hỏa.");
            }

            if (actor == PlayerSlot.P1) {
                if (state.shipsP1 != null) {
                    return ActionResult.rejected("ALREADY_PLACED", "Bạn đã xác nhận đội hình tàu.");
                }
                state.shipsP1 = placed;
            } else {
                if (state.shipsP2 != null) {
                    return ActionResult.rejected("ALREADY_PLACED", "Bạn đã xác nhận đội hình tàu.");
                }
                state.shipsP2 = placed;
            }

            if (state.shipsP1 != null && state.shipsP2 != null) {
                beginBattle(state);
                return ActionResult.ok(true);
            }
            return ActionResult.ok(false);
        }

        if (!"BATTLE".equals(state.phase) || !"FIRE".equals(actionType)) {
            return ActionResult.rejected("INVALID_ACTION", "Hành động không hợp lệ.");
        }
        if (actor != state.currentTurn) {
            return ActionResult.rejected("NOT_YOUR_TURN", "Chưa tới lượt bắn của bạn.");
        }
        if (payload == null || !payload.has("row") || !payload.has("col")
                || !payload.get("row").isInt() || !payload.get("col").isInt()) {
            return ActionResult.rejected("INVALID_PAYLOAD", "Thiếu tọa độ khai hỏa.");
        }

        int row = payload.get("row").asInt();
        int col = payload.get("col").asInt();
        if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) {
            return ActionResult.rejected("OUT_OF_BOUNDS", "Tọa độ ngoài bản đồ 10×10.");
        }

        int[][] targetShots = actor == PlayerSlot.P1 ? state.shotsOnP2 : state.shotsOnP1;
        List<ShipPlacement> targetFleet = actor == PlayerSlot.P1 ? state.shipsP2 : state.shipsP1;

        if (targetShots[row][col] != 0) {
            return ActionResult.rejected("ALREADY_FIRED", "Ô này đã được bắn trước đó.");
        }

        ShipPlacement hitShip = null;
        for (ShipPlacement ship : targetFleet) {
            if (ship.occupies(row, col)) {
                hitShip = ship;
                break;
            }
        }

        if (hitShip != null) {
            targetShots[row][col] = 2;
            int totalHits;
            if (actor == PlayerSlot.P1) {
                state.hitsByP1++;
                totalHits = state.hitsByP1;
            } else {
                state.hitsByP2++;
                totalHits = state.hitsByP2;
            }
            boolean sunk = hitShip.isSunk(targetShots);
            state.lastShot = Map.of(
                    "shooter", actor.name(),
                    "row", row,
                    "col", col,
                    "hit", true,
                    "sunkShipId", sunk ? hitShip.id() : ""
            );
            if (totalHits >= TOTAL_SHIP_CELLS) {
                state.phase = "FINISHED";
                state.currentTurn = null;
                return ActionResult.finished(actor, GameWinReason.ALL_SUNK);
            }
            return ActionResult.ok(true);
        }

        targetShots[row][col] = 1;
        state.lastShot = Map.of(
                "shooter", actor.name(),
                "row", row,
                "col", col,
                "hit", false,
                "sunkShipId", ""
        );
        state.currentTurn = actor.opposite();
        return ActionResult.ok(true);
    }

    @Override
    public ActionResult onTimeout(Object rawState, Instant now) {
        BattleshipState state = (BattleshipState) rawState;
        if ("SETUP".equals(state.phase)) {
            if (state.shipsP1 == null) state.shipsP1 = generateRandomFleet();
            if (state.shipsP2 == null) state.shipsP2 = generateRandomFleet();
            beginBattle(state);
            return ActionResult.ok(true);
        }
        if ("BATTLE".equals(state.phase) && state.currentTurn != null) {
            PlayerSlot winner = state.currentTurn.opposite();
            state.phase = "FINISHED";
            state.currentTurn = null;
            return ActionResult.finished(winner, GameWinReason.TIMEOUT);
        }
        return ActionResult.noop();
    }

    @Override
    public Map<String, Object> toPublicView(Object rawState, PlayerSlot viewer) {
        BattleshipState state = (BattleshipState) rawState;
        boolean finished = "FINISHED".equals(state.phase);

        Map<String, Object> view = new HashMap<>();
        view.put("gridSize", GRID_SIZE);
        view.put("phase", state.phase);
        view.put("p1Ready", state.shipsP1 != null);
        view.put("p2Ready", state.shipsP2 != null);
        view.put("shotsOnP1", copyGrid(state.shotsOnP1));
        view.put("shotsOnP2", copyGrid(state.shotsOnP2));
        view.put("sunkShipsOnP1", sunkShips(state.shipsP1, state.shotsOnP1));
        view.put("sunkShipsOnP2", sunkShips(state.shipsP2, state.shotsOnP2));
        view.put("lastShot", state.lastShot);
        view.put("myShips", viewer == PlayerSlot.P1 ? safeList(state.shipsP1)
                : viewer == PlayerSlot.P2 ? safeList(state.shipsP2) : List.of());
        view.put("shipsP1", finished ? safeList(state.shipsP1) : null);
        view.put("shipsP2", finished ? safeList(state.shipsP2) : null);
        return view;
    }

    @Override
    public PlayerSlot currentTurn(Object rawState) {
        return ((BattleshipState) rawState).currentTurn;
    }

    @Override
    public Long customDeadlineEpochMs(Object rawState) {
        BattleshipState state = (BattleshipState) rawState;
        return "SETUP".equals(state.phase) ? state.setupDeadlineEpochMs : null;
    }

    @Override
    public int[] inMatchScores(Object rawState) {
        BattleshipState state = (BattleshipState) rawState;
        return new int[]{state.hitsByP1, state.hitsByP2};
    }

    private static void beginBattle(BattleshipState state) {
        state.phase = "BATTLE";
        state.setupDeadlineEpochMs = null;
        state.currentTurn = state.startingPlayer;
    }

    private static List<ShipPlacement> sunkShips(List<ShipPlacement> fleet, int[][] shots) {
        if (fleet == null) {
            return List.of();
        }
        List<ShipPlacement> sunk = new ArrayList<>();
        for (ShipPlacement ship : fleet) {
            if (ship.isSunk(shots)) {
                sunk.add(ship);
            }
        }
        return sunk;
    }

    private static List<ShipPlacement> parseAndValidateFleet(JsonNode payload) {
        if (payload == null || !payload.has("ships") || !payload.get("ships").isArray()) {
            return null;
        }
        JsonNode shipsNode = payload.get("ships");
        if (shipsNode.size() != FLEET_SPEC.size()) {
            return null;
        }
        boolean[][] occupied = new boolean[GRID_SIZE][GRID_SIZE];
        Set<String> seenIds = new HashSet<>();
        List<ShipPlacement> result = new ArrayList<>(FLEET_SPEC.size());

        for (JsonNode item : shipsNode) {
            if (!item.isObject()
                    || !item.has("id") || !item.get("id").isTextual()
                    || !item.has("row") || !item.get("row").isInt()
                    || !item.has("col") || !item.get("col").isInt()
                    || !item.has("horizontal") || !item.get("horizontal").isBoolean()) {
                return null;
            }
            String id = item.get("id").asText();
            Integer expectedSize = FLEET_SPEC.get(id);
            if (expectedSize == null || !seenIds.add(id)) {
                return null;
            }
            int row = item.get("row").asInt();
            int col = item.get("col").asInt();
            boolean horizontal = item.get("horizontal").asBoolean();
            if (!canPlace(occupied, row, col, expectedSize, horizontal)) {
                return null;
            }
            markOccupied(occupied, row, col, expectedSize, horizontal);
            result.add(new ShipPlacement(id, row, col, horizontal, expectedSize));
        }
        return seenIds.size() == FLEET_SPEC.size() ? List.copyOf(result) : null;
    }

    public static List<ShipPlacement> generateRandomFleet() {
        boolean[][] occupied = new boolean[GRID_SIZE][GRID_SIZE];
        List<ShipPlacement> fleet = new ArrayList<>(FLEET_SPEC.size());
        for (Map.Entry<String, Integer> entry : FLEET_SPEC.entrySet()) {
            int size = entry.getValue();
            boolean placed = false;
            for (int attempt = 0; attempt < 200; attempt++) {
                boolean horizontal = RANDOM.nextBoolean();
                int row = RANDOM.nextInt(GRID_SIZE);
                int col = RANDOM.nextInt(GRID_SIZE);
                if (canPlace(occupied, row, col, size, horizontal)) {
                    markOccupied(occupied, row, col, size, horizontal);
                    fleet.add(new ShipPlacement(entry.getKey(), row, col, horizontal, size));
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                throw new IllegalStateException("Failed to place random Battleship fleet");
            }
        }
        return List.copyOf(fleet);
    }

    private static boolean canPlace(boolean[][] occupied, int row, int col, int size, boolean horizontal) {
        if (row < 0 || col < 0) return false;
        if (horizontal && col + size > GRID_SIZE) return false;
        if (!horizontal && row + size > GRID_SIZE) return false;
        for (int i = 0; i < size; i++) {
            int r = horizontal ? row : row + i;
            int c = horizontal ? col + i : col;
            if (r >= GRID_SIZE || c >= GRID_SIZE || occupied[r][c]) {
                return false;
            }
        }
        return true;
    }

    private static void markOccupied(boolean[][] occupied, int row, int col, int size, boolean horizontal) {
        for (int i = 0; i < size; i++) {
            int r = horizontal ? row : row + i;
            int c = horizontal ? col + i : col;
            occupied[r][c] = true;
        }
    }

    private static List<ShipPlacement> safeList(List<ShipPlacement> ships) {
        return ships == null ? List.of() : ships;
    }

    private static int[][] copyGrid(int[][] src) {
        int[][] copy = new int[src.length][];
        for (int i = 0; i < src.length; i++) {
            copy[i] = src[i].clone();
        }
        return copy;
    }
}
