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
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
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
                item("tone_porcelain", "p0", CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 0, true, null),
                item("tone_cream", "p1", CharacterItemCategory.BODY_TONE, ItemRarity.COMMON, 150, false, null),
                item("hat_beanie", "h1", CharacterItemCategory.HEADGEAR, ItemRarity.COMMON, 0, true, null),
                item("hat_cat_ears", "h4", CharacterItemCategory.HEADGEAR, ItemRarity.RARE, 650, false, null),
                item("outfit_classic", "o0", CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 0, true, null),
                item("outfit_cardigan", "o2", CharacterItemCategory.OUTFIT, ItemRarity.COMMON, 500, false, null),
                item("acc_none", "a0", CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 0, true, null),
                item("acc_glasses", "a1", CharacterItemCategory.ACCESSORY, ItemRarity.COMMON, 250, false, null),
                item("aura_none", "u0", CharacterItemCategory.AURA, ItemRarity.COMMON, 0, true, null),
                item("frame_none", "f0", CharacterItemCategory.AVATAR_FRAME, ItemRarity.COMMON, 0, true, null),
                item("frame_sakura", "f3", CharacterItemCategory.AVATAR_FRAME, ItemRarity.RARE, 550, false, null),
                item("skin_librarian", "s1", CharacterItemCategory.SKIN, ItemRarity.COMMON, 1200, false, "p1:h1:o2:a1:u0")
        );
    }

    @Test
    void encodeAvatarKey_staysCompactUnderFiftyChars() {
        String key = CharacterServiceImpl.encodeAvatarKey("p4", "h10", "o12", "a11", "u10");
        assertEquals("char:v1:p4:h10:o12:a11:u10", key);
        assertTrue(key.length() <= 50);

        String framedKey = CharacterServiceImpl.encodeAvatarKey("p4", "h10", "o12", "a11", "u10", "f7");
        assertEquals("char:v1:p4:h10:o12:a11:u10:f7", framedKey);
        assertTrue(framedKey.length() <= 50);
    }

    @Test
    void getCharacterHub_returnsDefaultsAndQuests() {
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userCharacterPresetRepository.findByUserIdOrderByCreatedAtAsc(user.getId())).thenReturn(List.of());
        when(userQuestClaimRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(studySessionRepository.sumDurationMinutesInRange(
                eq(user.getId()), eq(StudySessionStatus.COMPLETED), any(), any())).thenReturn(25L);
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED)).thenReturn(1L);

        CharacterHubResponse hub = service.getCharacterHub(user.getId(), "Asia/Ho_Chi_Minh");

        assertEquals(0, hub.focusCoins());
        assertEquals(400, hub.mysteryBoxPrice());
        assertEquals(5, hub.maxPresets());
        assertEquals("char:v1:p0:h1:o0:a0:u0", hub.loadout().avatarKey());
        assertTrue(hub.quests().stream().anyMatch(q -> q.code().equals("WELCOME_WARDROBE") && q.completed() && !q.claimed()));
        assertTrue(hub.quests().stream().anyMatch(q -> q.code().equals("DAILY_FOCUS_25") && q.completed()));
    }

    @Test
    void updateLoadout_persistsValidOwnedItemsAndRefreshesPresence() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userCharacterLoadoutRepository.findByUserId(user.getId())).thenReturn(Optional.empty());
        when(userCharacterLoadoutRepository.save(any(UserCharacterLoadoutEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setBodyToneCode("p0");
        req.setHeadgearCode("h1");
        req.setOutfitCode("o0");
        req.setAccessoryCode("a0");
        req.setAuraCode("u0");
        req.setStageSceneKey("/room-assets/study-corner.jpg");

        CharacterLoadoutResponse res = service.updateLoadout(user.getId(), req);

        assertEquals("char:v1:p0:h1:o0:a0:u0", res.avatarKey());
        assertEquals("/room-assets/study-corner.jpg", res.stageSceneKey());
        assertEquals("char:v1:p0:h1:o0:a0:u0", user.getAvatarKey());
        verify(roomPresenceService).refreshUserAvatar(user.getId(), "char:v1:p0:h1:o0:a0:u0");
    }

    @Test
    void updateLoadout_rejectsUnownedItemWithForbidden() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(catalog);
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());

        UpdateCharacterLoadoutRequest req = new UpdateCharacterLoadoutRequest();
        req.setBodyToneCode("p0");
        req.setHeadgearCode("h4"); // unowned
        req.setOutfitCode("o0");
        req.setAccessoryCode("a0");
        req.setAuraCode("u0");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.updateLoadout(user.getId(), req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
    }

    @Test
    void unlockItem_skinBundleDeductsCoinsAndGrantsBundlePieces() {
        CharacterItemEntity skin = catalog.get(catalog.size() - 1);
        CharacterItemEntity tone = catalog.get(1);
        CharacterItemEntity outfit = catalog.get(5);
        CharacterItemEntity acc = catalog.get(7);

        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(1500);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findByCode("skin_librarian")).thenReturn(Optional.of(skin));
        when(userCharacterItemRepository.existsByUserIdAndItemId(user.getId(), skin.getId())).thenReturn(false);
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));
        when(characterItemRepository.findByCategoryAndShortCode(CharacterItemCategory.BODY_TONE, "p1")).thenReturn(Optional.of(tone));
        when(characterItemRepository.findByCategoryAndShortCode(CharacterItemCategory.HEADGEAR, "h1")).thenReturn(Optional.of(catalog.get(2)));
        when(characterItemRepository.findByCategoryAndShortCode(CharacterItemCategory.OUTFIT, "o2")).thenReturn(Optional.of(outfit));
        when(characterItemRepository.findByCategoryAndShortCode(CharacterItemCategory.ACCESSORY, "a1")).thenReturn(Optional.of(acc));
        when(characterItemRepository.findByCategoryAndShortCode(CharacterItemCategory.AURA, "u0")).thenReturn(Optional.of(catalog.get(8)));

        UnlockItemResponse res = service.unlockItem(user.getId(), "skin_librarian");

        assertEquals(300, res.focusCoins());
        assertEquals(300, gp.getFocusCoins());
        assertTrue(res.unlockedCodes().contains("skin_librarian"));
        assertTrue(res.unlockedCodes().contains("tone_cream"));
        assertTrue(res.unlockedCodes().contains("outfit_cardigan"));
        assertTrue(res.unlockedCodes().contains("acc_glasses"));
    }

    @Test
    void unlockItem_rejectsInsufficientCoinsWithBadRequest() {
        CharacterItemEntity hat = catalog.get(3);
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
    void openMysteryBox_deductsCoinsAndDrawsUnownedItem() {
        GamificationProfileEntity gp = new GamificationProfileEntity();
        gp.setUser(user);
        gp.setFocusCoins(500);

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(List.of(catalog.get(0), catalog.get(1)));
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(gamificationProfileRepository.findByUserId(user.getId())).thenReturn(Optional.of(gp));

        MysteryBoxOpenResponse res = service.openMysteryBox(user.getId());

        assertEquals(100, res.focusCoins());
        assertEquals("tone_cream", res.item().code());
        assertTrue(res.item().owned());
    }

    @Test
    void openMysteryBox_whenAllOwnedThrowsConflict() {
        UserCharacterItemEntity owned = new UserCharacterItemEntity();
        owned.setUser(user);
        owned.setItem(catalog.get(1));

        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(characterItemRepository.findAllByOrderBySortOrderAsc()).thenReturn(List.of(catalog.get(0), catalog.get(1)));
        when(userCharacterItemRepository.findByUserId(user.getId())).thenReturn(List.of(owned));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> service.openMysteryBox(user.getId()));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
    }

    @Test
    void presets_createApplyAndEnforceMaxLimit() {
        when(userRepository.findByIdForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(userCharacterPresetRepository.countByUserId(user.getId())).thenReturn(5L);

        CreateCharacterPresetRequest req = new CreateCharacterPresetRequest();
        req.setName("Đêm học bài");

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
        assertEquals("char:v1:p0:h1:o0:a0:u0", created.avatarKey());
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
        when(studySessionRepository.countByUserIdAndStatus(user.getId(), StudySessionStatus.COMPLETED)).thenReturn(0L);
        when(userQuestClaimRepository.findByUserId(user.getId())).thenReturn(List.of());
        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(user.getId(), "WELCOME_WARDROBE", "ONCE"))
                .thenReturn(false);

        ClaimQuestResponse claimed = service.claimQuest(user.getId(), "WELCOME_WARDROBE", "Asia/Ho_Chi_Minh");
        assertEquals(300, claimed.coinsAwarded());
        assertEquals(350, claimed.focusCoins());
        verify(userQuestClaimRepository).save(any(UserQuestClaimEntity.class));

        when(userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(user.getId(), "WELCOME_WARDROBE", "ONCE"))
                .thenReturn(true);
        ResponseStatusException dup = assertThrows(ResponseStatusException.class,
                () -> service.claimQuest(user.getId(), "WELCOME_WARDROBE", "Asia/Ho_Chi_Minh"));
        assertEquals(HttpStatus.CONFLICT, dup.getStatusCode());
        assertFalse(dup.getReason() == null || dup.getReason().isBlank());
    }
}
