package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserBadgeEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface UserBadgeRepository extends JpaRepository<UserBadgeEntity, UUID> {

    // SELECT COUNT(*) FROM user_badges WHERE user_id = ?  -> số badge user đã mở khóa.
    long countByUserId(UUID userId);

    Optional<UserBadgeEntity> findByUserIdAndBadgeId(UUID userId, UUID badgeId);

    @Query("SELECT ub.badge.id, COUNT(ub) FROM UserBadgeEntity ub GROUP BY ub.badge.id")
    List<Object[]> countUnlocksGroupedByBadge();

    // Lấy danh sách badge user đã đạt kèm thông tin BadgeEntity (JOIN FETCH tránh LazyInitializationException).
    @Query("""
            SELECT ub FROM UserBadgeEntity ub
            JOIN FETCH ub.badge
            WHERE ub.user.id = :userId
            ORDER BY ub.unlockedAt DESC""")
    List<UserBadgeEntity> findByUserIdWithBadge(@Param("userId") UUID userId);

    // Lấy tập badgeId đã mở khóa của user để kiểm tra idempotent trước khi xét mở khóa mới.
    @Query("SELECT ub.badge.id FROM UserBadgeEntity ub WHERE ub.user.id = :userId")
    Set<UUID> findUnlockedBadgeIdsByUserId(@Param("userId") UUID userId);
}
