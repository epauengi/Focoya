package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import com.lofi.studyroombackend.entity.UserCharacterLoadoutEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.ArenaStageSpec;
import com.lofi.studyroombackend.game.games.arena.FighterCatalog.FighterSpec;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterLoadoutRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Provides the 24 fixed preset fighter roster enriched with batch-fetched /character ownership metadata.
 * Kept outside com.lofi.studyroombackend.game so WebSocket tests stay JPA-free.
 */
@Service
public class SoloArenaRosterService {

    public record SoloArenaFighterDto(
            FighterSpec spec,
            boolean owned,
            String rarity,
            int priceCoins
    ) {}

    public record SoloArenaRosterResponse(
            String preferredFighterCode,
            List<SoloArenaFighterDto> fighters,
            List<ArenaStageSpec> stages
    ) {}

    private final CharacterItemRepository characterItemRepository;
    private final UserCharacterItemRepository userCharacterItemRepository;
    private final UserCharacterLoadoutRepository userCharacterLoadoutRepository;

    public SoloArenaRosterService(CharacterItemRepository characterItemRepository,
                                  UserCharacterItemRepository userCharacterItemRepository,
                                  UserCharacterLoadoutRepository userCharacterLoadoutRepository) {
        this.characterItemRepository = characterItemRepository;
        this.userCharacterItemRepository = userCharacterItemRepository;
        this.userCharacterLoadoutRepository = userCharacterLoadoutRepository;
    }

    @Transactional(readOnly = true)
    public SoloArenaRosterResponse getRosterForUser(UUID userId) {
        List<CharacterItemEntity> catalogItems = characterItemRepository.findAllByOrderBySortOrderAsc();
        Map<String, CharacterItemEntity> skinItemsByCode = new HashMap<>();
        Set<String> ownedSkinCodes = new HashSet<>();

        for (CharacterItemEntity item : catalogItems) {
            if (item.getCategory() == CharacterItemCategory.SKIN) {
                skinItemsByCode.put(item.getCode(), item);
                if (item.isDefault()) {
                    ownedSkinCodes.add(item.getCode());
                }
            }
        }

        // Single @EntityGraph batch query for all items owned by userId (zero N+1)
        List<UserCharacterItemEntity> ownedEntries = userCharacterItemRepository.findByUserId(userId);
        for (UserCharacterItemEntity entry : ownedEntries) {
            CharacterItemEntity item = entry.getItem();
            if (item != null && item.getCategory() == CharacterItemCategory.SKIN) {
                ownedSkinCodes.add(item.getCode());
            }
        }

        String preferredFighterCode = "skin_student";
        Optional<UserCharacterLoadoutEntity> loadoutOpt = userCharacterLoadoutRepository.findByUserId(userId);
        if (loadoutOpt.isPresent()) {
            UserCharacterLoadoutEntity loadout = loadoutOpt.get();
            if (loadout.getMode() == CharacterMode.PRESET
                    && FighterCatalog.isValidFighterCode(loadout.getActivePresetCode())) {
                preferredFighterCode = loadout.getActivePresetCode().trim();
            }
        }

        List<SoloArenaFighterDto> fighters = FighterCatalog.allFighters().stream()
                .map(spec -> {
                    CharacterItemEntity meta = skinItemsByCode.get(spec.code());
                    boolean owned = ownedSkinCodes.contains(spec.code()) || "skin_student".equals(spec.code());
                    String rarity = meta != null && meta.getRarity() != null ? meta.getRarity().name() : "COMMON";
                    int priceCoins = meta != null ? meta.getPriceCoins() : 0;
                    return new SoloArenaFighterDto(spec, owned, rarity, priceCoins);
                })
                .toList();

        return new SoloArenaRosterResponse(preferredFighterCode, fighters, FighterCatalog.allStages());
    }
}
