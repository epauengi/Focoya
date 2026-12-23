package com.lofi.studyroombackend.media;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface MediaPresetRepository extends JpaRepository<MediaPresetEntity, UUID> {
    List<MediaPresetEntity> findByActiveTrueOrderBySortOrderAscCreatedAtAsc();
    List<MediaPresetEntity> findAllByOrderBySortOrderAscCreatedAtAsc();
    boolean existsByExternalKey(String externalKey);
}
