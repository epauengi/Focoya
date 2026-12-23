package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.game.CaroGameService;
import com.lofi.studyroombackend.game.engine.GameCatalogEntry;
import com.lofi.studyroombackend.game.engine.GameEngineCatalog;
import com.lofi.studyroombackend.game.engine.GameMaintenanceEntity;
import com.lofi.studyroombackend.game.engine.GameMaintenanceService;
import com.lofi.studyroombackend.game.engine.GameSessionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/games")
@PreAuthorize("hasRole('ADMIN')")
public class AdminGameController {

    public record LiveGameRoomItem(
            UUID id,
            String gameKey,
            String gameName,
            String name,
            String visibility,
            String inviteCode,
            String status,
            String hostDisplayName,
            int seatedCount,
            int botCount,
            int maxPlayers,
            int spectatorCount,
            int participantCount,
            Instant createdAt
    ) {}

    public record GameCatalogAdminItem(
            String gameKey,
            String name,
            String category,
            int minPlayers,
            int maxPlayers,
            boolean disabled,
            String maintenanceReason,
            int liveRoomCount
    ) {}

    public record SetMaintenanceRequest(boolean disabled, String reason) {}

    private final GameEngineCatalog gameCatalog;
    private final GameSessionService gameSessionService;
    private final CaroGameService caroGameService;
    private final GameMaintenanceService maintenanceService;
    private final AdminAuditService auditService;

    public AdminGameController(GameEngineCatalog gameCatalog,
                               GameSessionService gameSessionService,
                               CaroGameService caroGameService,
                               GameMaintenanceService maintenanceService,
                               AdminAuditService auditService) {
        this.gameCatalog = gameCatalog;
        this.gameSessionService = gameSessionService;
        this.caroGameService = caroGameService;
        this.maintenanceService = maintenanceService;
        this.auditService = auditService;
    }

    @GetMapping("/live")
    public List<LiveGameRoomItem> listLiveRooms() {
        List<LiveGameRoomItem> result = new ArrayList<>();
        for (CaroGameService.AdminLiveCaroRoom c : caroGameService.listAllRoomsForAdmin()) {
            result.add(new LiveGameRoomItem(
                    c.id(), "caro", "Cờ Caro", c.name(), c.visibility(), c.inviteCode(),
                    c.status(), c.hostDisplayName(), c.seatedCount(), 0, 2,
                    c.spectatorCount(), c.participantCount(), c.createdAt()));
        }
        for (GameSessionService.AdminLiveGameRoom g : gameSessionService.listAllRoomsForAdmin()) {
            result.add(new LiveGameRoomItem(
                    g.id(), g.gameKey(), g.gameName(), g.name(), g.visibility(), g.inviteCode(),
                    g.status(), g.hostDisplayName(), g.seatedCount(), g.botCount(), g.maxPlayers(),
                    g.spectatorCount(), g.participantCount(), g.createdAt()));
        }
        return result;
    }

    @DeleteMapping("/live/{gameKey}/{roomId}")
    @Transactional
    public Map<String, Object> closeLiveRoom(@AuthenticationPrincipal UUID actorId,
                                             @PathVariable String gameKey,
                                             @PathVariable UUID roomId,
                                             @RequestParam(defaultValue = "Đóng phòng chơi từ trang quản trị") String reason) {
        String safeReason = AdminAuditService.requireReason(reason, "Vui lòng nhập lý do đóng phòng chơi");
        String normalizedKey = gameKey.trim().toLowerCase(Locale.ROOT);
        boolean closed = "caro".equals(normalizedKey)
                ? caroGameService.forceCloseRoom(roomId, safeReason)
                : gameSessionService.forceCloseRoom(roomId, safeReason);
        if (!closed) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Phòng chơi không tồn tại hoặc đã đóng");
        }
        auditService.record(actorId, "GAME_ROOM_CLOSED", "GAME_ROOM", roomId.toString(), safeReason,
                Map.of("gameKey", normalizedKey));
        return Map.of("closed", true, "roomId", roomId);
    }

    @GetMapping("/catalog")
    public List<GameCatalogAdminItem> listCatalog() {
        Map<String, GameMaintenanceEntity> states = maintenanceService.getAllStates();
        Map<String, Integer> liveCounts = new HashMap<>();
        liveCounts.put("caro", caroGameService.listAllRoomsForAdmin().size());
        for (GameSessionService.AdminLiveGameRoom r : gameSessionService.listAllRoomsForAdmin()) {
            liveCounts.merge(r.gameKey(), 1, Integer::sum);
        }

        List<GameCatalogAdminItem> items = new ArrayList<>();
        GameMaintenanceEntity caroState = states.get("caro");
        items.add(new GameCatalogAdminItem(
                "caro", "Cờ Caro", "Cờ bàn", 2, 2,
                caroState != null && caroState.isDisabled(),
                caroState == null ? null : caroState.getReason(),
                liveCounts.getOrDefault("caro", 0)
        ));

        for (GameCatalogEntry entry : gameCatalog.listCatalog()) {
            String key = entry.id().slug();
            GameMaintenanceEntity st = states.get(key);
            items.add(new GameCatalogAdminItem(
                    key, entry.name(), entry.category(), entry.minPlayers(), entry.maxPlayers(),
                    st != null && st.isDisabled(),
                    st == null ? null : st.getReason(),
                    liveCounts.getOrDefault(key, 0)
            ));
        }
        return items;
    }

    @PatchMapping("/catalog/{gameKey}")
    @Transactional
    public GameMaintenanceEntity setMaintenance(@AuthenticationPrincipal UUID actorId,
                                                @PathVariable String gameKey,
                                                @Valid @RequestBody SetMaintenanceRequest request) {
        String key = gameKey.trim().toLowerCase(Locale.ROOT);
        String reason = request.disabled()
                ? AdminAuditService.requireReason(request.reason(), "Vui lòng nhập lý do bật bảo trì (tối thiểu 5 ký tự)")
                : (request.reason() == null || request.reason().isBlank() ? "Mở lại trò chơi" : request.reason().trim());
        GameMaintenanceEntity saved = maintenanceService.setMaintenance(key, request.disabled(), request.disabled() ? reason : null);
        auditService.record(actorId,
                request.disabled() ? "GAME_MAINTENANCE_ENABLED" : "GAME_MAINTENANCE_DISABLED",
                "GAME", key, reason, Map.of("disabled", request.disabled()));
        return saved;
    }
}
