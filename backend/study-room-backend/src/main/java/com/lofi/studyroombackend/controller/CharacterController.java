package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.request.CreateCharacterPresetRequest;
import com.lofi.studyroombackend.dto.request.UpdateCharacterLoadoutRequest;
import com.lofi.studyroombackend.dto.response.CharacterHubResponse;
import com.lofi.studyroombackend.dto.response.CharacterLoadoutResponse;
import com.lofi.studyroombackend.dto.response.CharacterPresetResponse;
import com.lofi.studyroombackend.dto.response.ClaimQuestResponse;
import com.lofi.studyroombackend.dto.response.MysteryBoxOpenResponse;
import com.lofi.studyroombackend.dto.response.UnlockItemResponse;
import com.lofi.studyroombackend.service.CharacterService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/character")
public class CharacterController {

    private final CharacterService characterService;

    public CharacterController(CharacterService characterService) {
        this.characterService = characterService;
    }

    @GetMapping("/me")
    public CharacterHubResponse getMyCharacterHub(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false) String timezone) {
        return characterService.getCharacterHub(userId, timezone);
    }

    @PutMapping("/loadout")
    public CharacterLoadoutResponse updateLoadout(
            @AuthenticationPrincipal UUID userId,
            @Valid @RequestBody UpdateCharacterLoadoutRequest request) {
        return characterService.updateLoadout(userId, request);
    }

    @PostMapping("/items/{itemCode}/unlock")
    public UnlockItemResponse unlockItem(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String itemCode) {
        return characterService.unlockItem(userId, itemCode);
    }

    @PostMapping("/mystery-box/open")
    public MysteryBoxOpenResponse openMysteryBox(
            @AuthenticationPrincipal UUID userId) {
        return characterService.openMysteryBox(userId);
    }

    @PostMapping("/presets")
    @ResponseStatus(HttpStatus.CREATED)
    public CharacterPresetResponse createPreset(
            @AuthenticationPrincipal UUID userId,
            @Valid @RequestBody CreateCharacterPresetRequest request) {
        return characterService.createPreset(userId, request);
    }

    @PostMapping("/presets/{presetId}/apply")
    public CharacterLoadoutResponse applyPreset(
            @AuthenticationPrincipal UUID userId,
            @PathVariable UUID presetId) {
        return characterService.applyPreset(userId, presetId);
    }

    @DeleteMapping("/presets/{presetId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePreset(
            @AuthenticationPrincipal UUID userId,
            @PathVariable UUID presetId) {
        characterService.deletePreset(userId, presetId);
    }

    @PostMapping("/quests/{questCode}/claim")
    public ClaimQuestResponse claimQuest(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String questCode,
            @RequestParam(required = false) String timezone) {
        return characterService.claimQuest(userId, questCode, timezone);
    }
}
