package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.BadgeEntity;
import lombok.Getter;

import java.util.UUID;

// Thông tin một huy hiệu trong danh mục chung (GET /api/badges).
@Getter
public class BadgeResponse {

    private final UUID id;
    private final String code;
    private final String name;
    private final String description;
    private final String iconKey;
    private final String conditionType;
    private final int conditionValue;

    public BadgeResponse(BadgeEntity badge) {
        this.id = badge.getId();
        this.code = badge.getCode();
        this.name = badge.getName();
        this.description = badge.getDescription();
        this.iconKey = badge.getIconKey();
        this.conditionType = badge.getConditionType();
        this.conditionValue = badge.getConditionValue();
    }
}
