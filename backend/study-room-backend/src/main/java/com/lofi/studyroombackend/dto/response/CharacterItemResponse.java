package com.lofi.studyroombackend.dto.response;

import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.ItemRarity;

public record CharacterItemResponse(
        String code,
        String shortCode,
        String name,
        String description,
        CharacterItemCategory category,
        ItemRarity rarity,
        int priceCoins,
        boolean isDefault,
        boolean isFeatured,
        boolean owned,
        String bundleConfig,
        int sortOrder
) {}
