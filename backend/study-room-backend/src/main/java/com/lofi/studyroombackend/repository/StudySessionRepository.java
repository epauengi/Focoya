package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StudySessionRepository extends JpaRepository<StudySessionEntity, UUID> {

    // Tổng số phút học của 1 user, chỉ tính session có trạng thái truyền vào (thường là COMPLETED).
    // Chưa có session nào thì SUM trả NULL -> COALESCE đổi thành 0.
    @Query("""
            SELECT COALESCE(SUM(s.durationMinutes), 0L) FROM StudySessionEntity s
            WHERE s.user.id = :userId AND s.status = :status""")
    long sumDurationMinutes(@Param("userId") UUID userId, @Param("status") StudySessionStatus status);

    // Tổng số phút học của 1 user trong khoảng [fromInstant, toInstant) (dùng cho tiến độ Daily Goal hôm nay).
    // Khớp index idx_ss_user_started (user_id, started_at).
    @Query("""
            SELECT COALESCE(SUM(s.durationMinutes), 0L) FROM StudySessionEntity s
            WHERE s.user.id = :userId
              AND s.status = :status
              AND s.startedAt >= :fromInstant
              AND s.startedAt < :toInstant""")
    long sumDurationMinutesInRange(
            @Param("userId") UUID userId,
            @Param("status") StudySessionStatus status,
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant);

    // Lịch sử học có phân trang + filter
    @Query(
            value = """
                    SELECT s FROM StudySessionEntity s
                    JOIN FETCH s.room
                    WHERE s.user.id = :userId
                      AND (:filterByRoom = false OR s.room.id = :roomId)
                      AND (:filterByStatus = false OR s.status = :status)
                      AND (:filterByFrom = false OR s.startedAt >= :fromInstant)
                      AND (:filterByTo = false OR s.startedAt < :toInstant)""",
            countQuery = """
                    SELECT COUNT(s) FROM StudySessionEntity s
                    WHERE s.user.id = :userId
                      AND (:filterByRoom = false OR s.room.id = :roomId)
                      AND (:filterByStatus = false OR s.status = :status)
                      AND (:filterByFrom = false OR s.startedAt >= :fromInstant)
                      AND (:filterByTo = false OR s.startedAt < :toInstant)"""
    )
    Page<StudySessionEntity> findHistory(
            @Param("userId") UUID userId,
            @Param("filterByRoom") boolean filterByRoom,
            @Param("roomId") UUID roomId,
            @Param("filterByStatus") boolean filterByStatus,
            @Param("status") StudySessionStatus status,
            @Param("filterByFrom") boolean filterByFrom,
            @Param("fromInstant") Instant fromInstant,
            @Param("filterByTo") boolean filterByTo,
            @Param("toInstant") Instant toInstant,
            Pageable pageable);

    // Lấy toàn bộ phiên học của 1 user 
    @Query("""
            SELECT s FROM StudySessionEntity s
            JOIN FETCH s.room
            WHERE s.user.id = :userId
              AND s.status = :status
              AND s.startedAt >= :fromInstant
              AND s.startedAt < :toInstant
            ORDER BY s.startedAt ASC""")
    List<StudySessionEntity> findSessionsWithRoomInRange(
            @Param("userId") UUID userId,
            @Param("status") StudySessionStatus status,
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant);

    // Phiên mới nhất của 1 user theo trạng thái. Dùng để tìm phiên IN_PROGRESS (phiên đang chạy).
    // SELECT * FROM study_sessions WHERE user_id = ? AND status = ? ORDER BY started_at DESC LIMIT 1
    Optional<StudySessionEntity> findFirstByUserIdAndStatusOrderByStartedAtDesc(UUID userId, StudySessionStatus status);

    // Đếm tổng số phiên học của 1 user theo trạng thái (dùng cho badge FIRST_STEP, STUDY_HABIT).
    long countByUserIdAndStatus(UUID userId, StudySessionStatus status);

    // Đếm số phiên học của 1 user trong khoảng [fromInstant, toInstant) (dùng cho badge SPEED_RUNNER trong 1 ngày).
    @Query("""
            SELECT COUNT(s) FROM StudySessionEntity s
            WHERE s.user.id = :userId
              AND s.status = :status
              AND s.startedAt >= :fromInstant
              AND s.startedAt < :toInstant""")
    long countByUserIdAndStatusInRange(
            @Param("userId") UUID userId,
            @Param("status") StudySessionStatus status,
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant);
}
