package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.StudySessionEntity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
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

    @Query("""
            SELECT COUNT(DISTINCT s.room.id) FROM StudySessionEntity s
            WHERE s.user.id = :userId
              AND s.status = :status
              AND s.startedAt >= :fromInstant
              AND s.startedAt < :toInstant""")
    long countDistinctRoomsInRange(
            @Param("userId") UUID userId,
            @Param("status") StudySessionStatus status,
            @Param("fromInstant") Instant fromInstant,
            @Param("toInstant") Instant toInstant);

    // Bảng xếp hạng tuần (TSK-27): gộp theo user trên các phiên COMPLETED trong khoảng [weekStartInstant, weekEndInstant).
    // Xếp hạng theo tổng phút tập trung giảm dần, hòa thì ưu tiên số phiên nhiều hơn, sau đó theo tên hiển thị.
    @Query("""
            SELECT s.user.id AS userId,
                   s.user.displayName AS displayName,
                   s.user.avatarKey AS avatarKey,
                   COALESCE(SUM(s.durationMinutes), 0L) AS totalMinutes,
                   COUNT(s) AS completedSessions
            FROM StudySessionEntity s
            WHERE s.status = :status
              AND s.endedAt >= :weekStartInstant
              AND s.endedAt < :weekEndInstant
              AND s.durationMinutes IS NOT NULL
              AND s.durationMinutes > 0
            GROUP BY s.user.id, s.user.displayName, s.user.avatarKey
            ORDER BY COALESCE(SUM(s.durationMinutes), 0L) DESC, COUNT(s) DESC, s.user.displayName ASC""")
    List<WeeklyLeaderboardRow> findWeeklyLeaderboard(
            @Param("status") StudySessionStatus status,
            @Param("weekStartInstant") Instant weekStartInstant,
            @Param("weekEndInstant") Instant weekEndInstant);

    @Query("SELECT COALESCE(SUM(s.durationMinutes), 0L) FROM StudySessionEntity s WHERE s.status = :status")
    long sumAllDurationMinutesByStatus(@Param("status") StudySessionStatus status);

    long countByStatus(StudySessionStatus status);

    @Query("""
            SELECT s.user.id, COALESCE(SUM(s.durationMinutes), 0L), COUNT(s)
            FROM StudySessionEntity s
            WHERE s.user.id IN :userIds AND s.status = :status
            GROUP BY s.user.id""")
    List<Object[]> aggregateByUserIds(@Param("userIds") Collection<UUID> userIds,
                                      @Param("status") StudySessionStatus status);

    @Query("""
            SELECT s.startedAt, COALESCE(s.durationMinutes, 0)
            FROM StudySessionEntity s
            WHERE s.status = :status AND s.startedAt >= :since""")
    List<Object[]> findCompletedTimestampsAndMinutesSince(@Param("status") StudySessionStatus status,
                                                          @Param("since") Instant since);

    @Query("""
            SELECT COUNT(s) FROM StudySessionEntity s
            WHERE s.status = :status
              AND s.durationMinutes >= :minMinutes
              AND s.startedAt >= :since""")
    long countFlaggedSince(@Param("status") StudySessionStatus status,
                           @Param("minMinutes") int minMinutes,
                           @Param("since") Instant since);

    @Query(
            value = """
                    SELECT s FROM StudySessionEntity s
                    JOIN FETCH s.user
                    JOIN FETCH s.room
                    WHERE (:filterUser = false OR s.user.id = :userId)
                      AND (:filterRoom = false OR s.room.id = :roomId)
                      AND (:filterStatus = false OR s.status = :status)
                      AND (:filterMinDuration = false OR s.durationMinutes >= :minDuration)""",
            countQuery = """
                    SELECT COUNT(s) FROM StudySessionEntity s
                    WHERE (:filterUser = false OR s.user.id = :userId)
                      AND (:filterRoom = false OR s.room.id = :roomId)
                      AND (:filterStatus = false OR s.status = :status)
                      AND (:filterMinDuration = false OR s.durationMinutes >= :minDuration)"""
    )
    Page<StudySessionEntity> searchForAdmin(@Param("filterUser") boolean filterUser,
                                            @Param("userId") UUID userId,
                                            @Param("filterRoom") boolean filterRoom,
                                            @Param("roomId") UUID roomId,
                                            @Param("filterStatus") boolean filterStatus,
                                            @Param("status") StudySessionStatus status,
                                            @Param("filterMinDuration") boolean filterMinDuration,
                                            @Param("minDuration") Integer minDuration,
                                            Pageable pageable);

    @Query("""
            SELECT s FROM StudySessionEntity s
            JOIN FETCH s.room
            WHERE s.user.id = :userId
            ORDER BY s.startedAt DESC""")
    List<StudySessionEntity> findRecentByUserId(@Param("userId") UUID userId, Pageable pageable);
}
