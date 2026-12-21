package com.lofi.studyroombackend.dto.response;

import java.util.List;

public record CharacterHubResponse(
        int focusCoins,
        int mysteryBoxPrice,
        int maxPresets,
        CharacterLoadoutResponse loadout,
        List<CharacterItemResponse> catalog,
        List<CharacterPresetResponse> presets,
        List<CharacterQuestResponse> quests
) {}
