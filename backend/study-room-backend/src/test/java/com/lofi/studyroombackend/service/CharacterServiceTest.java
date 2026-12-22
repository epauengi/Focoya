package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.CreateCharacterPresetRequest;
import com.lofi.studyroombackend.dto.request.UpdateCharacterLoadoutRequest;
import com.lofi.studyroombackend.dto.response.CharacterHubResponse;
import com.lofi.studyroombackend.dto.response.CharacterLoadoutResponse;
import com.lofi.studyroombackend.dto.response.CharacterPresetResponse;
import com.lofi.studyroombackend.dto.response.ClaimQuestResponse;
import com.lofi.studyroombackend.dto.response.MysteryBoxOpenResponse;
import com.lofi.studyroombackend.dto.response.UnlockItemResponse;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import com.lofi.studyroombackend.entity.UserCharacterLoadoutEntity;
import com.lofi.studyroombackend.entity.UserCharacterPresetEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.UserQuestClaimEntity;
import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.realtime.RoomPresenceService;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.StudySessionRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterLoadoutRepository;
import com.lofi.studyroombackend.repository.UserCharacterPresetRepository;
import com.lofi.studyroombackend.repository.UserQuestClaimRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CharacterServiceTest {

    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-12-21T03:00:00Z"), ZoneOffset.UTC);

    @Mock private UserRepository userRepository;
    @Mock private GamificationProfileRepository gamificationProfileRepository;
    @Mock private StudySessionRepository studySessionRepository;
    @Mock private CharacterItemRepository characterItemRepository;
    @Mock private UserCharacterItemRepository userCharacterItemRepository;
    @Mock private UserCharacterLoadoutRepository userCharacterLoadoutRepository;
    @Mock private UserCharacterPresetRepository userCharacterPresetRepository;
    @Mock private UserQuestClaimRepository userQuestClaimRepository;
    @Mock private RoomPresenceService roomPresenceService;

    private CharacterServiceImpl service;
    private UserEntity user;
    private List<CharacterItemEntity> catalog;

    private CharacterItemEntity item(String code, String shortCode, CharacterItemCategory category,
                                     ItemRarity rarity, int price, boolean isDefault, String bundleConfig) {
        CharacterItemEntity e = new CharacterItemEntity();
        e.setId(UUID.randomUUID());
        e.setCode(code);
        e.setShortCode(shortCode);
        e.setName(code);
        e.setCategory(category);
        e.setRarity(rarity);
        e.setPriceCoins(price);
        e.setDefault(isDefault);
        e.setBundleConfig(bundleConfig);
        return e;
    }

    @BeforeEach
    void setUp() {
        service = new CharacterServiceImpl(
                userRepository, gamificationProfileRepository, studySessionRepository,
                characterItemRepository, userCharacterItemRepository,
                userCharacterLoadoutRepository, userCharacterPresetRepository,
                userQuestClaimRepository, roomPresenceService, FIXED_CLOCK, new SecureRandom());
        user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("study@focoya.test");
        user.setDisplayName("Lofi Learner");

        catalog = List.of(
                item("skin_student", "s0", CharacterItemCategory.SKIN, ItemRarity.COMMON, 0, true, null),
                item("skin_doraemon", "s8", CharacterItemCategory.SKIN, ItemRarity.LEGENDARY, 2400, false, null),
                item("skin_librarian", "s1", CharacterItemCategory.SKIN, ItemRarity.COMMON, 1100, false, "p1:h1:o2:a1:u0"),
                item("tone_porcelain", "p0", CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 0, true, null),
                item("tone_cream", "p1", CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 150, false, null),
                item("hat_hair", "h0", CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, null),
                item("hat_beanie", "h1", CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, null),
                item("hat_cat_ears", "h4", CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 650, false, null),
                item("outfit_classic", "o0", CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 0, true, null),
                item("outfit_cardigan", "o2", CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 500, false, null),
                item("acc_none", "a0", CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 0, true, null),
                item("acc_glasses", "a1", CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 250, false, null),
                item("aura_none", "u0", CharacterItemCategory.AURA, ItemRarity.COMMON, 0, true, null),
                item("frame_none", "f0", CharacterItemCategory.AVATAR_FRAME, ItemRarity.COMMON, 0, true, null),
                item("frame_sakura", "f3", CharacterItemCategory.AVATAR_FRAME, ItemRarity.RARE, 550, false, null)
        );
    }

    @Test
    void encodeAvatarKeys_stayCompactUnderFiftyChars() {
        String customFemale = CharacterServiceImpl.encodeCustomAvatarKey(CharacterGender.FEMALE, "p4", "h10", "o12", "a11", "u10");
        assertEquals("char:v2:c:f:p4:h10:o12:a11:u10", customFemale);
        assertTrue(customFemale.length() <= 50);

        String customMale = CharacterServiceImpl.encodeCustomAvatarKey(CharacterGender.MALE, "p0", "h0", "o0", "a0", "u0");
        assertEquals("char:v2:c:m:p0:h0:o0:a0:u0", customMale);
        assertTrue(customMale.length() <= 50);

        String quaterniusFemale = CharacterServiceImpl.encodeCustomAvatarKey(
                CharacterGender.FEMALE, CharacterBaseStyle.QUATERNIUS, "p4", "h10", "o12", "a11", "u10");
        assertEquals("char:v2:c:fq:p4:h10:o12:a11:u10", quaterniusFemale);
        assertTrue(quaterniusFemale.length() <= 50);

        String quaterniusMale = CharacterServiceImpl.encodeCustomAvatarKey(
                CharacterGender.MALE, CharacterBaseStyle.QUATERNIUS, "p0", "h0", "o0", "a0", "u0");
        assertEquals("char:v2:c:mq:p0:h0:o0:a0:u0", quaterniusMale);
        assertTrue(quaterniusMale.length() <= 50);

        String framedCustom = CharacterServiceImpl.encodeCustomAvatarKey(
                CharacterGender.FEMALE, CharacterBaseStyle.QUATERNIUS, "p4", "h10", "o12", "a11", "u10", "f7");
        assertEquals("char:v2:c:fq:p4:h10:o12:a11:u10:f7", framedCustom);
        assertTrue(framedCustom.length() <= 50);

        String presetKey = CharacterServiceImpl.encodePresetAvatarKey("s8");
        assertEquals("char:v2:p:s8", presetKey);
        assertTrue(presetKey.length() <= 50);

        String framedPreset = CharacterServiceImpl.encodePresetAvatarKey("s8", "f3");
        assertEquals("char:v2:p:s8:f3", framedPreset);
        assertTrue(framedPreset.length() <= 50);
    }

    @Test
    void getCharacterHub_returnsDefaultsAndQuests() {
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterItemRepository.countByUserId(user.getId())).thenReturn(3L);
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userCharacterPresetRepository.findByUserIdOrderByCreatedAtAsc(user.getId())).thenReturn(List.of());
        when(userQuestClaimRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(25L);
        when(studySessionRepository.countByUserIdAndStatusInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(2L);
        when(studySessionRepository.countDistinctRoomsInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(3L);
        when(studySessionRepository.sumDurationMinutes(
                user.getId(), StudySessionStatus.COMPLETED)).thenReturn(320L);
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED)).thenReturn(1L);

        CharacterHubResponse hub = service.getCharacterHub(user.getId(), "Asia/Ho_Chi_Minh");

        assertEquals(0, hub.focusCoins());
        assertEquals(400, hub.mysteryBoxPrice());
        assertEquals(5, hub.maxPresets());
        assertEquals(CharacterMode.CUSTOM, hub.loadout().mode());
        assertEquals(CharacterGender.FEMALE, hub.loadout().baseGender());
        assertEquals(CharacterBaseStyle.POLYFORK, hub.loadout().baseStyle());
        assertEquals("char:v2:c:f:p0:h0:o0:a0:u0", hub.loadout().avatarKey());
        assertEquals(17, hub.quests().size());
        assertEquals(6, hub.quests().stream().filter(q -> q.category().equals("DAILY")).count());
        assertEquals(4, hub.quests().stream().filter(q -> q.category().equals("WEEKLY")).count());
        assertEquals(7, hub.quests().stream().filter(q -> q.category().equals("MILESTONE")).count());
        assertTrue(hub.quests().stream().filter(q -> q.category().equals("WEEKLY"))
                .allMatch(q -> q.periodKey().equals("2026-W52")));
        assertTrue(hub.quests().stream().filter(q -> q.category().equals("MILESTONE"))
                .allMatch(q -> q.periodKey().equals("ONCE")));
        assertTrue(hub.quests().stream().anyMatch(q ->
                q.code().equals("DAILY_CHECKIN") && q.completed() && q.rewardCoins() == 100));
        assertTrue(hub.quests().stream().anyMatch(q ->
                q.code().equals("WEEKLY_ROOMS_3") && q.completed() && q.periodKey().equals("2026-W52")));
        assertTrue(hub.quests().stream().anyMatch(q ->
                q.code().equals("WELCOME_WARDROBE") && q.completed() && !q.claimed() && q.rewardCoins() == 500));
        assertTrue(hub.quests().stream().anyMatch(q -> q.code().equals("DAILY_FOCUS_25") && q.completed()));
        assertTrue(hub.quests().stream().anyMatch(q -> q.code().equals("TOTAL_FOCUS_300") && q.completed()));
        assertTrue(hub.quests().stream().anyMatch(q -> q.code().equals("COLLECTOR_3") && q.completed()));
    }

    @Test
    void updateLoadout_customModeSupportsMaleAndFemaleAndRefreshesPresence() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userCharacterLoadoutRepository.save(any(UserCharacterLoadoutEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setMode(CharacterMode.CUSTOM);
        req.setBaseGender(CharacterGender.MALE);
        req.setBodyToneCode("p0");
        req.setHeadgearCode("h1");
        req.setOutfitCode("o0");
        req.setAccessoryCode("a0");
        req.setAuraCode("u0");
        req.setStageSceneKey("/room-assets/study-corner.jpg");

        CharacterLoadoutResponse res = service.updateLoadout(user.getId(), req);

        assertEquals(CharacterMode.CUSTOM, res.mode());
        assertEquals(CharacterGender.MALE, res.baseGender());
        assertEquals(CharacterBaseStyle.POLYFORK, res.baseStyle());
        assertEquals("char:v2:c:m:p0:h1:o0:a0:u0", res.avatarKey());
        assertEquals("/room-assets/study-corner.jpg", res.stageSceneKey());
        assertEquals("char:v2:c:m:p0:h1:o0:a0:u0", user.getAvatarKey());
        verify(roomPresenceService).refreshUserAvatar(user.getId(), "char:v2:c:m:p0:h1:o0:a0:u0");
    }

    @Test
    void updateLoadout_customModeSupportsQuaterniusStyle() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userCharacterLoadoutRepository.save(any(UserCharacterLoadoutEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setMode(CharacterMode.CUSTOM);
        req.setBaseGender(CharacterGender.FEMALE);
        req.setBaseStyle(CharacterBaseStyle.QUATERNIUS);
        req.setBodyToneCode("p0");
        req.setHeadgearCode("h0");
        req.setOutfitCode("o0");
        req.setAccessoryCode("a0");
        req.setAuraCode("u0");

        CharacterLoadoutResponse res = service.updateLoadout(user.getId(), req);

        assertEquals(CharacterMode.CUSTOM, res.mode());
        assertEquals(CharacterGender.FEMALE, res.baseGender());
        assertEquals(CharacterBaseStyle.QUATERNIUS, res.baseStyle());
        assertEquals("char:v2:c:fq:p0:h0:o0:a0:u0", res.avatarKey());
        verify(roomPresenceService).refreshUserAvatar(user.getId(), "char:v2:c:fq:p0:h0:o0:a0:u0");
    }

    @Test
    void updateLoadout_presetModePreservesSavedCustomSlots() {
        UserCharacterLoadoutEntity existing = new UserCharacterLoadoutEntity();
        existing.setUser(user);
        existing.setMode(CharacterMode.CUSTOM);
        existing.setBaseGender(CharacterGender.MALE);
        existing.setBodyToneCode("p1");
        existing.setHeadgearCode("h4");
        existing.setOutfitCode("o2");
        existing.setAccessoryCode("a1");
        existing.setAuraCode("u0");

        UserCharacterItemEntity ownedPreset = new UserCharacterItemEntity();
        ownedPreset.setUser(user);
        ownedPreset.setItem(catalog.get(1)); // skin_doraemon

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of(ownedPreset));
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.of(existing));
        when(userCharacterLoadoutRepository.save(any(UserCharacterLoadoutEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setMode(CharacterMode.PRESET);
        req.setActivePresetCode("skin_doraemon");

        CharacterLoadoutResponse res = service.updateLoadout(user.getId(), req);

        assertEquals(CharacterMode.PRESET, res.mode());
        assertEquals("skin_doraemon", res.activePresetCode());
        assertEquals("char:v2:p:s8", res.avatarKey());
        // Custom avatar configuration remains untouched!
        assertEquals(CharacterGender.MALE, res.baseGender());
        assertEquals("p1", res.bodyToneCode());
        assertEquals("h4", res.headgearCode());
        assertEquals("o2", res.outfitCode());
        assertEquals("a1", res.accessoryCode());
        verify(roomPresenceService).refreshUserAvatar(user.getId(), "char:v2:p:s8");
    }

    @Test
    void updateLoadout_presetModeRejectsUnownedPresetWithForbidden() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setMode(CharacterMode.PRESET);
        req.setActivePresetCode("skin_doraemon");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.updateLoadout(user.getId(), req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void updateLoadout_rejectsUnownedCustomItemWithForbidden() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setMode(CharacterMode.CUSTOM);
        req.setBodyToneCode("p0");
        req.setHeadgearCode("h4"); // unowned
        req.setOutfitCode("o0");
        req.setAccessoryCode("a0");
        req.setAuraCode("u0");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.updateLoadout(user.getId(), req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void unlockItem_presetCharacterDoesNotGrantCustomBundlePieces() {
        CharacterItemEntity preset = catalog.get(2); // skin_librarian (has legacy bundleConfig)

        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(1500);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findByCode("skin_librarian")).thenReturn(Optional.of(preset));
        when(userCharacterItemRepository.existsByUserIdAndItemId(user.getId(), preset.getId())).thenReturn(false);
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));

        UnlockItemResponse res = service.unlockItem(user.getId(), "skin_librarian");

        assertEquals(400, res.focusCoins());
        assertEquals(400, gp.getFocusCoins());
        assertEquals(List.of("skin_librarian"), res.unlockedCodes());
    }

    @Test
    void unlockItem_rejectsInsufficientCoinsWithBadRequest() {
        CharacterItemEntity hat = catalog.get(7); // hat_cat_ears
        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(100);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findByCode("hat_cat_ears")).thenReturn(Optional.of(hat));
        when(userCharacterItemRepository.existsByUserIdAndItemId(user.getId(), hat.getId())).thenReturn(false);
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.unlockItem(user.getId(), "hat_cat_ears"));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
    }

    @Test
    void openMysteryBox_drawsOnlyCustomItemsNeverPresetCharacters() {
        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(500);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        // Only preset skin_doraemon and custom tone_cream are unowned non-default
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(List.of(catalog.get(1), catalog.get(3), catalog.get(4)));
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));

        MysteryBoxOpenResponse res = service.openMysteryBox(user.getId());

        assertEquals(100, res.focusCoins());
        assertEquals("tone_cream", res.item().code());
        assertTrue(res.item().owned());
    }

    @Test
    void openMysteryBox_whenAllCustomItemsOwnedThrowsConflict() {
        UserCharacterItemEntity owned = new UserCharacterItemEntity();
        owned.setUser(user);
        owned.setItem(catalog.get(4)); // tone_cream

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        // Preset skin_doraemon is unowned but MUST NOT be in mystery box pool!
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(List.of(catalog.get(1), catalog.get(3), catalog.get(4)));
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of(owned));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.openMysteryBox(user.getId()));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void presets_createApplyAndEnforceMaxLimitAndGender() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(userCharacterPresetRepository.countByUserId(user.getId())).thenReturn(5L);

        CreateCharacterPresetRequest req = new CreateCharacterPresetRequest();
        req.setName("Đêm học bài");
        req.setBaseGender(CharacterGender.MALE);
        req.setBaseStyle(CharacterBaseStyle.QUATERNIUS);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.createPreset(user.getId(), req));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());

        // Under limit create
        when(userCharacterPresetRepository.countByUserId(user.getId())).thenReturn(0L);
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterPresetRepository.save(any(UserCharacterPresetEntity.class))).thenAnswer(inv -> {
            UserCharacterPresetEntity saved = inv.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        CharacterPresetResponse created = service.createPreset(user.getId(), req);
        assertEquals("Đêm học bài", created.name());
        assertEquals(CharacterGender.MALE, created.baseGender());
        assertEquals(CharacterBaseStyle.QUATERNIUS, created.baseStyle());
        assertEquals("char:v2:c:mq:p0:h0:o0:a0:u0", created.avatarKey());

        // Applying a custom preset switches loadout back to CUSTOM mode with saved gender & style
        UserCharacterPresetEntity entity = new UserCharacterPresetEntity();
        entity.setId(created.id());
        entity.setUser(user);
        entity.setName("Đêm học bài");
        entity.setBaseGender(CharacterGender.MALE);
        entity.setBaseStyle(CharacterBaseStyle.QUATERNIUS);
        entity.setBodyToneCode("p0");
        entity.setHeadgearCode("h0");
        entity.setOutfitCode("o0");
        entity.setAccessoryCode("a0");
        entity.setAuraCode("u0");

        when(userCharacterPresetRepository.findByIdAndUserId(created.id(), user.getId())).thenReturn(Optional.of(entity));
        when(userCharacterLoadoutRepository.save(any(UserCharacterLoadoutEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        CharacterLoadoutResponse applied = service.applyPreset(user.getId(), created.id());
        assertEquals(CharacterMode.CUSTOM, applied.mode());
        assertEquals(CharacterGender.MALE, applied.baseGender());
        assertEquals(CharacterBaseStyle.QUATERNIUS, applied.baseStyle());
        assertEquals("char:v2:c:mq:p0:h0:o0:a0:u0", applied.avatarKey());
    }

    @Test
    void claimQuest_awardsCoinsOnceAndRejectsDuplicate() {
        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(50);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(0L);
        when(studySessionRepository.countByUserIdAndStatusInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(0L);
        when(studySessionRepository.countDistinctRoomsInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(0L);
        when(studySessionRepository.sumDurationMinutes(
                user.getId(), StudySessionStatus.COMPLETED)).thenReturn(0L);
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED)).thenReturn(0L);
        when(userCharacterItemRepository.countByUserId(user.getId())).thenReturn(0L);
        when(userQuestClaimRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(user.getId(), "WELCOME_WARDROBE", "ONCE"))
                .thenReturn(false);

        ClaimQuestResponse claimed = service.claimQuest(user.getId(), "WELCOME_WARDROBE", "Asia/Ho_Chi_Minh");
        assertEquals(500, claimed.coinsAwarded());
        assertEquals(550, claimed.focusCoins());
        verify(userQuestClaimRepository).save(any(UserQuestClaimEntity.class));

        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(user.getId(), "WELCOME_WARDROBE", "ONCE"))
                .thenReturn(true);
        ResponseStatusException dup = assertThrows(ResponseStatusException.class,
                () -> service.claimQuest(user.getId(), "WELCOME_WARDROBE", "Asia/Ho_Chi_Minh"));
        assertEquals(HttpStatus.CONFLICT, dup.getStatusCode());
        assertFalse(dup.getReason() == null || dup.getReason().isBlank());
    }

    @Test
    void claimQuest_supportsDailyAndWeeklyPeriodKeys() {
        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(100);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(0L);
        when(studySessionRepository.countByUserIdAndStatusInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(0L);
        when(studySessionRepository.countDistinctRoomsInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(3L);
        when(studySessionRepository.sumDurationMinutes(
                user.getId(), StudySessionStatus.COMPLETED)).thenReturn(0L);
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED)).thenReturn(0L);
        when(userCharacterItemRepository.countByUserId(user.getId())).thenReturn(0L);
        when(userQuestClaimRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(
                user.getId(), "DAILY_CHECKIN", "2026-12-21")).thenReturn(false);
        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(
                user.getId(), "WEEKLY_ROOMS_3", "2026-W52")).thenReturn(false);

        ClaimQuestResponse dailyClaim = service.claimQuest(user.getId(), "DAILY_CHECKIN", "Asia/Ho_Chi_Minh");
        assertEquals(100, dailyClaim.coinsAwarded());
        assertEquals(200, dailyClaim.focusCoins());

        ClaimQuestResponse weeklyClaim = service.claimQuest(user.getId(), "WEEKLY_ROOMS_3", "Asia/Ho_Chi_Minh");
        assertEquals(700, weeklyClaim.coinsAwarded());
        assertEquals(900, weeklyClaim.focusCoins());
    }
}
