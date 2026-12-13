package com.lofi.studyroombackend.media.dto;

import com.lofi.studyroombackend.media.MediaProvider;
import com.lofi.studyroombackend.media.MediaType;

public record MediaItemResponse(
        String id,
        MediaProvider provider,
        MediaType mediaType,
        String externalId,
        String canonicalUrl,
        String embedUrl,
        String title,
        String authorName,
        String thumbnailUrl,
        boolean preset,
        String category
) {
}
