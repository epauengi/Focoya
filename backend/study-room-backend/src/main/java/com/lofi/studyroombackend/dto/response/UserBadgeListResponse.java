package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.util.List;

// Wrapper trả về danh sách huy hiệu user hiện tại đã đạt (GET /api/users/me/badges), khớp OpenAPI { "badges": [...] }.
@Getter
public class UserBadgeListResponse {

    private final List<UserBadgeResponse> badges;

    public UserBadgeListResponse(List<UserBadgeResponse> badges) {
        this.badges = badges;
    }
}
