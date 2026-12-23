package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.WishEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface WishRepository extends JpaRepository<WishEntity, UUID> {

    @Query("SELECT w FROM WishEntity w LEFT JOIN FETCH w.user ORDER BY w.createdAt DESC")
    List<WishEntity> findAllWithUserOrderByCreatedAtDesc();

    @Query("SELECT w FROM WishEntity w LEFT JOIN FETCH w.user ORDER BY w.blessingCount DESC, w.createdAt DESC")
    List<WishEntity> findAllWithUserOrderByPopular();

    @Query("SELECT w FROM WishEntity w LEFT JOIN FETCH w.user WHERE w.user.id = :userId ORDER BY w.createdAt DESC")
    List<WishEntity> findByUserIdWithUserOrderByCreatedAtDesc(UUID userId);

    long countByUserIdAndIsRejectedFalse(UUID userId);

    long countByUserIdAndIsFulfilledFalseAndIsRejectedFalse(UUID userId);

    boolean existsByContentAndUserIsNull(String content);
}
