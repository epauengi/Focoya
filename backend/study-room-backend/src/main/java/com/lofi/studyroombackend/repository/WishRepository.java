package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.WishEntity;
import com.lofi.studyroombackend.entity.enums.WishCategory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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

    long countByIsRejectedTrue();

    long countByIsRejectedFalse();

    long countByIsFulfilledTrueAndIsRejectedFalse();

    boolean existsByContentAndUserIsNull(String content);

    @Query(
            value = """
                    SELECT w FROM WishEntity w
                    LEFT JOIN FETCH w.user
                    WHERE (:mode = 'all'
                           OR (:mode = 'rejected' AND w.isRejected = true)
                           OR (:mode = 'active' AND w.isRejected = false)
                           OR (:mode = 'fulfilled' AND w.isRejected = false AND w.isFulfilled = true))
                      AND (:filterCategory = false OR w.category = :category)
                      AND (:q = '' OR LOWER(w.content) LIKE LOWER(CONCAT('%', :q, '%')))""",
            countQuery = """
                    SELECT COUNT(w) FROM WishEntity w
                    WHERE (:mode = 'all'
                           OR (:mode = 'rejected' AND w.isRejected = true)
                           OR (:mode = 'active' AND w.isRejected = false)
                           OR (:mode = 'fulfilled' AND w.isRejected = false AND w.isFulfilled = true))
                      AND (:filterCategory = false OR w.category = :category)
                      AND (:q = '' OR LOWER(w.content) LIKE LOWER(CONCAT('%', :q, '%')))"""
    )
    Page<WishEntity> searchForAdmin(@Param("mode") String mode,
                                    @Param("filterCategory") boolean filterCategory,
                                    @Param("category") WishCategory category,
                                    @Param("q") String q,
                                    Pageable pageable);

    List<WishEntity> findTop10ByUserIdOrderByCreatedAtDesc(UUID userId);
}
