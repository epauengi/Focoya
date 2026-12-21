package com.lofi.studyroombackend.dto.response;

import java.util.List;

public record UnlockItemResponse(
        CharacterItemResponse item,
        List<String> unlockedCodes,
        int focusCoins
) {}
