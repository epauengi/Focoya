package com.lofi.studyroombackend.admin.controller;

import com.lofi.studyroombackend.admin.service.AdminAuditService;
import com.lofi.studyroombackend.entity.CharacterItemEntity;
import com.lofi.studyroombackend.entity.enums.CharacterItemCategory;
import com.lofi.studyroombackend.entity.enums.ItemRarity;
import com.lofi.studyroombackend.repository.CharacterItemRepository;
import com.lofi.studyroombackend.repository.UserCharacterItemRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/character-items")
@PreAuthorize("hasRole('ADMIN')")
public class AdminShopController {

    public record AdminCharacterItemResponse(
            UUID id,
            String code,
            String shortCode,
            String name,
            String description,
            CharacterItemCategory category,
            ItemRarity rarity,
            int priceCoins,
            boolean isDefault,
            boolean featured,
            boolean available,
            int sortOrder,
            long ownerCount
    ) {}

    public record UpdateCharacterItemRequest(
            @Size(max = 80) String name,
            @Size(max = 220) String description,
            @Min(0) Integer priceCoins,
            ItemRarity rarity,
            Boolean isDefault,
            Boolean featured,
            Boolean available,
            Integer sortOrder,
            String reason
    ) {}

    private final CharacterItemRepository itemRepository;
    private final UserCharacterItemRepository ownershipRepository;
    private final AdminAuditService auditService;

    public AdminShopController(CharacterItemRepository itemRepository,
                               UserCharacterItemRepository ownershipRepository,
                               AdminAuditService auditService) {
        this.itemRepository = itemRepository;
        this.ownershipRepository = ownershipRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<AdminCharacterItemResponse> list(
            @RequestParam(required = false) CharacterItemCategory category,
            @RequestParam(required = false) ItemRarity rarity,
            @RequestParam(required = false) Boolean available,
            @RequestParam(required = false, defaultValue = "") String q) {
        String keyword = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        Map<UUID, Long> ownerCounts = new HashMap<>();
        for (Object[] row : ownershipRepository.countOwnersGroupedByItem()) {
            ownerCounts.put((UUID) row[0], ((Number) row[1]).longValue());
        }
        return itemRepository.findAllByOrderBySortOrderAsc().stream()
                .filter(i -> category == null || i.getCategory() == category)
                .filter(i -> rarity == null || i.getRarity() == rarity)
                .filter(i -> available == null || i.isAvailable() == available)
                .filter(i -> keyword.isEmpty()
                        || i.getName().toLowerCase(Locale.ROOT).contains(keyword)
                        || i.getCode().toLowerCase(Locale.ROOT).contains(keyword))
                .map(i -> toResponse(i, ownerCounts.getOrDefault(i.getId(), 0L)))
                .toList();
    }

    @PatchMapping("/{itemId}")
    @Transactional
    public AdminCharacterItemResponse update(@AuthenticationPrincipal UUID actorId,
                                             @PathVariable UUID itemId,
                                             @Valid @RequestBody UpdateCharacterItemRequest request) {
        CharacterItemEntity item = itemRepository.findById(itemId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy vật phẩm"));

        Map<String, Object> changes = new HashMap<>();
        if (request.name() != null && !request.name().isBlank()) {
            item.setName(request.name().trim());
            changes.put("name", item.getName());
        }
        if (request.description() != null) {
            item.setDescription(request.description().trim());
        }
        if (request.priceCoins() != null) {
            changes.put("oldPrice", item.getPriceCoins());
            changes.put("newPrice", request.priceCoins());
            item.setPriceCoins(request.priceCoins());
        }
        if (request.rarity() != null) {
            changes.put("rarity", request.rarity().name());
            item.setRarity(request.rarity());
        }
        if (request.isDefault() != null) {
            item.setDefault(request.isDefault());
            changes.put("isDefault", request.isDefault());
        }
        if (request.featured() != null) {
            item.setFeatured(request.featured());
            changes.put("featured", request.featured());
        }
        if (request.available() != null) {
            item.setAvailable(request.available());
            changes.put("available", request.available());
        }
        if (request.sortOrder() != null) {
            item.setSortOrder(request.sortOrder());
            changes.put("sortOrder", request.sortOrder());
        }
        item = itemRepository.save(item);

        String reason = (request.reason() == null || request.reason().isBlank())
                ? "Cập nhật thông tin vật phẩm cửa hàng"
                : request.reason().trim();
        auditService.record(actorId, "SHOP_ITEM_UPDATED", "CHARACTER_ITEM", itemId.toString(), reason, changes);

        long count = ownershipRepository.countOwnersGroupedByItem().stream()
                .filter(row -> itemId.equals(row[0]))
                .mapToLong(row -> ((Number) row[1]).longValue())
                .findFirst().orElse(0L);
        return toResponse(item, count);
    }

    private static AdminCharacterItemResponse toResponse(CharacterItemEntity i, long ownerCount) {
        return new AdminCharacterItemResponse(
                i.getId(),
                i.getCode(),
                i.getShortCode(),
                i.getName(),
                i.getDescription(),
                i.getCategory(),
                i.getRarity(),
                i.getPriceCoins(),
                i.isDefault(),
                i.isFeatured(),
                i.isAvailable(),
                i.getSortOrder(),
                ownerCount
        );
    }
}
