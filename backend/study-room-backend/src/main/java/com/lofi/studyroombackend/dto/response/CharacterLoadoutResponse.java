package com.lofi.studyroombackend.dto.response;

public record CharacterLoadoutResponse(
        String bodyToneCode,
        String headgearCode,
        String outfitCode,
        String accessoryCode,
        String auraCode,
        String frameCode,
        String stageSceneKey,
        String avatarKey
) {}
