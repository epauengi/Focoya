package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.CreateCharacterPresetRequest;
import com.lofi.studyroombackend.dto.request.UpdateCharacterLoadoutRequest;
import com.lofi.studyroombackend.dto.response.CharacterHubResponse;
import com.lofi.studyroombackend.dto.response.CharacterLoadoutResponse;
import com.lofi.studyroombackend.dto.response.CharacterPresetResponse;
import com.lofi.studyroombackend.dto.response.ClaimQuestResponse;
import com.lofi.studyroombackend.dto.response.MysteryBoxOpenResponse;
import com.lofi.studyroombackend.dto.response.UnlockItemResponse;

import java.util.UUID;

public interface CharacterService {
    CharacterHubResponse getCharacterHub(UUID userId, String timezone);
    CharacterLoadoutResponse updateLoadout(UUID userId, UpdateCharacterLoadoutRequest request);
    UnlockItemResponse unlockItem(UUID userId, String itemCode);
    MysteryBoxOpenResponse openMysteryBox(UUID userId);
    CharacterPresetResponse createPreset(UUID userId, CreateCharacterPresetRequest request);
    CharacterLoadoutResponse applyPreset(UUID userId, UUID presetId);
    void deletePreset(UUID userId, UUID presetId);
    ClaimQuestResponse claimQuest(UUID userId, String questCode, String timezone);
}
