package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserCharacterPresetEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserCharacterPresetRepository extends JpaRepository<UserCharacterPresetEntity, UUID> {
    List<UserCharacterPresetEntity> findByUserIdOrderByCreatedAtAsc(UUID userId);
    long countByUserId(UUID userId);
    Optional<UserCharacterPresetEntity> findByIdAndUserId(UUID id, UUID userId);
}
