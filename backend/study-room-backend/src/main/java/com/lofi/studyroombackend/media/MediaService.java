package com.lofi.studyroombackend.media;

import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class MediaService {

    static final int MAX_CACHE_ENTRIES = 500;
    static final Duration CACHE_TTL = Duration.ofHours(24);
    static final int RATE_LIMIT_MAX_REQUESTS = 20;
    static final Duration RATE_LIMIT_WINDOW = Duration.ofSeconds(60);
    static final int MAX_RATE_LIMIT_BUCKETS = 5000;
    private static final int MAX_TITLE_LENGTH = 200;
    private static final int MAX_AUTHOR_LENGTH = 120;

    private final MediaUrlParser urlParser;
    private final OEmbedClient oEmbedClient;
    private final MediaPresetCatalog presetCatalog;
    private final Clock clock;

    @Autowired(required = false)
    private MediaPresetRepository mediaPresetRepository;

    private final Object cacheLock = new Object();
    private final Map<String, CacheEntry> cache = new LinkedHashMap<>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, CacheEntry> eldest) {
            return size() > MAX_CACHE_ENTRIES;
        }
    };

    private final Object rateLimitLock = new Object();
    private final Map<UUID, Deque<Instant>> rateLimitBuckets = new HashMap<>();

    @Autowired
    public MediaService(MediaUrlParser urlParser, OEmbedClient oEmbedClient, MediaPresetCatalog presetCatalog) {
        this(urlParser, oEmbedClient, presetCatalog, Clock.systemUTC());
    }

    MediaService(MediaUrlParser urlParser, OEmbedClient oEmbedClient, MediaPresetCatalog presetCatalog, Clock clock) {
        this.urlParser = urlParser;
        this.oEmbedClient = oEmbedClient;
        this.presetCatalog = presetCatalog;
        this.clock = clock;
    }

    public List<MediaItemResponse> getPresets() {
        if (mediaPresetRepository != null) {
            List<MediaPresetEntity> active = mediaPresetRepository.findByActiveTrueOrderBySortOrderAscCreatedAtAsc();
            return active.stream()
                    .map(entity -> new MediaItemResponse(
                            entity.getExternalKey(),
                            entity.getProvider(),
                            entity.getMediaType(),
                            entity.getExternalId(),
                            entity.getCanonicalUrl(),
                            entity.getEmbedUrl(),
                            entity.getTitle(),
                            entity.getAuthorName(),
                            entity.getThumbnailUrl(),
                            true,
                            entity.getCategory()
                    ))
                    .toList();
        }
        return presetCatalog.getPresets();
    }

    public MediaItemResponse resolve(String rawUrl, UUID userId) {
        ParsedMediaTarget parsed = urlParser.parse(rawUrl);

        MediaItemResponse cached = getCached(parsed.id());
        if (cached != null) {
            return cached;
        }

        if (userId != null) {
            enforceRateLimit(userId);
        }

        Optional<OEmbedMetadata> metadata = oEmbedClient.fetch(parsed);
        MediaItemResponse response = mergeResponse(parsed, metadata.orElse(null));

        // Cache only full oEmbed responses so transient upstream outages recover promptly on retry.
        if (metadata.isPresent()) {
            putCached(parsed.id(), response);
        }

        return response;
    }

    private MediaItemResponse getCached(String cacheKey) {
        Instant now = clock.instant();
        synchronized (cacheLock) {
            CacheEntry entry = cache.get(cacheKey);
            if (entry == null) {
                return null;
            }
            if (!entry.expiresAt().isAfter(now)) {
                cache.remove(cacheKey);
                return null;
            }
            return entry.item();
        }
    }

    private void putCached(String cacheKey, MediaItemResponse item) {
        Instant expiresAt = clock.instant().plus(CACHE_TTL);
        synchronized (cacheLock) {
            cache.put(cacheKey, new CacheEntry(item, expiresAt));
        }
    }

    private void enforceRateLimit(UUID userId) {
        Instant now = clock.instant();
        Instant cutoff = now.minus(RATE_LIMIT_WINDOW);

        synchronized (rateLimitLock) {
            Deque<Instant> bucket = rateLimitBuckets.get(userId);
            if (bucket == null) {
                if (rateLimitBuckets.size() >= MAX_RATE_LIMIT_BUCKETS) {
                    pruneExpiredBuckets(cutoff);
                    if (rateLimitBuckets.size() >= MAX_RATE_LIMIT_BUCKETS) {
                        throw tooManyRequests();
                    }
                }
                bucket = new ArrayDeque<>();
                rateLimitBuckets.put(userId, bucket);
            } else {
                pruneDeque(bucket, cutoff);
            }

            if (bucket.size() >= RATE_LIMIT_MAX_REQUESTS) {
                throw tooManyRequests();
            }
            bucket.addLast(now);
        }
    }

    private void pruneExpiredBuckets(Instant cutoff) {
        Iterator<Map.Entry<UUID, Deque<Instant>>> iterator = rateLimitBuckets.entrySet().iterator();
        while (iterator.hasNext()) {
            Deque<Instant> bucket = iterator.next().getValue();
            pruneDeque(bucket, cutoff);
            if (bucket.isEmpty()) {
                iterator.remove();
            }
        }
    }

    private static void pruneDeque(Deque<Instant> bucket, Instant cutoff) {
        while (!bucket.isEmpty() && !bucket.peekFirst().isAfter(cutoff)) {
            bucket.removeFirst();
        }
    }

    private static MediaItemResponse mergeResponse(ParsedMediaTarget parsed, OEmbedMetadata metadata) {
        String title = metadata != null && metadata.title() != null
                ? truncate(metadata.title(), MAX_TITLE_LENGTH)
                : parsed.defaultTitle();
        String authorName = metadata != null && metadata.authorName() != null
                ? truncate(metadata.authorName(), MAX_AUTHOR_LENGTH)
                : parsed.defaultAuthor();
        String thumbnailUrl = metadata != null && metadata.thumbnailUrl() != null
                ? metadata.thumbnailUrl()
                : parsed.defaultThumbnailUrl();

        return new MediaItemResponse(
                parsed.id(),
                parsed.provider(),
                parsed.mediaType(),
                parsed.externalId(),
                parsed.canonicalUrl(),
                parsed.embedUrl(),
                title,
                authorName,
                thumbnailUrl,
                false,
                null
        );
    }

    private static String truncate(String value, int maxLength) {
        String trimmed = value.trim();
        if (trimmed.length() <= maxLength) {
            return trimmed;
        }
        return trimmed.substring(0, maxLength).trim();
    }

    private static ResponseStatusException tooManyRequests() {
        return new ResponseStatusException(
                HttpStatus.TOO_MANY_REQUESTS,
                "Bạn đang kiểm tra link quá nhanh. Vui lòng chờ một lát rồi thử lại."
        );
    }

    private record CacheEntry(MediaItemResponse item, Instant expiresAt) {
    }
}
