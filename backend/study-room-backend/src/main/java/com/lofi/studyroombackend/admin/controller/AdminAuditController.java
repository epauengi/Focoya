package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.dto.AdminPageResponse;
import com.lofi.studyroombackend.admin.entity.AdminAuditLogEntity;
import com.lofi.studyroombackend.admin.repository.AdminAuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/audit-logs")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAuditController {

    public record AuditLogResponse(
            UUID id,
            UUID actorId,
            String actorEmail,
            String actorDisplayName,
            String action,
            String targetType,
            String targetId,
            String reason,
            String metadataJson,
            Instant createdAt
    ) {
        static AuditLogResponse from(AdminAuditLogEntity entity) {
            return new AuditLogResponse(
                    entity.getId(),
                    entity.getActorId(),
                    entity.getActorEmail(),
                    entity.getActorDisplayName(),
                    entity.getAction(),
                    entity.getTargetType(),
                    entity.getTargetId(),
                    entity.getReason(),
                    entity.getMetadataJson(),
                    entity.getCreatedAt()
            );
        }
    }

    private final AdminAuditLogRepository repository;

    public AdminAuditController(AdminAuditLogRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public AdminPageResponse<AuditLogResponse> list(
            @RequestParam(required = false, defaultValue = "") String action,
            @RequestParam(required = false, defaultValue = "") String targetType,
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Page<AdminAuditLogEntity> result = repository.searchLogs(
                action == null ? "" : action.trim(),
                targetType == null ? "" : targetType.trim(),
                q == null ? "" : q.trim(),
                PageRequest.of(safePage, safeSize)
        );
        List<AuditLogResponse> items = result.getContent().stream().map(AuditLogResponse::from).toList();
        return AdminPageResponse.from(result, items);
    }
}
