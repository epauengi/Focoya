package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.BadgeEntity;
import com.lofi.studyroombackend.entity.UserBadgeEntity;
import lombok.Getter;

import java.time.Instant;
import java.util.UUID;

// Thông tin một huy hiệu user đã mở khóa kèm thời điểm đạt được (GET /api/users/me/badges).
@Getter
public class UserBadgeResponse {

    private final UUID id;
    private final String code;
    private final String name;
    private final String description;
    private final String iconKey;
    private final Instant unlockedAt;

    public UserBadgeResponse(UserBadgeEntity userBadge) {
        BadgeEntity badge = userBadge.getBadge();
        this.id = badge.getId();
        this.code = badge.getCode();
        this.name = badge.getName();
        this.description = badge.getDescription();
        this.iconKey = badge.getIconKey();
        this.unlockedAt = userBadge.getUnlockedAt();
    }
}
