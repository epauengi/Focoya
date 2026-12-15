package com.lofi.studyroombackend.repository;

import com.lofi.studyroombackend.entity.BadgeEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface BadgeRepository extends JpaRepository<BadgeEntity, UUID> {

    // DataSeeder kiểm tra badge đã tồn tại theo mã cố định chưa để tránh seed trùng khi restart.
    boolean existsByCode(String code);

    // Lấy toàn bộ catalog badge theo thứ tự ổn định.
    List<BadgeEntity> findAllByOrderByCodeAsc();
}
