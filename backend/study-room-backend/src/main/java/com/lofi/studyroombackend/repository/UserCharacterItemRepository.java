package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface UserCharacterItemRepository extends JpaRepository<UserCharacterItemEntity, UUID> {
    @EntityGraph(attributePaths = "item")
    List<UserCharacterItemEntity> findByUserId(UUID userId);

    boolean existsByUserIdAndItemId(UUID userId, UUID itemId);

    long countByUserId(UUID userId);
}
