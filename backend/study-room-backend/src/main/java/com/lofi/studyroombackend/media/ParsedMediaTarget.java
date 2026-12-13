package com.lofi.studyroombackend.media;

public record ParsedMediaTarget(
        String id,
        MediaProvider provider,
        MediaType mediaType,
        String externalId,
        String canonicalUrl,
        String embedUrl,
        String defaultTitle,
        String defaultAuthor,
        String defaultThumbnailUrl
) {
}
