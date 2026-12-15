package com.lofi.studyroombackend.realtime;

import java.time.Instant;
import java.util.UUID;

public record RoomChatMessage(
        UUID id,
        UUID roomId,
        UUID senderId,
        String displayName,
        String avatarKey,
        String content,
        Instant sentAt,
        long sequence,
        UUID clientMessageId
) {}
