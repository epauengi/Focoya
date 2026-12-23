package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.repository.BadgeRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserBadgeRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import jakarta.validation.Valid;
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
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminGamificationController {

    private static final Set<String> ALLOWED_CONDITIONS = Set.of(
            "COMPLETED_SESSIONS",
            "STREAK_DAYS",
            "TOTAL_STUDY_MINUTES",
            "DAILY_COMPLETED_SESSIONS",
            "NIGHT_OWL_SESSION"
    );
    private static final int COINS_PER_MINUTE = 10;

    public record AdminBadgeResponse(
            UUID id,
            String code,
            String name,
            String description,
            String iconKey,
            String conditionType,
            int conditionValue,
            long unlockCount
    ) {}

    public record CreateBadgeRequest(
            @NotBlank @Size(max = 50) String code,
            @NotBlank @Size(max = 100) String name,
            @Size(max = 255) String description,
            @NotBlank @Size(max = 50) String iconKey,
            @NotBlank String conditionType,
            @Min(1) int conditionValue
    ) {}

    public record UpdateBadgeRequest(
            @Size(max = 100) String name,
            @Size(max = 255) String description,
            @Size(max = 50) String iconKey,
            String conditionType,
            @Min(1) Integer conditionValue
    ) {}

    public record AdminStudySessionResponse(
            UUID id,
            UUID userId,
            String userDisplayName,
            String userEmail,
            UUID roomId,
            String roomName,
            StudySessionStatus status,
            Integer durationMinutes,
            int xpEarned,
            boolean flaggedMaxCap,
            Instant startedAt,
            Instant endedAt
    ) {}

    public record RevokeSessionRequest(@NotBlank String reason) {}

    private final BadgeRepository badgeRepository;
    private final UserBadgeRepository userBadgeRepository;
    private final StudySessionRepository studySessionRepository;
    private final GamificationProfileRepository gamificationProfileRepository;
    private final UserRepository userRepository;
    private final AdminAuditService auditService;

    public AdminGamificationController(BadgeRepository badgeRepository,
                                       UserBadgeRepository userBadgeRepository,
                                       StudySessionRepository studySessionRepository,
                                       GamificationProfileRepository gamificationProfileRepository,
                                       UserRepository userRepository,
                                       AdminAuditService auditService) {
        this.badgeRepository = badgeRepository;
        this.userBadgeRepository = userBadgeRepository;
        this.studySessionRepository = studySessionRepository;
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
    }

    @GetMapping("/badges")
    @Transactional(readOnly = true)
    public List<AdminBadgeResponse> listBadges() {
        Map<UUID, Long> unlockCounts = new HashMap<>();
        for (Object[] row : userBadgeRepository.countUnlocksGroupedByBadge()) {
            unlockCounts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        return badgeRepository.findAllByOrderByCodeAsc().stream()
                .map(b -> new AdminBadgeResponse(
                        b.getId(), b.getCode(), b.getName(), b.getDescription(),
                        b.getIconKey(), b.getConditionType(), b.getConditionValue(),
                        unlockCounts.getOrDefault(b.getId(), 0L)))
                .toList();
    }

    @PostMapping("/badges")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AdminBadgeResponse createBadge(@AuthenticationPrincipal UUID actorId,
                                          @Valid @RequestBody CreateBadgeRequest request) {
        String code = request.code().trim().toUpperCase(Locale.ROOT);
        if (badgeRepository.existsByCode(code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Mã huy hiệu đã tồn tại");
        }
        String conditionType = request.conditionType().trim().toUpperCase(Locale.ROOT);
        if (!ALLOWED_CONDITIONS.contains(conditionType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại điều kiện không được hỗ trợ");
        }
        BadgeEntity badge = new BadgeEntity();
        badge.setCode(code);
        badge.setName(request.name().trim());
        badge.setDescription(request.description() == null ? null : request.description().trim());
        badge.setIconKey(request.iconKey().trim());
        badge.setConditionType(conditionType);
        badge.setConditionValue(request.conditionValue());
        badge = badgeRepository.save(badge);

        auditService.record(actorId, "BADGE_CREATED", "BADGE", badge.getId().toString(),
                "Tạo huy hiệu mới", Map.of("code", code, "conditionType", conditionType, "conditionValue", badge.getConditionValue()));
        return new AdminBadgeResponse(badge.getId(), badge.getCode(), badge.getName(), badge.getDescription(),
                badge.getIconKey(), badge.getConditionType(), badge.getConditionValue(), 0L);
    }

    @PatchMapping("/badges/{badgeId}")
    @Transactional
    public AdminBadgeResponse updateBadge(@AuthenticationPrincipal UUID actorId,
                                          @PathVariable UUID badgeId,
                                          @Valid @RequestBody UpdateBadgeRequest request) {
        BadgeEntity badge = badgeRepository.findById(badgeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy huy hiệu"));
        if (request.name() != null && !request.name().isBlank()) {
            badge.setName(request.name().trim());
        }
        if (request.description() != null) {
            badge.setDescription(request.description().trim());
        }
        if (request.iconKey() != null && !request.iconKey().isBlank()) {
            badge.setIconKey(request.iconKey().trim());
        }
        if (request.conditionType() != null && !request.conditionType().isBlank()) {
            String ct = request.conditionType().trim().toUpperCase(Locale.ROOT);
            if (!ALLOWED_CONDITIONS.contains(ct)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Loại điều kiện không được hỗ trợ");
            }
            badge.setConditionType(ct);
        }
        if (request.conditionValue() != null) {
            badge.setConditionValue(request.conditionValue());
        }
        badge = badgeRepository.save(badge);
        auditService.record(actorId, "BADGE_UPDATED", "BADGE", badgeId.toString(),
                "Cập nhật huy hiệu", Map.of("code", badge.getCode(), "conditionValue", badge.getConditionValue()));
        long unlockCount = userBadgeRepository.countUnlocksGroupedByBadge().stream()
                .filter(row -> badgeId.equals(row[0]))
                .mapToLong(row -> ((Number) row[1]).longValue())
                .findFirst().orElse(0L);
        return new AdminBadgeResponse(badge.getId(), badge.getCode(), badge.getName(), badge.getDescription(),
                badge.getIconKey(), badge.getConditionType(), badge.getConditionValue(), unlockCount);
    }

    @GetMapping("/study-sessions")
    @Transactional(readOnly = true)
    public AdminPageResponse<AdminStudySessionResponse> listSessions(
            @RequestParam(required = false) UUID userId,
            @RequestParam(required = false) UUID roomId,
            @RequestParam(required = false) StudySessionStatus status,
            @RequestParam(required = false) Integer minDuration,
            @RequestParam(defaultValue = "false") boolean flaggedOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Integer effectiveMin = flaggedOnly ? 60 : minDuration;
        StudySessionStatus effectiveStatus = flaggedOnly ? StudySessionStatus.COMPLETED : status;
        Page<StudySessionEntity> result = studySessionRepository.searchForAdmin(
                userId != null,
                userId,
                roomId != null,
                roomId,
                effectiveStatus != null,
                effectiveStatus,
                effectiveMin != null,
                effectiveMin,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "startedAt"))
        );
        List<AdminStudySessionResponse> items = result.getContent().stream()
                .map(AdminGamificationController::toSessionResponse)
                .toList();
        return AdminPageResponse.from(result, items);
    }

    @PostMapping("/study-sessions/{sessionId}/revoke")
    @Transactional
    public AdminStudySessionResponse revokeSession(@AuthenticationPrincipal UUID actorId,
                                                   @PathVariable UUID sessionId,
                                                   @Valid @RequestBody RevokeSessionRequest request) {
        String reason = AdminAuditService.requireReason(request.reason(),
                "Vui lòng nhập lý do hủy phiên học (tối thiểu 5 ký tự)");
        StudySessionEntity session = studySessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phiên học"));
        if (session.getStatus() != StudySessionStatus.COMPLETED) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chỉ có thể hủy phiên học đã hoàn thành");
        }

        UUID ownerId = session.getUser().getId();
        userRepository.findByIdForUpdate(ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng"));

        int revertedXp = Math.max(0, session.getXpEarned());
        int duration = session.getDurationMinutes() == null ? 0 : Math.max(0, session.getDurationMinutes());
        int revertedCoins = duration * COINS_PER_MINUTE;

        session.setStatus(StudySessionStatus.CANCELLED);
        session.setXpEarned(0);
        session = studySessionRepository.save(session);

        GamificationProfileEntity gp = gamificationProfileRepository.findByUserId(ownerId).orElse(null);
        if (gp != null) {
            gp.setTotalXp(Math.max(0, gp.getTotalXp() - revertedXp));
            gp.setFocusCoins(Math.max(0, gp.getFocusCoins() - revertedCoins));
            gamificationProfileRepository.save(gp);
        }

        auditService.record(actorId, "STUDY_SESSION_REVOKED", "STUDY_SESSION", sessionId.toString(), reason,
                Map.of("userId", ownerId.toString(),
                        "durationMinutes", duration,
                        "revertedXp", revertedXp,
                        "revertedCoins", revertedCoins));
        return toSessionResponse(session);
    }

    private static AdminStudySessionResponse toSessionResponse(StudySessionEntity s) {
        int duration = s.getDurationMinutes() == null ? 0 : s.getDurationMinutes();
        return new AdminStudySessionResponse(
                s.getId(),
                s.getUser().getId(),
                s.getUser().getDisplayName(),
                s.getUser().getEmail(),
                s.getRoom().getId(),
                s.getRoom().getName(),
                s.getStatus(),
                s.getDurationMinutes(),
                s.getXpEarned(),
                s.getStatus() == StudySessionStatus.COMPLETED && duration >= 60,
                s.getStartedAt(),
                s.getEndedAt()
        );
    }
}
