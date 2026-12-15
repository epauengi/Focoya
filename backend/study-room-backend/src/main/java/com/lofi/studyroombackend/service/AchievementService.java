package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.BadgeListResponse;
import com.lofi.studyroombackend.dto.response.UserBadgeListResponse;
import com.lofi.studyroombackend.entity.BadgeEntity;

import java.util.List;
import java.util.UUID;

public interface AchievementService {

    // Lấy danh mục toàn bộ huy hiệu trong hệ thống (GET /api/badges).
    BadgeListResponse getAllBadges();

    // Lấy danh sách huy hiệu user hiện tại đã mở khóa (GET /api/users/me/badges).
    UserBadgeListResponse getMyBadges(UUID currentUserId);

    // Đánh giá điều kiện và mở khóa các huy hiệu mới đạt được (idempotent: chạy lại không lưu trùng).
    List<BadgeEntity> evaluateAndUnlockBadges(UUID userId);
}
