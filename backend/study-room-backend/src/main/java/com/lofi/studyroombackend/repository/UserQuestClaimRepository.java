package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserQuestClaimEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface UserQuestClaimRepository extends JpaRepository<UserQuestClaimEntity, UUID> {
    List<UserQuestClaimEntity> findByUserId(UUID userId);
    boolean existsByUserIdAndQuestCodeAndPeriodKey(UUID userId, String questCode, String periodKey);
}
