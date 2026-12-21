package com.lofi.studyroombackend.dto.response;

public record ClaimQuestResponse(
        String questCode,
        int coinsAwarded,
        int focusCoins
) {}
