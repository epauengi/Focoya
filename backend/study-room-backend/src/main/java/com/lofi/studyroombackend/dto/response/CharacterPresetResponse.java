package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.enums.CharacterGender;

import java.time.Instant;
import java.util.UUID;

public record CharacterPresetResponse(
        UUID id,
        String name,
        CharacterGender baseGender,
        String bodyToneCode,
        String headgearCode,
        String outfitCode,
        String accessoryCode,
        String auraCode,
        String avatarKey,
        Instant updatedAt
) {}
