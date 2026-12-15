package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.util.List;

// Wrapper trả về danh sách tất cả huy hiệu (GET /api/badges), khớp OpenAPI { "badges": [...] }.
@Getter
public class BadgeListResponse {

    private final List<BadgeResponse> badges;

    public BadgeListResponse(List<BadgeResponse> badges) {
        this.badges = badges;
    }
}
