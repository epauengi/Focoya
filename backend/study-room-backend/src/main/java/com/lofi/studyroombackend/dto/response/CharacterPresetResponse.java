package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;

import java.time.Instant;
import java.util.UUID;

public record CharacterPresetResponse(
        UUID id,
        String name,
        CharacterGender baseGender,
        CharacterBaseStyle baseStyle,
        String bodyToneCode,
        String headgearCode,
        String outfitCode,
        String accessoryCode,
        String auraCode,
        String frameCode,
        String avatarKey,
        Instant updatedAt
) {}
