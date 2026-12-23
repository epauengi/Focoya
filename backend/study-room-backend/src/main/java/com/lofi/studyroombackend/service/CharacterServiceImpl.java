package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.CreateCharacterPresetRequest;
import com.lofi.studyroombackend.dto.request.UpdateCharacterLoadoutRequest;
import com.lofi.studyroombackend.dto.response.CharacterHubResponse;
import com.lofi.studyroombackend.dto.response.CharacterItemResponse;
import com.lofi.studyroombackend.dto.response.CharacterLoadoutResponse;
import com.lofi.studyroombackend.dto.response.CharacterPresetResponse;
import com.lofi.studyroombackend.dto.response.CharacterQuestResponse;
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
import com.lofi.studyroombackend.entity.enums.ItemUnlockSource;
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
import com.lofi.studyroombackend.repository.WishRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.IsoFields;
import java.time.temporal.TemporalAdjusters;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class CharacterServiceImpl implements CharacterService {

    static final int MYSTERY_BOX_PRICE = 400;
    static final int MAX_PRESETS = 5;
    static final String DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
    static final int DEFAULT_DAILY_GOAL_MINUTES = 60;
    static final String DEFAULT_SCENE = "/room-assets/midnight.png";

    static final Set<String> ALLOWED_SCENES = Set.of(
            "/room-assets/midnight.png",
            "/room-assets/study-corner.jpg",
            "/room-assets/sakura-garden.jpg",
            "/room-assets/space-station.jpg",
            "/room-assets/rainy.jpg",
            "/room-assets/autumn.png",
            "/room-assets/sunset.jpg"
    );

    private static final String DEFAULT_PRESET_CODE = "skin_student";
    private static final String DEFAULT_PRESET_SHORT = "s0";
    private static final CharacterGender DEFAULT_GENDER = CharacterGender.FEMALE;
    private static final CharacterBaseStyle DEFAULT_BASE_STYLE = CharacterBaseStyle.POLYFORK;
    private static final String DEFAULT_TONE = "p0";
    private static final String DEFAULT_HAT = "h0";
    private static final String DEFAULT_OUTFIT = "o0";
    private static final String DEFAULT_ACC = "a0";
    private static final String DEFAULT_AURA = "u0";
    private static final String DEFAULT_FRAME = "f0";

    private final UserRepository userRepository;
    private final GamificationProfileRepository gamificationProfileRepository;
    private final StudySessionRepository studySessionRepository;
    private final CharacterItemRepository characterItemRepository;
    private final UserCharacterItemRepository userCharacterItemRepository;
    private final UserCharacterLoadoutRepository userCharacterLoadoutRepository;
    private final UserCharacterPresetRepository userCharacterPresetRepository;
    private final UserQuestClaimRepository userQuestClaimRepository;
    private final RoomPresenceService roomPresenceService;
    private final Clock clock;
    private final SecureRandom random;

    @Autowired(required = false)
    private WishRepository wishRepository;

    @Autowired
    public CharacterServiceImpl(UserRepository userRepository,
                                GamificationProfileRepository gamificationProfileRepository,
                                StudySessionRepository studySessionRepository,
                                CharacterItemRepository characterItemRepository,
                                UserCharacterItemRepository userCharacterItemRepository,
                                UserCharacterLoadoutRepository userCharacterLoadoutRepository,
                                UserCharacterPresetRepository userCharacterPresetRepository,
                                UserQuestClaimRepository userQuestClaimRepository,
                                RoomPresenceService roomPresenceService) {
        this(userRepository, gamificationProfileRepository, studySessionRepository,
                characterItemRepository, userCharacterItemRepository,
                userCharacterLoadoutRepository, userCharacterPresetRepository,
                userQuestClaimRepository, roomPresenceService, Clock.systemUTC(), new SecureRandom());
    }

    CharacterServiceImpl(UserRepository userRepository,
                         GamificationProfileRepository gamificationProfileRepository,
                         StudySessionRepository studySessionRepository,
                         CharacterItemRepository characterItemRepository,
                         UserCharacterItemRepository userCharacterItemRepository,
                         UserCharacterLoadoutRepository userCharacterLoadoutRepository,
                         UserCharacterPresetRepository userCharacterPresetRepository,
                         UserQuestClaimRepository userQuestClaimRepository,
                         RoomPresenceService roomPresenceService,
                         Clock clock,
                         SecureRandom random) {
        this.userRepository = userRepository;
        this.gamificationProfileRepository = gamificationProfileRepository;
        this.studySessionRepository = studySessionRepository;
        this.characterItemRepository = characterItemRepository;
        this.userCharacterItemRepository = userCharacterItemRepository;
        this.userCharacterLoadoutRepository = userCharacterLoadoutRepository;
        this.userCharacterPresetRepository = userCharacterPresetRepository;
        this.userQuestClaimRepository = userQuestClaimRepository;
        this.roomPresenceService = roomPresenceService;
        this.clock = clock;
        this.random = random;
    }

    public static String encodePresetAvatarKey(String presetShortCode) {
        return encodePresetAvatarKey(presetShortCode, DEFAULT_FRAME);
    }

    public static String encodePresetAvatarKey(String presetShortCode, String frame) {
        String safeFrame = normalizeFrame(frame);
        String encoded = "char:v2:p:" + presetShortCode
                + (DEFAULT_FRAME.equals(safeFrame) ? "" : ":" + safeFrame);
        if (encoded.length() > 50) {
            throw new IllegalStateException("Encoded preset avatarKey exceeds 50 chars: " + encoded.length());
        }
        return encoded;
    }

    public static String encodeCustomAvatarKey(CharacterGender gender,
                                                 String bodyTone,
                                                 String headgear,
                                                 String outfit,
                                                 String accessory,
                                                 String aura) {
        return encodeCustomAvatarKey(gender, DEFAULT_BASE_STYLE, bodyTone, headgear, outfit, accessory, aura, DEFAULT_FRAME);
    }

    public static String encodeCustomAvatarKey(CharacterGender gender,
                                                 CharacterBaseStyle baseStyle,
                                                 String bodyTone,
                                                 String headgear,
                                                 String outfit,
                                                 String accessory,
                                                 String aura) {
        return encodeCustomAvatarKey(gender, baseStyle, bodyTone, headgear, outfit, accessory, aura, DEFAULT_FRAME);
    }

    public static String encodeCustomAvatarKey(CharacterGender gender,
                                                 CharacterBaseStyle baseStyle,
                                                 String bodyTone,
                                                 String headgear,
                                                 String outfit,
                                                 String accessory,
                                                 String aura,
                                                 String frame) {
        String g = (gender == CharacterGender.MALE) ? "m" : "f";
        String suffix = (baseStyle == CharacterBaseStyle.QUATERNIUS) ? "q" : "";
        String safeFrame = normalizeFrame(frame);
        String encoded = "char:v2:c:" + g + suffix + ":" + bodyTone + ":" + headgear + ":" + outfit + ":" + accessory + ":" + aura
                + (DEFAULT_FRAME.equals(safeFrame) ? "" : ":" + safeFrame);
        if (encoded.length() > 50) {
            throw new IllegalStateException("Encoded custom avatarKey exceeds 50 chars: " + encoded.length());
        }
        return encoded;
    }

    public static String encodeAvatarKey(String bodyTone, String headgear, String outfit, String accessory, String aura) {
        return encodeCustomAvatarKey(DEFAULT_GENDER, DEFAULT_BASE_STYLE, bodyTone, headgear, outfit, accessory, aura, DEFAULT_FRAME);
    }

    private static String normalizeFrame(String frameCode) {
        return (frameCode == null || frameCode.isBlank()) ? DEFAULT_FRAME : frameCode.trim();
    }

    @Override
    @Transactional(readOnly = true)
    public CharacterHubResponse getCharacterHub(UUID userId, String timezone) {
        ensureUserExists(userId);
        ZoneId zoneId = resolveZoneId(timezone);

        Optional<GamificationProfileEntity> gpOpt = gamificationProfileRepository.findByUserId(userId);
        int focusCoins = gpOpt.map(GamificationProfileEntity::getFocusCoins).orElse(0);
        int dailyGoalMinutes = gpOpt.map(GamificationProfileEntity::getDailyGoalMinutes).orElse(DEFAULT_DAILY_GOAL_MINUTES);
        int longestStreak = gpOpt.map(GamificationProfileEntity::getLongestStreak).orElse(0);

        List<CharacterItemEntity> catalog = characterItemRepository.findAllByOrderBySortOrderAsc();
        Set<String> ownedCodes = loadOwnedCodes(userId, catalog);

        List<CharacterItemResponse> itemResponses = catalog.stream()
                .filter(item -> item.isAvailable() || ownedCodes.contains(item.getCode()))
                .map(item -> toItemResponse(item, ownedCodes.contains(item.getCode())))
                .toList();

        UserCharacterLoadoutEntity loadout = userCharacterLoadoutRepository.findByUserId(userId)
                .orElseGet(this::defaultLoadout);
        CharacterLoadoutResponse loadoutResponse = toLoadoutResponse(loadout, catalog);

        List<CharacterPresetResponse> presets = userCharacterPresetRepository
                .findByUserIdOrderByCreatedAtAsc(userId).stream()
                .map(this::toPresetResponse)
                .toList();

        List<CharacterQuestResponse> quests = buildQuests(userId, zoneId, dailyGoalMinutes, longestStreak);

        return new CharacterHubResponse(
                focusCoins,
                MYSTERY_BOX_PRICE,
                MAX_PRESETS,
                loadoutResponse,
                itemResponses,
                presets,
                quests
        );
    }

    @Override
    @Transactional
    public CharacterLoadoutResponse updateLoadout(UUID userId, UpdateCharacterLoadoutRequest request) {
        UserEntity user = lockUser(userId);
        List<CharacterItemEntity> catalog = characterItemRepository.findAllByOrderBySortOrderAsc();
        Set<String> ownedCodes = loadOwnedCodes(userId, catalog);

        CharacterMode mode = request.getMode() != null ? request.getMode() : CharacterMode.CUSTOM;
        String frameCode = request.getFrameCode() != null && !request.getFrameCode().isBlank()
                ? normalizeFrame(request.getFrameCode())
                : null;
        if (frameCode != null) {
            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.AVATAR_FRAME, frameCode);
        }
        String sceneKey = resolveScene(request.getStageSceneKey());

        UserCharacterLoadoutEntity loadout = userCharacterLoadoutRepository.findByUserId(userId)
                .orElseGet(() -> {
                    UserCharacterLoadoutEntity created = new UserCharacterLoadoutEntity();
                    created.setUser(user);
                    return created;
                });

        if (mode == CharacterMode.PRESET) {
            String presetCode = request.getActivePresetCode();
            if (presetCode == null || presetCode.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng chọn nhân vật có sẵn");
            }
            CharacterItemEntity preset = catalog.stream()
                    .filter(item -> item.getCategory() == CharacterItemCategory.SKIN && item.getCode().equals(presetCode))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Nhân vật '" + presetCode + "' không tồn tại"));
            if (!ownedCodes.contains(preset.getCode())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Bạn chưa mở khóa nhân vật '" + preset.getName() + "'");
            }
            // Strict separation: never overwrite custom slots when equipping a preset character.
            loadout.setMode(CharacterMode.PRESET);
            loadout.setActivePresetCode(preset.getCode());
        } else {
            String tone = requireSlotCode(request.getBodyToneCode(), "tông màu");
            String hat = requireSlotCode(request.getHeadgearCode(), "mũ/tóc");
            String outfit = requireSlotCode(request.getOutfitCode(), "trang phục");
            String acc = requireSlotCode(request.getAccessoryCode(), "phụ kiện");
            String aura = requireSlotCode(request.getAuraCode(), "hào quang");

            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.BODY_TONE, tone);
            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.HEADGEAR, hat);
            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.OUTFIT, outfit);
            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.ACCESSORY, acc);
            validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.AURA, aura);

            CharacterGender gender = request.getBaseGender() != null
                    ? request.getBaseGender()
                    : (loadout.getBaseGender() != null ? loadout.getBaseGender() : DEFAULT_GENDER);
            CharacterBaseStyle baseStyle = request.getBaseStyle() != null
                    ? request.getBaseStyle()
                    : (loadout.getBaseStyle() != null ? loadout.getBaseStyle() : DEFAULT_BASE_STYLE);

            loadout.setMode(CharacterMode.CUSTOM);
            loadout.setBaseGender(gender);
            loadout.setBaseStyle(baseStyle);
            loadout.setBodyToneCode(tone);
            loadout.setHeadgearCode(hat);
            loadout.setOutfitCode(outfit);
            loadout.setAccessoryCode(acc);
            loadout.setAuraCode(aura);
        }

        if (frameCode != null) {
            loadout.setFrameCode(frameCode);
        } else if (loadout.getFrameCode() == null || loadout.getFrameCode().isBlank()) {
            loadout.setFrameCode(DEFAULT_FRAME);
        }

        if (request.getStageSceneKey() != null && !request.getStageSceneKey().isBlank()) {
            loadout.setStageSceneKey(sceneKey);
        }
        loadout = userCharacterLoadoutRepository.save(loadout);

        CharacterLoadoutResponse response = toLoadoutResponse(loadout, catalog);
        user.setAvatarKey(response.avatarKey());
        userRepository.save(user);
        refreshPresenceSafely(userId, response.avatarKey());

        return response;
    }

    @Override
    @Transactional
    public UnlockItemResponse unlockItem(UUID userId, String itemCode) {
        UserEntity user = lockUser(userId);
        CharacterItemEntity item = characterItemRepository.findByCode(itemCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy vật phẩm"));

        if (item.isDefault()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Vật phẩm mặc định đã có sẵn trong tủ đồ");
        }
        if (!item.isAvailable()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vật phẩm này hiện tạm ngừng mở bán");
        }
        if (userCharacterItemRepository.existsByUserIdAndItemId(userId, item.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bạn đã sở hữu vật phẩm này");
        }

        GamificationProfileEntity gp = findOrCreateProfile(user);
        if (gp.getFocusCoins() < item.getPriceCoins()) {
            int missing = item.getPriceCoins() - gp.getFocusCoins();
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Bạn cần thêm " + missing + " Xu Tập Trung để mở khóa vật phẩm này");
        }

        gp.setFocusCoins(gp.getFocusCoins() - item.getPriceCoins());
        gamificationProfileRepository.save(gp);

        List<String> unlockedCodes = grantItemAndBundle(user, item, ItemUnlockSource.PURCHASE);
        return new UnlockItemResponse(toItemResponse(item, true), unlockedCodes, gp.getFocusCoins());
    }

    @Override
    @Transactional
    public MysteryBoxOpenResponse openMysteryBox(UUID userId) {
        UserEntity user = lockUser(userId);
        List<CharacterItemEntity> catalog = characterItemRepository.findAllByOrderBySortOrderAsc();
        Set<String> ownedCodes = loadOwnedCodes(userId, catalog);

        // Mystery box only draws unowned non-default Custom Avatar items (never Preset Characters).
        List<CharacterItemEntity> pool = catalog.stream()
                .filter(item -> !item.isDefault()
                        && item.isAvailable()
                        && item.getCategory() != CharacterItemCategory.SKIN
                        && !ownedCodes.contains(item.getCode()))
                .toList();
        if (pool.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bạn đã sở hữu toàn bộ vật phẩm trong tủ đồ");
        }

        GamificationProfileEntity gp = findOrCreateProfile(user);
        if (gp.getFocusCoins() < MYSTERY_BOX_PRICE) {
            int missing = MYSTERY_BOX_PRICE - gp.getFocusCoins();
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Bạn cần thêm " + missing + " Xu Tập Trung để mở Hộp bí ẩn");
        }

        gp.setFocusCoins(gp.getFocusCoins() - MYSTERY_BOX_PRICE);
        gamificationProfileRepository.save(gp);

        CharacterItemEntity drawn = drawWeightedItem(pool);
        List<String> unlockedCodes = grantItemAndBundle(user, drawn, ItemUnlockSource.MYSTERY_BOX);
        return new MysteryBoxOpenResponse(toItemResponse(drawn, true), unlockedCodes, gp.getFocusCoins());
    }

    @Override
    @Transactional
    public CharacterPresetResponse createPreset(UUID userId, CreateCharacterPresetRequest request) {
        UserEntity user = lockUser(userId);
        if (userCharacterPresetRepository.countByUserId(userId) >= MAX_PRESETS) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Chỉ lưu được tối đa " + MAX_PRESETS + " bộ ngoại hình. Hãy xóa bớt một bộ trước khi tạo mới.");
        }

        UserCharacterLoadoutEntity current = userCharacterLoadoutRepository.findByUserId(userId)
                .orElseGet(this::defaultLoadout);

        CharacterGender gender = request.getBaseGender() != null
                ? request.getBaseGender()
                : (current.getBaseGender() != null ? current.getBaseGender() : DEFAULT_GENDER);
        CharacterBaseStyle baseStyle = request.getBaseStyle() != null
                ? request.getBaseStyle()
                : (current.getBaseStyle() != null ? current.getBaseStyle() : DEFAULT_BASE_STYLE);
        String tone = request.getBodyToneCode() != null ? request.getBodyToneCode() : current.getBodyToneCode();
        String hat = request.getHeadgearCode() != null ? request.getHeadgearCode() : current.getHeadgearCode();
        String outfit = request.getOutfitCode() != null ? request.getOutfitCode() : current.getOutfitCode();
        String acc = request.getAccessoryCode() != null ? request.getAccessoryCode() : current.getAccessoryCode();
        String aura = request.getAuraCode() != null ? request.getAuraCode() : current.getAuraCode();
        String frame = request.getFrameCode() != null ? normalizeFrame(request.getFrameCode()) : normalizeFrame(current.getFrameCode());

        List<CharacterItemEntity> catalog = characterItemRepository.findAllByOrderBySortOrderAsc();
        Set<String> ownedCodes = loadOwnedCodes(userId, catalog);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.BODY_TONE, tone);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.HEADGEAR, hat);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.OUTFIT, outfit);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.ACCESSORY, acc);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.AURA, aura);
        validateSlotOwnership(catalog, ownedCodes, CharacterItemCategory.AVATAR_FRAME, frame);

        UserCharacterPresetEntity preset = new UserCharacterPresetEntity();
        preset.setUser(user);
        preset.setName(request.getName().trim());
        preset.setBaseGender(gender);
        preset.setBaseStyle(baseStyle);
        preset.setBodyToneCode(tone);
        preset.setHeadgearCode(hat);
        preset.setOutfitCode(outfit);
        preset.setAccessoryCode(acc);
        preset.setAuraCode(aura);
        preset.setFrameCode(frame);
        preset = userCharacterPresetRepository.save(preset);

        return toPresetResponse(preset);
    }

    @Override
    @Transactional
    public CharacterLoadoutResponse applyPreset(UUID userId, UUID presetId) {
        UserEntity user = lockUser(userId);
        UserCharacterPresetEntity preset = userCharacterPresetRepository.findByIdAndUserId(presetId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy bộ ngoại hình"));

        List<CharacterItemEntity> catalog = characterItemRepository.findAllByOrderBySortOrderAsc();
        UserCharacterLoadoutEntity loadout = userCharacterLoadoutRepository.findByUserId(userId)
                .orElseGet(() -> {
                    UserCharacterLoadoutEntity created = new UserCharacterLoadoutEntity();
                    created.setUser(user);
                    return created;
                });

        CharacterGender gender = preset.getBaseGender() != null ? preset.getBaseGender() : DEFAULT_GENDER;
        CharacterBaseStyle baseStyle = preset.getBaseStyle() != null ? preset.getBaseStyle() : DEFAULT_BASE_STYLE;
        loadout.setMode(CharacterMode.CUSTOM);
        loadout.setBaseGender(gender);
        loadout.setBaseStyle(baseStyle);
        loadout.setBodyToneCode(preset.getBodyToneCode());
        loadout.setHeadgearCode(preset.getHeadgearCode());
        loadout.setOutfitCode(preset.getOutfitCode());
        loadout.setAccessoryCode(preset.getAccessoryCode());
        loadout.setAuraCode(preset.getAuraCode());
        loadout.setFrameCode(normalizeFrame(preset.getFrameCode()));
        loadout = userCharacterLoadoutRepository.save(loadout);

        CharacterLoadoutResponse response = toLoadoutResponse(loadout, catalog);
        user.setAvatarKey(response.avatarKey());
        userRepository.save(user);
        refreshPresenceSafely(userId, response.avatarKey());

        return response;
    }

    @Override
    @Transactional
    public void deletePreset(UUID userId, UUID presetId) {
        lockUser(userId);
        UserCharacterPresetEntity preset = userCharacterPresetRepository.findByIdAndUserId(presetId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy bộ ngoại hình"));
        userCharacterPresetRepository.delete(preset);
    }

    @Override
    @Transactional
    public ClaimQuestResponse claimQuest(UUID userId, String questCode, String timezone) {
        UserEntity user = lockUser(userId);
        ZoneId zoneId = resolveZoneId(timezone);

        GamificationProfileEntity gp = findOrCreateProfile(user);
        List<CharacterQuestResponse> quests = buildQuests(
                userId, zoneId, gp.getDailyGoalMinutes(), gp.getLongestStreak());

        CharacterQuestResponse quest = quests.stream()
                .filter(q -> q.code().equals(questCode))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nhiệm vụ"));

        if (!quest.completed()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nhiệm vụ chưa hoàn thành để nhận thưởng");
        }
        if (quest.claimed() || userQuestClaimRepository.existsByUserIdAndQuestCodeAndPeriodKey(
                userId, quest.code(), quest.periodKey())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Bạn đã nhận thưởng nhiệm vụ này");
        }

        UserQuestClaimEntity claim = new UserQuestClaimEntity();
        claim.setUser(user);
        claim.setQuestCode(quest.code());
        claim.setPeriodKey(quest.periodKey());
        claim.setCoinsAwarded(quest.rewardCoins());
        userQuestClaimRepository.save(claim);

        gp.setFocusCoins(gp.getFocusCoins() + quest.rewardCoins());
        gamificationProfileRepository.save(gp);

        return new ClaimQuestResponse(quest.code(), quest.rewardCoins(), gp.getFocusCoins());
    }

    private List<String> grantItemAndBundle(UserEntity user, CharacterItemEntity item, ItemUnlockSource source) {
        List<String> unlocked = new ArrayList<>();
        // Strict separation: Preset Characters (SKIN) are standalone fixed characters and do NOT grant custom items.
        saveOwnershipIfMissing(user, item, source, unlocked);
        return unlocked;
    }

    private void saveOwnershipIfMissing(UserEntity user,
                                        CharacterItemEntity item,
                                        ItemUnlockSource source,
                                        List<String> unlockedCodes) {
        if (!userCharacterItemRepository.existsByUserIdAndItemId(user.getId(), item.getId())) {
            UserCharacterItemEntity ownership = new UserCharacterItemEntity();
            ownership.setUser(user);
            ownership.setItem(item);
            ownership.setSource(source);
            userCharacterItemRepository.save(ownership);
            unlockedCodes.add(item.getCode());
        }
    }

    private CharacterItemEntity drawWeightedItem(List<CharacterItemEntity> pool) {
        Map<ItemRarity, List<CharacterItemEntity>> byRarity = new HashMap<>();
        for (CharacterItemEntity item : pool) {
            byRarity.computeIfAbsent(item.getRarity(), ignored -> new ArrayList<>()).add(item);
        }

        int commonWeight = byRarity.containsKey(ItemRarity.COMMON) ? 60 : 0;
        int rareWeight = byRarity.containsKey(ItemRarity.RARE) ? 30 : 0;
        int legendaryWeight = byRarity.containsKey(ItemRarity.LEGENDARY) ? 10 : 0;
        int totalWeight = commonWeight + rareWeight + legendaryWeight;

        int roll = random.nextInt(totalWeight);
        ItemRarity chosenRarity;
        if (roll < commonWeight) {
            chosenRarity = ItemRarity.COMMON;
        } else if (roll < commonWeight + rareWeight) {
            chosenRarity = ItemRarity.RARE;
        } else {
            chosenRarity = ItemRarity.LEGENDARY;
        }

        List<CharacterItemEntity> candidates = byRarity.get(chosenRarity);
        return candidates.get(random.nextInt(candidates.size()));
    }

    private List<CharacterQuestResponse> buildQuests(UUID userId,
                                                     ZoneId zoneId,
                                                     int dailyGoalMinutes,
                                                     int longestStreak) {
        LocalDate today = LocalDate.now(clock.withZone(zoneId));
        String todayKey = today.toString();
        Instant todayStart = today.atStartOfDay(zoneId).toInstant();
        Instant tomorrowStart = today.plusDays(1).atStartOfDay(zoneId).toInstant();

        LocalDate weekStartDate = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Instant weekStart = weekStartDate.atStartOfDay(zoneId).toInstant();
        Instant nextWeekStart = weekStartDate.plusWeeks(1).atStartOfDay(zoneId).toInstant();
        String weekKey = String.format(
                "%d-W%02d",
                today.get(IsoFields.WEEK_BASED_YEAR),
                today.get(IsoFields.WEEK_OF_WEEK_BASED_YEAR));

        long todayMinutes = studySessionRepository.sumDurationMinutesInRange(
                userId, StudySessionStatus.COMPLETED, todayStart, tomorrowStart);
        long todaySessions = studySessionRepository.countByUserIdAndStatusInRange(
                userId, StudySessionStatus.COMPLETED, todayStart, tomorrowStart);
        long weekMinutes = studySessionRepository.sumDurationMinutesInRange(
                userId, StudySessionStatus.COMPLETED, weekStart, nextWeekStart);
        long weekSessions = studySessionRepository.countByUserIdAndStatusInRange(
                userId, StudySessionStatus.COMPLETED, weekStart, nextWeekStart);
        long weekDistinctRooms = studySessionRepository.countDistinctRoomsInRange(
                userId, StudySessionStatus.COMPLETED, weekStart, nextWeekStart);
        long totalMinutes = studySessionRepository.sumDurationMinutes(
                userId, StudySessionStatus.COMPLETED);
        long completedSessions = studySessionRepository.countByUserIdAndStatus(
                userId, StudySessionStatus.COMPLETED);
        long unlockedItemsCount = userCharacterItemRepository.countByUserId(userId);
        long wishesCount = wishRepository != null ? wishRepository.countByUserIdAndIsRejectedFalse(userId) : 0L;

        Set<String> claimedKeys = new HashSet<>();
        for (UserQuestClaimEntity claim : userQuestClaimRepository.findByUserId(userId)) {
            claimedKeys.add(claim.getQuestCode() + "::" + claim.getPeriodKey());
        }

        int safeGoal = Math.max(dailyGoalMinutes, 15);
        return List.of(
                // DAILY (6)
                buildQuest("DAILY_CHECKIN", "DAILY", "Điểm danh hằng ngày",
                        "Ghé thăm Focoya hôm nay để nhận quà điểm danh.",
                        todayKey, 1, 1, 100, claimedKeys),
                buildQuest("DAILY_SESSION_1", "DAILY", "Khởi động phiên đầu ngày",
                        "Hoàn thành ít nhất 1 phiên Pomodoro hôm nay.",
                        todayKey, todaySessions, 1, 150, claimedKeys),
                buildQuest("DAILY_FOCUS_25", "DAILY", "Tập trung 25 phút hôm nay",
                        "Tích lũy ít nhất 25 phút học trong ngày hôm nay.",
                        todayKey, todayMinutes, 25, 250, claimedKeys),
                buildQuest("DAILY_GOAL", "DAILY", "Đạt mục tiêu ngày",
                        "Hoàn thành mục tiêu " + safeGoal + " phút học của bạn hôm nay.",
                        todayKey, todayMinutes, safeGoal, 400, claimedKeys),
                buildQuest("DAILY_SESSIONS_3", "DAILY", "Bền bỉ 3 phiên trong ngày",
                        "Hoàn thành 3 phiên Pomodoro trong cùng hôm nay.",
                        todayKey, todaySessions, 3, 450, claimedKeys),
                buildQuest("DAILY_FOCUS_90", "DAILY", "Siêu tập trung 90 phút",
                        "Tích lũy tổng cộng 90 phút tập trung trong hôm nay.",
                        todayKey, todayMinutes, 90, 600, claimedKeys),

                // WEEKLY (4)
                buildQuest("WEEKLY_SESSIONS_5", "WEEKLY", "5 phiên học trong tuần",
                        "Hoàn thành 5 phiên Pomodoro trong tuần này.",
                        weekKey, weekSessions, 5, 600, claimedKeys),
                buildQuest("WEEKLY_FOCUS_180", "WEEKLY", "3 giờ tập trung tuần này",
                        "Tích lũy 180 phút học tập trong tuần này.",
                        weekKey, weekMinutes, 180, 900, claimedKeys),
                buildQuest("WEEKLY_FOCUS_420", "WEEKLY", "7 giờ tập trung tuần này",
                        "Tích lũy 420 phút học tập trong tuần này.",
                        weekKey, weekMinutes, 420, 1500, claimedKeys),
                buildQuest("WEEKLY_ROOMS_3", "WEEKLY", "Khám phá 3 phòng học",
                        "Hoàn thành phiên học tại ít nhất 3 phòng khác nhau trong tuần.",
                        weekKey, weekDistinctRooms, 3, 700, claimedKeys),

                // MILESTONE (7)
                buildQuest("WELCOME_WARDROBE", "MILESTONE", "Chào mừng đến Tủ đồ Focoya",
                        "Nhận thưởng làm quen Tủ đồ để bắt đầu phối nhân vật.",
                        "ONCE", 1, 1, 500, claimedKeys),
                buildQuest("FIRST_SESSION", "MILESTONE", "Phiên học đầu tiên",
                        "Hoàn thành phiên Pomodoro đầu tiên của bạn.",
                        "ONCE", completedSessions, 1, 300, claimedKeys),
                buildQuest("STREAK_3", "MILESTONE", "Chuỗi bền bỉ 3 ngày",
                        "Duy trì chuỗi học tập liên tiếp từ 3 ngày trở lên.",
                        "ONCE", longestStreak, 3, 600, claimedKeys),
                buildQuest("STREAK_7", "MILESTONE", "Chuỗi thép 7 ngày",
                        "Duy trì chuỗi học tập liên tiếp từ 7 ngày trở lên.",
                        "ONCE", longestStreak, 7, 1500, claimedKeys),
                buildQuest("TOTAL_FOCUS_300", "MILESTONE", "Tích lũy 5 giờ tập trung",
                        "Đạt tổng 300 phút học tập đã hoàn thành.",
                        "ONCE", totalMinutes, 300, 1200, claimedKeys),
                buildQuest("TOTAL_FOCUS_1200", "MILESTONE", "Chinh phục 20 giờ tập trung",
                        "Đạt tổng 1.200 phút học tập đã hoàn thành.",
                        "ONCE", totalMinutes, 1200, 2500, claimedKeys),
                buildQuest("COLLECTOR_3", "MILESTONE", "Nhà sưu tầm khởi đầu",
                        "Mở khóa ít nhất 3 nhân vật hoặc vật phẩm trong Tủ đồ.",
                        "ONCE", unlockedItemsCount, 3, 800, claimedKeys),
                buildQuest("FIRST_WISH", "MILESTONE", "Gửi ước nguyện dưới gốc đa",
                        "Treo thẻ điều ước đầu tiên lên Cây Điều Ước Focoya.",
                        "ONCE", wishesCount, 1, 200, claimedKeys)
        );
    }

    private CharacterQuestResponse buildQuest(String code,
                                              String category,
                                              String title,
                                              String description,
                                              String periodKey,
                                              long current,
                                              long target,
                                              int rewardCoins,
                                              Set<String> claimedKeys) {
        long clampedCurrent = Math.min(Math.max(current, 0L), target);
        boolean completed = current >= target;
        boolean claimed = claimedKeys.contains(code + "::" + periodKey);
        return new CharacterQuestResponse(
                code, category, title, description, periodKey, clampedCurrent, target, rewardCoins, completed, claimed);
    }

    private Set<String> loadOwnedCodes(UUID userId, List<CharacterItemEntity> catalog) {
        Set<String> owned = new HashSet<>();
        for (CharacterItemEntity item : catalog) {
            if (item.isDefault()) {
                owned.add(item.getCode());
            }
        }
        for (UserCharacterItemEntity entry : userCharacterItemRepository.findByUserId(userId)) {
            owned.add(entry.getItem().getCode());
        }
        return owned;
    }

    private void validateSlotOwnership(List<CharacterItemEntity> catalog,
                                       Set<String> ownedCodes,
                                       CharacterItemCategory category,
                                       String shortCode) {
        CharacterItemEntity match = catalog.stream()
                .filter(item -> item.getCategory() == category && item.getShortCode().equals(shortCode))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Vật phẩm '" + shortCode + "' không tồn tại trong nhóm " + category.name()));
        if (!ownedCodes.contains(match.getCode())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Bạn chưa mở khóa '" + match.getName() + "'");
        }
    }

    private String resolveScene(String requested) {
        if (requested == null || requested.isBlank()) {
            return DEFAULT_SCENE;
        }
        String trimmed = requested.trim();
        if (!ALLOWED_SCENES.contains(trimmed)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nền sân khấu không hợp lệ");
        }
        return trimmed;
    }

    private String requireSlotCode(String code, String label) {
        if (code == null || code.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã " + label + " không được để trống");
        }
        return code;
    }

    private UserCharacterLoadoutEntity defaultLoadout() {
        UserCharacterLoadoutEntity loadout = new UserCharacterLoadoutEntity();
        loadout.setMode(CharacterMode.CUSTOM);
        loadout.setActivePresetCode(DEFAULT_PRESET_CODE);
        loadout.setBaseGender(DEFAULT_GENDER);
        loadout.setBaseStyle(DEFAULT_BASE_STYLE);
        loadout.setBodyToneCode(DEFAULT_TONE);
        loadout.setHeadgearCode(DEFAULT_HAT);
        loadout.setOutfitCode(DEFAULT_OUTFIT);
        loadout.setAccessoryCode(DEFAULT_ACC);
        loadout.setAuraCode(DEFAULT_AURA);
        loadout.setFrameCode(DEFAULT_FRAME);
        loadout.setStageSceneKey(DEFAULT_SCENE);
        return loadout;
    }

    private CharacterLoadoutResponse toLoadoutResponse(UserCharacterLoadoutEntity loadout,
                                                       List<CharacterItemEntity> catalog) {
        CharacterMode mode = loadout.getMode() != null ? loadout.getMode() : CharacterMode.CUSTOM;
        CharacterGender gender = loadout.getBaseGender() != null ? loadout.getBaseGender() : DEFAULT_GENDER;
        CharacterBaseStyle baseStyle = loadout.getBaseStyle() != null ? loadout.getBaseStyle() : DEFAULT_BASE_STYLE;
        String activePresetCode = loadout.getActivePresetCode();
        String frameCode = normalizeFrame(loadout.getFrameCode());
        String avatarKey;

        if (mode == CharacterMode.PRESET) {
            String resolvedCode = (activePresetCode != null && !activePresetCode.isBlank())
                    ? activePresetCode
                    : DEFAULT_PRESET_CODE;
            String shortCode = catalog.stream()
                    .filter(item -> item.getCategory() == CharacterItemCategory.SKIN && item.getCode().equals(resolvedCode))
                    .map(CharacterItemEntity::getShortCode)
                    .findFirst()
                    .orElse(DEFAULT_PRESET_SHORT);
            activePresetCode = resolvedCode;
            avatarKey = encodePresetAvatarKey(shortCode, frameCode);
        } else {
            avatarKey = encodeCustomAvatarKey(
                    gender,
                    baseStyle,
                    loadout.getBodyToneCode(),
                    loadout.getHeadgearCode(),
                    loadout.getOutfitCode(),
                    loadout.getAccessoryCode(),
                    loadout.getAuraCode(),
                    frameCode
            );
        }

        return new CharacterLoadoutResponse(
                mode,
                activePresetCode,
                gender,
                baseStyle,
                loadout.getBodyToneCode(),
                loadout.getHeadgearCode(),
                loadout.getOutfitCode(),
                loadout.getAccessoryCode(),
                loadout.getAuraCode(),
                frameCode,
                loadout.getStageSceneKey(),
                avatarKey
        );
    }

    private CharacterPresetResponse toPresetResponse(UserCharacterPresetEntity preset) {
        CharacterGender gender = preset.getBaseGender() != null ? preset.getBaseGender() : DEFAULT_GENDER;
        CharacterBaseStyle baseStyle = preset.getBaseStyle() != null ? preset.getBaseStyle() : DEFAULT_BASE_STYLE;
        String frameCode = normalizeFrame(preset.getFrameCode());
        String avatarKey = encodeCustomAvatarKey(
                gender,
                baseStyle,
                preset.getBodyToneCode(),
                preset.getHeadgearCode(),
                preset.getOutfitCode(),
                preset.getAccessoryCode(),
                preset.getAuraCode(),
                frameCode
        );
        return new CharacterPresetResponse(
                preset.getId(),
                preset.getName(),
                gender,
                baseStyle,
                preset.getBodyToneCode(),
                preset.getHeadgearCode(),
                preset.getOutfitCode(),
                preset.getAccessoryCode(),
                preset.getAuraCode(),
                frameCode,
                avatarKey,
                preset.getUpdatedAt()
        );
    }

    private CharacterItemResponse toItemResponse(CharacterItemEntity item, boolean owned) {
        return new CharacterItemResponse(
                item.getCode(),
                item.getShortCode(),
                item.getName(),
                item.getDescription(),
                item.getCategory(),
                item.getRarity(),
                item.getPriceCoins(),
                item.isDefault(),
                item.isFeatured(),
                owned,
                item.getBundleConfig(),
                item.getSortOrder()
        );
    }

    private void refreshPresenceSafely(UUID userId, String avatarKey) {
        if (roomPresenceService != null) {
            roomPresenceService.refreshUserAvatar(userId, avatarKey);
        }
    }

    private GamificationProfileEntity findOrCreateProfile(UserEntity user) {
        return gamificationProfileRepository.findByUserId(user.getId()).orElseGet(() -> {
            GamificationProfileEntity created = new GamificationProfileEntity();
            created.setUser(user);
            return created;
        });
    }

    private UserEntity ensureUserExists(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));
    }

    private UserEntity lockUser(UUID userId) {
        return userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Tài khoản không còn tồn tại"));
    }

    private ZoneId resolveZoneId(String timezone) {
        if (timezone == null || timezone.isBlank()) {
            return ZoneId.of(DEFAULT_TIMEZONE);
        }
        try {
            return ZoneId.of(timezone.trim());
        } catch (DateTimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Múi giờ '" + timezone + "' không hợp lệ");
        }
    }
}
