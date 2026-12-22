package com.lofi.studyroombackend.realtime;

import java.time.Instant;
import java.util.UUID;

public record RoomReactionEvent(
        String type,
        UUID roomId,
        String id,
        UUID userId,
        String displayName,
        String stickerId,
        Instant sentAt
) {}
