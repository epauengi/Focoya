package com.lofi.studyroombackend.dto.response;

public record CharacterQuestResponse(
        String code,
        String title,
        String description,
        String periodKey,
        long current,
        long target,
        int rewardCoins,
        boolean completed,
        boolean claimed
) {}
