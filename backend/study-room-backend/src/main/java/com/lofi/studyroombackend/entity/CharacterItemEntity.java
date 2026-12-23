package com.lofi.studyroombackend.entity;

import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Check;

import java.util.UUID;

@Entity
@Table(name = "character_items")
@Check(name = "chk_character_items_price", constraints = "price_coins >= 0")
@Getter
@Setter
@NoArgsConstructor
public class CharacterItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 40)
    private String code;

    @Column(name = "short_code", nullable = false, length = 8)
    private String shortCode;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(length = 220)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CharacterItemCategory category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ItemRarity rarity;

    @Column(name = "price_coins", nullable = false)
    private int priceCoins = 0;

    @Column(name = "is_default", nullable = false)
    private boolean isDefault = false;

    @Column(name = "is_featured", nullable = false)
    private boolean isFeatured = false;

    @Column(name = "is_available", nullable = false, columnDefinition = "boolean not null default true")
    private boolean available = true;

    // Format for SKIN bundles: p0:h3:o2:a1:u0
    @Column(name = "bundle_config", length = 60)
    private String bundleConfig;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
}
