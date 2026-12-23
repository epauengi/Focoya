package com.lofi.studyroombackend.admin.dto;

import org.springframework.data.domain.Page;

import java.util.List;

public record AdminPageResponse<T>(
        List<T> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
    public static <T> AdminPageResponse<T> from(Page<?> pageData, List<T> items) {
        return new AdminPageResponse<>(
                items,
                pageData.getNumber(),
                pageData.getSize(),
                pageData.getTotalElements(),
                pageData.getTotalPages()
        );
    }
}
