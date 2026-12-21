package com.lofi.studyroombackend.dto.response;

import java.util.List;

public record MysteryBoxOpenResponse(
        CharacterItemResponse item,
        List<String> unlockedCodes,
        int focusCoins
) {}
