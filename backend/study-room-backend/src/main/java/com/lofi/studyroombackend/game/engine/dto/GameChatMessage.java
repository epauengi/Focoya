package com.lofi.studyroombackend.game.engine.dto;

import java.time.Instant;
import java.util.UUID;

public record GameChatMessage(
        UUID id,
        UUID roomId,
        UUID senderId,
        String senderDisplayName,
        String senderAvatarKey,
        String content,
        Instant sentAt,
        long sequence,
        UUID clientMessageId
) {}
