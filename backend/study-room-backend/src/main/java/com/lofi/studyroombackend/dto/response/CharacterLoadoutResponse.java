package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;
import com.lofi.studyroombackend.entity.enums.CharacterMode;

public record CharacterLoadoutResponse(
        CharacterMode mode,
        String activePresetCode,
        CharacterGender baseGender,
        CharacterBaseStyle baseStyle,
        String bodyToneCode,
        String headgearCode,
        String outfitCode,
        String accessoryCode,
        String auraCode,
        String frameCode,
        String stageSceneKey,
        String avatarKey
) {}
