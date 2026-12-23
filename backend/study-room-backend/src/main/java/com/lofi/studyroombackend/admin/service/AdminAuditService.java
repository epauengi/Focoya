package com.lofi.studyroombackend.admin.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lofi.studyroombackend.admin.entity.AdminAuditLogEntity;
import com.lofi.studyroombackend.admin.repository.AdminAuditLogRepository;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

@Service
public class AdminAuditService {

    private static final Logger log = LoggerFactory.getLogger(AdminAuditService.class);

    private final AdminAuditLogRepository auditLogRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public AdminAuditService(AdminAuditLogRepository auditLogRepository,
                             UserRepository userRepository,
                             ObjectMapper objectMapper) {
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    public AdminAuditLogEntity record(UUID actorId,
                                      String action,
                                      String targetType,
                                      String targetId,
                                      String reason,
                                      Map<String, Object> metadata) {
        UserEntity actor = userRepository.findById(actorId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản quản trị không còn tồn tại"));
        return recordWithActor(actor, action, targetType, targetId, reason, metadata);
    }

    public AdminAuditLogEntity recordWithActor(UserEntity actor,
                                               String action,
                                               String targetType,
                                               String targetId,
                                               String reason,
                                               Map<String, Object> metadata) {
        AdminAuditLogEntity entry = new AdminAuditLogEntity();
        entry.setActorId(actor.getId());
        entry.setActorEmail(actor.getEmail());
        entry.setActorDisplayName(actor.getDisplayName());
        entry.setAction(action);
        entry.setTargetType(targetType);
        entry.setTargetId(targetId == null ? "" : targetId);
        entry.setReason(trimToMax(reason, 300));
        entry.setMetadataJson(toJson(metadata));
        AdminAuditLogEntity saved = auditLogRepository.save(entry);
        log.info("{\"event\":\"admin_audit\",\"actorId\":\"{}\",\"action\":\"{}\",\"targetType\":\"{}\",\"targetId\":\"{}\"}",
                actor.getId(), action, targetType, targetId);
        return saved;
    }

    private String toJson(Map<String, Object> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(metadata);
        } catch (JsonProcessingException ex) {
            return "{\"error\":\"serialization_failed\"}";
        }
    }

    public static String requireReason(String reason, String fallbackMessage) {
        String trimmed = reason == null ? "" : reason.trim();
        if (trimmed.length() < 5) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    fallbackMessage != null ? fallbackMessage : "Vui lòng nhập lý do tối thiểu 5 ký tự");
        }
        return trimmed.length() > 300 ? trimmed.substring(0, 300) : trimmed;
    }

    private static String trimToMax(String value, int max) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
    }
}
