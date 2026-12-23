package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.UserRole;
import com.lofi.studyroombackend.entity.enums.UserStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

// JpaRepository<UserEntity, UUID>: làm việc với bảng users, khóa chính kiểu UUID.
// Có sẵn save, findById, findAll, deleteById... không cần viết.
public interface UserRepository extends JpaRepository<UserEntity, UUID> {

    // Spring tự sinh SQL từ tên hàm: SELECT * FROM users WHERE email = ?
    Optional<UserEntity> findByEmail(String email);

    // SELECT COUNT(*) > 0 FROM users WHERE email = ?  -> dùng khi đăng ký để chặn email trùng.
    boolean existsByEmail(String email);

    // Lấy user và KHÓA dòng đó trong DB cho tới khi transaction kết thúc (SQL: SELECT ... FOR UPDATE).
    // Request khác của cùng user gọi hàm này sẽ phải chờ. Dùng ở start/finish phiên học để hai request
    // gửi cùng lúc (bấm đúp) không tạo ra 2 phiên đang chạy hoặc cộng XP 2 lần.
    // Chỉ gọi được bên trong hàm có @Transactional.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM UserEntity u WHERE u.id = :id")
    Optional<UserEntity> findByIdForUpdate(@Param("id") UUID id);

    @Query("""
            SELECT u FROM UserEntity u
            WHERE (:q = '' OR LOWER(u.email) LIKE LOWER(CONCAT('%', :q, '%'))
                   OR LOWER(u.displayName) LIKE LOWER(CONCAT('%', :q, '%')))
              AND (:filterRole = false OR u.role = :role)
              AND (:filterStatus = false OR u.status = :status)""")
    Page<UserEntity> searchForAdmin(@Param("q") String q,
                                    @Param("filterRole") boolean filterRole,
                                    @Param("role") UserRole role,
                                    @Param("filterStatus") boolean filterStatus,
                                    @Param("status") UserStatus status,
                                    Pageable pageable);

    long countByRoleAndStatus(UserRole role, UserStatus status);

    long countByStatus(UserStatus status);

    long countByCreatedAtGreaterThanEqual(Instant since);

    @Query("SELECT u.createdAt FROM UserEntity u WHERE u.createdAt >= :since")
    List<Instant> findCreatedAtSince(@Param("since") Instant since);
}
