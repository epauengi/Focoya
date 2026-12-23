package com.lofi.studyroombackend.dto.response;

import java.util.List;

public record WishListResponse(
        List<WishResponse> wishes,
        long myActiveCount,
        int maxActiveWishes
) {}
