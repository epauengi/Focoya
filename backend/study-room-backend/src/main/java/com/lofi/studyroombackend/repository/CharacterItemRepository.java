package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CharacterItemRepository extends JpaRepository<CharacterItemEntity, UUID> {
    List<CharacterItemEntity> findAllByOrderBySortOrderAsc();
    Optional<CharacterItemEntity> findByCode(String code);
    Optional<CharacterItemEntity> findByShortCode(String shortCode);
    Optional<CharacterItemEntity> findByCategoryAndShortCode(CharacterItemCategory category, String shortCode);
    boolean existsByCode(String code);
}
