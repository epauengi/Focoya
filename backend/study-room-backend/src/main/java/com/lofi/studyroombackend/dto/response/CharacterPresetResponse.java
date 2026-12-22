package com.lofi.studyroombackend.dto.response;

import java.time.Instant;
import java.util.UUID;

public record CharacterPresetResponse(
        UUID id,
        String name,
        String bodyToneCode,
        String headgearCode,
        String outfitCode,
        String accessoryCode,
        String auraCode,
        String frameCode,
        String avatarKey,
        Instant updatedAt
) {}
