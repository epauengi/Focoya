package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserCharacterLoadoutEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface UserCharacterLoadoutRepository extends JpaRepository<UserCharacterLoadoutEntity, UUID> {
    Optional<UserCharacterLoadoutEntity> findByUserId(UUID userId);
}
