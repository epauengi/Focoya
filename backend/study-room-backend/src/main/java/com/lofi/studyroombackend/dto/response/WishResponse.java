package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.enums.WishCategory;

import java.time.Instant;
import java.util.UUID;

public record WishResponse(
        UUID id,
        String content,
        WishCategory category,
        String paperColor,
        String inkColor,
        boolean anonymous,
        boolean fulfilled,
        Instant fulfilledAt,
        int blessingCount,
        boolean blessedByMe,
        boolean mine,
        boolean rejected,
        String rejectionReason,
        String authorName,
        String authorAvatarKey,
        Instant createdAt
) {}
