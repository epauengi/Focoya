package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.WishBlessingEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface WishBlessingRepository extends JpaRepository<WishBlessingEntity, UUID> {

    Optional<WishBlessingEntity> findByWishIdAndUserId(UUID wishId, UUID userId);

    @Query("SELECT b.wish.id FROM WishBlessingEntity b WHERE b.user.id = :userId")
    Set<UUID> findBlessedWishIdsByUserId(UUID userId);
}
