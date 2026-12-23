package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.entity.RoomEntity;
import com.lofi.studyroombackend.entity.enums.RoomVisibility;
import com.lofi.studyroombackend.realtime.PresenceRegistry;
import com.lofi.studyroombackend.realtime.RoomChatMessage;
import com.lofi.studyroombackend.realtime.RoomChatRegistry;
import com.lofi.studyroombackend.realtime.RoomPresenceService;
import com.lofi.studyroombackend.repository.RoomRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/rooms")
@PreAuthorize("hasRole('ADMIN')")
public class AdminRoomController {

    public record AdminRoomResponse(
            UUID id,
            String name,
            String description,
            String themeKey,
            String sceneKey,
            String ambientTrackKey,
            RoomVisibility visibility,
            String inviteCode,
            UUID ownerId,
            String ownerDisplayName,
            String ownerEmail,
            int maxSlots,
            int onlineCount,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record CreatePublicRoomRequest(
            @NotBlank @Size(max = 100) String name,
            String description,
            @NotBlank @Size(max = 50) String themeKey,
            @Size(max = 50) String sceneKey,
            @Size(max = 50) String ambientTrackKey,
            @Min(2) @Max(200) int maxSlots
    ) {}

    public record UpdateRoomRequest(
            @Size(max = 100) String name,
            String description,
            @Size(max = 50) String themeKey,
            @Size(max = 50) String sceneKey,
            @Size(max = 50) String ambientTrackKey,
            @Min(2) @Max(200) Integer maxSlots,
            Boolean active,
            String reason
    ) {}

    public record LiveRoomResponse(
            UUID roomId,
            String roomName,
            int maxSlots,
            List<PresenceRegistry.Member> onlineMembers,
            List<RoomChatMessage> recentMessages
    ) {}

    public record KickRequest(@NotBlank String reason) {}
    public record ClearChatResponse(int clearedCount) {}

    private final RoomRepository roomRepository;
    private final PresenceRegistry presenceRegistry;
    private final RoomPresenceService roomPresenceService;
    private final RoomChatRegistry roomChatRegistry;
    private final AdminAuditService auditService;

    public AdminRoomController(RoomRepository roomRepository,
                               PresenceRegistry presenceRegistry,
                               RoomPresenceService roomPresenceService,
                               RoomChatRegistry roomChatRegistry,
                               AdminAuditService auditService) {
        this.roomRepository = roomRepository;
        this.presenceRegistry = presenceRegistry;
        this.roomPresenceService = roomPresenceService;
        this.roomChatRegistry = roomChatRegistry;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public AdminPageResponse<AdminRoomResponse> list(
            @RequestParam(required = false) RoomVisibility visibility,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false, defaultValue = "") String theme,
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Page<RoomEntity> result = roomRepository.searchForAdmin(
                visibility != null,
                visibility,
                active != null,
                Boolean.TRUE.equals(active),
                theme == null ? "" : theme.trim(),
                q == null ? "" : q.trim(),
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"))
        );
        Map<UUID, Integer> onlineMap = presenceRegistry.onlineCountByRoom();
        List<AdminRoomResponse> items = result.getContent().stream()
                .map(r -> toResponse(r, onlineMap.getOrDefault(r.getId(), 0)))
                .toList();
        return AdminPageResponse.from(result, items);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AdminRoomResponse createPublicRoom(@AuthenticationPrincipal UUID actorId,
                                              @Valid @RequestBody CreatePublicRoomRequest request) {
        RoomEntity room = new RoomEntity();
        room.setOwner(null);
        room.setVisibility(RoomVisibility.PUBLIC);
        room.setInviteCode(null);
        room.setName(request.name().trim());
        room.setDescription(request.description() == null ? null : request.description().trim());
        room.setThemeKey(request.themeKey().trim());
        room.setSceneKey((request.sceneKey() == null || request.sceneKey().isBlank())
                ? "/room-assets/rainy.jpg"
                : request.sceneKey().trim());
        room.setAmbientTrackKey(request.ambientTrackKey() == null ? null : request.ambientTrackKey().trim());
        room.setMaxSlots(request.maxSlots());
        room.setActive(true);
        room = roomRepository.save(room);

        auditService.record(actorId, "ROOM_CREATED", "ROOM", room.getId().toString(),
                "Tạo phòng công khai mới",
                Map.of("name", room.getName(), "theme", room.getThemeKey(), "maxSlots", room.getMaxSlots()));
        return toResponse(room, 0);
    }

    @PatchMapping("/{roomId}")
    @Transactional
    public AdminRoomResponse updateRoom(@AuthenticationPrincipal UUID actorId,
                                        @PathVariable UUID roomId,
                                        @Valid @RequestBody UpdateRoomRequest request) {
        UpdateOutcome outcome = updateRoomTx(actorId, roomId, request);
        if (outcome.deactivated()) {
            String msg = (request.reason() == null || request.reason().isBlank())
                    ? "Phòng học đã được quản trị viên tạm đóng."
                    : "Phòng học đã được đóng: " + request.reason().trim();
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        roomPresenceService.closeRoomLive(roomId, msg);
                    }
                });
            } else {
                roomPresenceService.closeRoomLive(roomId, msg);
            }
        }
        return toResponse(outcome.room(), presenceRegistry.countOnline(roomId));
    }

    private record UpdateOutcome(RoomEntity room, boolean deactivated) {}

    private UpdateOutcome updateRoomTx(UUID actorId, UUID roomId, UpdateRoomRequest request) {
        RoomEntity room = roomRepository.findById(roomId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng học"));
        boolean wasActive = room.isActive();
        Map<String, Object> changes = new HashMap<>();

        if (request.name() != null && !request.name().isBlank()) {
            changes.put("name", request.name().trim());
            room.setName(request.name().trim());
        }
        if (request.description() != null) {
            room.setDescription(request.description().trim());
            changes.put("descriptionUpdated", true);
        }
        if (request.themeKey() != null && !request.themeKey().isBlank()) {
            changes.put("themeKey", request.themeKey().trim());
            room.setThemeKey(request.themeKey().trim());
        }
        if (request.sceneKey() != null && !request.sceneKey().isBlank()) {
            changes.put("sceneKey", request.sceneKey().trim());
            room.setSceneKey(request.sceneKey().trim());
        }
        if (request.ambientTrackKey() != null) {
            room.setAmbientTrackKey(request.ambientTrackKey().isBlank() ? null : request.ambientTrackKey().trim());
        }
        if (request.maxSlots() != null) {
            changes.put("maxSlots", request.maxSlots());
            room.setMaxSlots(request.maxSlots());
        }

        boolean deactivated = false;
        if (request.active() != null && request.active() != wasActive) {
            if (!request.active() && room.getVisibility() == RoomVisibility.PRIVATE) {
                AdminAuditService.requireReason(request.reason(), "Vui lòng nhập lý do đóng phòng riêng (tối thiểu 5 ký tự)");
            }
            room.setActive(request.active());
            changes.put("active", request.active());
            deactivated = wasActive && !request.active();
        }

        room = roomRepository.save(room);
        String action = deactivated ? "ROOM_DEACTIVATED" : "ROOM_UPDATED";
        String auditReason = (request.reason() == null || request.reason().isBlank())
                ? (deactivated ? "Đóng phòng học" : "Cập nhật thông tin phòng")
                : request.reason().trim();
        auditService.record(actorId, action, "ROOM", roomId.toString(), auditReason, changes);
        return new UpdateOutcome(room, deactivated);
    }

    @GetMapping("/{roomId}/live")
    @Transactional(readOnly = true)
    public LiveRoomResponse getLive(@PathVariable UUID roomId) {
        RoomEntity room = roomRepository.findById(roomId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng học"));
        PresenceRegistry.Snapshot snapshot = presenceRegistry.snapshot(roomId);
        List<RoomChatMessage> messages = roomChatRegistry.peekMessages(roomId);
        return new LiveRoomResponse(roomId, room.getName(), room.getMaxSlots(), snapshot.users(), messages);
    }

    @PostMapping("/{roomId}/kick/{userId}")
    @Transactional
    public Map<String, Object> kickUser(@AuthenticationPrincipal UUID actorId,
                                        @PathVariable UUID roomId,
                                        @PathVariable UUID userId,
                                        @Valid @RequestBody KickRequest request) {
        String reason = AdminAuditService.requireReason(request.reason(), "Vui lòng nhập lý do đưa thành viên ra khỏi phòng");
        boolean kicked = roomPresenceService.kickUserFromRoom(roomId, userId, reason);
        if (!kicked) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Người dùng hiện không có mặt trong phòng này");
        }
        auditService.record(actorId, "ROOM_USER_KICKED", "ROOM", roomId.toString(), reason,
                Map.of("kickedUserId", userId.toString()));
        return Map.of("kicked", true, "userId", userId);
    }

    @DeleteMapping("/{roomId}/chat")
    @Transactional
    public ClearChatResponse clearChat(@AuthenticationPrincipal UUID actorId,
                                       @PathVariable UUID roomId,
                                       @RequestParam(required = false, defaultValue = "Dọn dẹp nội dung chat vi phạm") String reason) {
        if (!roomRepository.existsById(roomId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phòng học");
        }
        String safeReason = AdminAuditService.requireReason(reason, "Vui lòng nhập lý do dọn chat");
        int cleared = roomChatRegistry.clearRoom(roomId);
        auditService.record(actorId, "ROOM_CHAT_CLEARED", "ROOM", roomId.toString(), safeReason,
                Map.of("clearedMessages", cleared));
        return new ClearChatResponse(cleared);
    }

    private static AdminRoomResponse toResponse(RoomEntity r, int onlineCount) {
        return new AdminRoomResponse(
                r.getId(),
                r.getName(),
                r.getDescription(),
                r.getThemeKey(),
                r.getSceneKey(),
                r.getAmbientTrackKey(),
                r.getVisibility(),
                r.getInviteCode(),
                r.getOwner() == null ? null : r.getOwner().getId(),
                r.getOwner() == null ? null : r.getOwner().getDisplayName(),
                r.getOwner() == null ? null : r.getOwner().getEmail(),
                r.getMaxSlots(),
                onlineCount,
                r.isActive(),
                r.getCreatedAt(),
                r.getUpdatedAt()
        );
    }
}
