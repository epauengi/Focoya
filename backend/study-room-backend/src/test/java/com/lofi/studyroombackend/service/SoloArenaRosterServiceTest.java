package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.UserCharacterItemEntity;
import com.lofi.studyroombackend.entity.UserCharacterLoadoutEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterLoadoutRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SoloArenaRosterServiceTest {

    @Test
    void returnsAll24FightersWithBatchOwnershipAndIgnoresCustomLoadout() {
        UUID userId = UUID.randomUUID();
        CharacterItemRepository itemRepo = mock(CharacterItemRepository.class);
        UserCharacterItemRepository ownedRepo = mock(UserCharacterItemRepository.class);
        UserCharacterLoadoutRepository loadoutRepo = mock(UserCharacterLoadoutRepository.class);

        CharacterItemEntity student = skinItem("skin_student", ItemRarity.COMMON, 0, true);
        CharacterItemEntity pikachu = skinItem("skin_pikachu", ItemRarity.LEGENDARY, 2500, false);
        CharacterItemEntity hat = new CharacterItemEntity();
        hat.setCode("hat_beanie");
        hat.setCategory(CharacterItemCategory.HEADGEAR);

        when(itemRepo.findAllByOrderBySortOrderAsc()).thenReturn(List.of(student, pikachu, hat));

        UserCharacterItemEntity ownedPika = new UserCharacterItemEntity();
        ownedPika.setItem(pikachu);
        when(ownedRepo.findByUserId(userId)).thenReturn(List.of(ownedPika));

        UserCharacterLoadoutEntity customLoadout = new UserCharacterLoadoutEntity();
        customLoadout.setMode(CharacterMode.CUSTOM);
        customLoadout.setActivePresetCode("skin_pikachu");
        when(loadoutRepo.findByUserId(userId)).thenReturn(Optional.of(customLoadout));

        SoloArenaRosterService service = new SoloArenaRosterService(itemRepo, ownedRepo, loadoutRepo);
        SoloArenaRosterService.SoloArenaRosterResponse res = service.getRosterForUser(userId);

        assertThat(res.fighters()).hasSize(24);
        assertThat(res.stages()).hasSize(5);
        assertThat(res.preferredFighterCode()).isEqualTo("skin_student");
        assertThat(res.fighters()).anySatisfy(f -> {
            assertThat(f.spec().code()).isEqualTo("skin_pikachu");
            assertThat(f.owned()).isTrue();
            assertThat(f.rarity()).isEqualTo("LEGENDARY");
            assertThat(f.priceCoins()).isEqualTo(2500);
        });
        assertThat(res.fighters()).anySatisfy(f -> {
            assertThat(f.spec().code()).isEqualTo("skin_gengar");
            assertThat(f.owned()).isFalse();
        });

        // Verify strictly 1 batch ownership query (zero N+1)
        verify(ownedRepo, times(1)).findByUserId(userId);
    }

    @Test
    void returnsPresetLoadoutAsPreferredFighter() {
        UUID userId = UUID.randomUUID();
        CharacterItemRepository itemRepo = mock(CharacterItemRepository.class);
        UserCharacterItemRepository ownedRepo = mock(UserCharacterItemRepository.class);
        UserCharacterLoadoutRepository loadoutRepo = mock(UserCharacterLoadoutRepository.class);

        when(itemRepo.findAllByOrderBySortOrderAsc()).thenReturn(List.of());
        when(ownedRepo.findByUserId(userId)).thenReturn(List.of());

        UserCharacterLoadoutEntity presetLoadout = new UserCharacterLoadoutEntity();
        presetLoadout.setMode(CharacterMode.PRESET);
        presetLoadout.setActivePresetCode("skin_doraemon");
        when(loadoutRepo.findByUserId(userId)).thenReturn(Optional.of(presetLoadout));

        SoloArenaRosterService service = new SoloArenaRosterService(itemRepo, ownedRepo, loadoutRepo);
        assertThat(service.getRosterForUser(userId).preferredFighterCode()).isEqualTo("skin_doraemon");
    }

    private static CharacterItemEntity skinItem(String code, ItemRarity rarity, int price, boolean isDefault) {
        CharacterItemEntity e = new CharacterItemEntity();
        e.setCode(code);
        e.setCategory(CharacterItemCategory.SKIN);
        e.setRarity(rarity);
        e.setPriceCoins(price);
        e.setDefault(isDefault);
        return e;
    }
}
