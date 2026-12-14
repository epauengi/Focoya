package com.lofi.studyroombackend.media;

import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MediaServiceTest {

    private final MediaUrlParser parser = new MediaUrlParser();
    private final MediaPresetCatalog presetCatalog = new MediaPresetCatalog();

    @Test
    void cachesResolvedMetadataAcrossRequestsAndRefreshesAfterTtlExpiry() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-13T06:00:00Z"));
        AtomicInteger calls = new AtomicInteger();
        OEmbedClient client = target -> {
            int n = calls.incrementAndGet();
            return Optional.of(new OEmbedMetadata(
                    "Lofi Study #" + n,
                    "Lofi Girl",
                    "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg"
            ));
        };
        MediaService service = new MediaService(parser, client, presetCatalog, clock);
        UUID userA = UUID.randomUUID();
        UUID userB = UUID.randomUUID();

        MediaItemResponse first = service.resolve("https://www.youtube.com/watch?v=jfKfPfyJRdk", userA);
        MediaItemResponse second = service.resolve("https://youtu.be/jfKfPfyJRdk", userB);

        assertThat(calls.get()).isEqualTo(1);
        assertThat(first.title()).isEqualTo("Lofi Study #1");
        assertThat(second).isEqualTo(first);

        clock.advanceSeconds(MediaService.CACHE_TTL.toSeconds() + 1);
        MediaItemResponse refreshed = service.resolve("https://www.youtube.com/watch?v=jfKfPfyJRdk", userA);

        assertThat(calls.get()).isEqualTo(2);
        assertThat(refreshed.title()).isEqualTo("Lofi Study #2");
    }

    @Test
    void returnsFallbackMetadataWhenUpstreamOEmbedUnavailableWithoutCachingFallback() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-13T06:00:00Z"));
        AtomicInteger calls = new AtomicInteger();
        OEmbedClient client = target -> {
            if (calls.incrementAndGet() == 1) {
                return Optional.empty();
            }
            return Optional.of(new OEmbedMetadata("Lofi Beats", "Spotify", "https://i.scdn.co/image/cover"));
        };
        MediaService service = new MediaService(parser, client, presetCatalog, clock);
        UUID userId = UUID.randomUUID();

        MediaItemResponse fallback = service.resolve("https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn", userId);
        assertThat(fallback.title()).isEqualTo("Playlist Spotify");
        assertThat(fallback.authorName()).isEqualTo("Spotify");

        MediaItemResponse recovered = service.resolve("https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn", userId);
        assertThat(calls.get()).isEqualTo(2);
        assertThat(recovered.title()).isEqualTo("Lofi Beats");
        assertThat(recovered.thumbnailUrl()).isEqualTo("https://i.scdn.co/image/cover");
    }

    @Test
    void propagatesNotFoundErrorFromOEmbedClient() {
        OEmbedClient client = target -> {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Not embeddable");
        };
        MediaService service = new MediaService(parser, client, presetCatalog, Clock.systemUTC());

        assertThatThrownBy(() -> service.resolve("https://www.youtube.com/watch?v=jfKfPfyJRdk", UUID.randomUUID()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void enforcesPerUserRateLimitOnUncachedResolvesWhileCacheHitsRemainAllowed() {
        MutableClock clock = new MutableClock(Instant.parse("2026-12-13T06:00:00Z"));
        OEmbedClient client = target -> Optional.of(new OEmbedMetadata("Title", "Author", null));
        MediaService service = new MediaService(parser, client, presetCatalog, clock);
        UUID userId = UUID.randomUUID();

        for (int i = 0; i < MediaService.RATE_LIMIT_MAX_REQUESTS; i++) {
            String videoId = String.format("testVideo%02d", i);
            service.resolve("https://www.youtube.com/watch?v=" + videoId, userId);
        }

        // Cached entry still returns without consuming rate limit.
        MediaItemResponse cachedHit = service.resolve("https://www.youtube.com/watch?v=testVideo00", userId);
        assertThat(cachedHit.externalId()).isEqualTo("testVideo00");

        // 21st uncached resolve within 60s fails with 429.
        assertThatThrownBy(() -> service.resolve("https://www.youtube.com/watch?v=testVideo99", userId))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));

        // Window resets after 61 seconds.
        clock.advanceSeconds(61);
        MediaItemResponse afterWindow = service.resolve("https://www.youtube.com/watch?v=testVideo99", userId);
        assertThat(afterWindow.externalId()).isEqualTo("testVideo99");
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant initial) {
            this.current = initial;
        }

        void advanceSeconds(long seconds) {
            this.current = this.current.plusSeconds(seconds);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
