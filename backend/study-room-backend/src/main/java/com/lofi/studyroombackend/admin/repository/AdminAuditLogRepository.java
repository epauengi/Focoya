package com.lofi.studyroombackend.admin.repository;

import com.lofi.studyroombackend.admin.entity.AdminAuditLogEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLogEntity, UUID> {

    @Query("""
            SELECT a FROM AdminAuditLogEntity a
            WHERE (:action = '' OR a.action = :action)
              AND (:targetType = '' OR a.targetType = :targetType)
              AND (:q = '' OR LOWER(a.actorEmail) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(a.targetId) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(COALESCE(a.reason, '')) LIKE LOWER(CONCAT('%', :q, '%')))
            ORDER BY a.createdAt DESC""")
    Page<AdminAuditLogEntity> searchLogs(@Param("action") String action,
                                         @Param("targetType") String targetType,
                                         @Param("q") String q,
                                         Pageable pageable);
}
