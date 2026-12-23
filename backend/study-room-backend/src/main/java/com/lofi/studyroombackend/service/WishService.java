package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.CreateWishRequest;
import com.lofi.studyroombackend.dto.response.WishListResponse;
import com.lofi.studyroombackend.dto.response.WishResponse;
import com.lofi.studyroombackend.entity.enums.WishCategory;

import java.util.UUID;

public interface WishService {
    WishListResponse listWishes(UUID currentUserId, String filter, WishCategory category, String sort);
    WishResponse createWish(UUID currentUserId, CreateWishRequest request);
    WishResponse toggleBless(UUID currentUserId, UUID wishId);
    WishResponse toggleFulfill(UUID currentUserId, UUID wishId);
    void deleteWish(UUID currentUserId, UUID wishId);
}
