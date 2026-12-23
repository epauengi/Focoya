package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.request.CreateWishRequest;
import com.lofi.studyroombackend.dto.response.WishListResponse;
import com.lofi.studyroombackend.dto.response.WishResponse;
import com.lofi.studyroombackend.entity.enums.WishCategory;
import com.lofi.studyroombackend.service.WishService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/wishes")
public class WishController {

    private final WishService wishService;

    public WishController(WishService wishService) {
        this.wishService = wishService;
    }

    @GetMapping
    public WishListResponse listWishes(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false, defaultValue = "all") String filter,
            @RequestParam(required = false) WishCategory category,
            @RequestParam(required = false, defaultValue = "recent") String sort) {
        return wishService.listWishes(userId, filter, category, sort);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public WishResponse createWish(
            @AuthenticationPrincipal UUID userId,
            @Valid @RequestBody CreateWishRequest request) {
        return wishService.createWish(userId, request);
    }

    @PostMapping("/{wishId}/bless")
    public WishResponse toggleBless(
            @AuthenticationPrincipal UUID userId,
            @PathVariable UUID wishId) {
        return wishService.toggleBless(userId, wishId);
    }

    @PatchMapping("/{wishId}/fulfill")
    public WishResponse toggleFulfill(
            @AuthenticationPrincipal UUID userId,
            @PathVariable UUID wishId) {
        return wishService.toggleFulfill(userId, wishId);
    }

    @DeleteMapping("/{wishId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteWish(
            @AuthenticationPrincipal UUID userId,
            @PathVariable UUID wishId) {
        wishService.deleteWish(userId, wishId);
    }
}
