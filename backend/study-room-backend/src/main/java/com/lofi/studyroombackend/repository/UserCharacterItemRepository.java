package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserCharacterItemRepository extends JpaRepository<UserCharacterItemEntity, UUID> {
    @EntityGraph(attributePaths = "item")
    List<UserCharacterItemEntity> findByUserId(UUID userId);

    Optional<UserCharacterItemEntity> findByUserIdAndItemId(UUID userId, UUID itemId);

    boolean existsByUserIdAndItemId(UUID userId, UUID itemId);

    long countByUserId(UUID userId);

    @Query("SELECT uci.item.id, COUNT(uci) FROM UserCharacterItemEntity uci GROUP BY uci.item.id")
    List<Object[]> countOwnersGroupedByItem();
}
