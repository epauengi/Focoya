package com.lofi.studyroombackend.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;

@Component
public class HttpOEmbedClient implements OEmbedClient {

    private static final Logger log = LoggerFactory.getLogger(HttpOEmbedClient.class);
    private static final int CONNECT_TIMEOUT_MS = 2500;
    private static final int READ_TIMEOUT_MS = 4000;
    private static final long RETRY_DELAY_MS = 250L;

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public HttpOEmbedClient(RestClient.Builder restClientBuilder, ObjectMapper objectMapper) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(CONNECT_TIMEOUT_MS));
        requestFactory.setReadTimeout(Duration.ofMillis(READ_TIMEOUT_MS));
        this.restClient = restClientBuilder.requestFactory(requestFactory).build();
        this.objectMapper = objectMapper;
    }

    @Override
    public Optional<OEmbedMetadata> fetch(ParsedMediaTarget target) {
        URI endpoint = buildOfficialOEmbedEndpoint(target);
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                String body = restClient.get()
                        .uri(endpoint)
                        .retrieve()
                        .body(String.class);
                if (body == null || body.isBlank()) {
                    return Optional.empty();
                }
                return parseMetadata(body);
            } catch (HttpClientErrorException ex) {
                int code = ex.getStatusCode().value();
                if (code == 400 || code == 401 || code == 403 || code == 404) {
                    throw new ResponseStatusException(
                            HttpStatus.NOT_FOUND,
                            "Không tìm thấy nội dung hoặc nội dung này không cho phép phát nhúng."
                    );
                }
                log.warn("oEmbed client error {} for provider={} id={}", code, target.provider(), target.externalId());
                return Optional.empty();
            } catch (RestClientException ex) {
                if (attempt == 0) {
                    try {
                        Thread.sleep(RETRY_DELAY_MS);
                    } catch (InterruptedException interrupted) {
                        Thread.currentThread().interrupt();
                        return Optional.empty();
                    }
                    continue;
                }
                log.warn("oEmbed transient error for provider={} id={}: {}",
                        target.provider(), target.externalId(), ex.getMessage());
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    static URI buildOfficialOEmbedEndpoint(ParsedMediaTarget target) {
        String encodedCanonical = URLEncoder.encode(target.canonicalUrl(), StandardCharsets.UTF_8);
        return switch (target.provider()) {
            case YOUTUBE -> URI.create("https://www.youtube.com/oembed?url=" + encodedCanonical + "&format=json");
            case SPOTIFY -> URI.create("https://open.spotify.com/oembed?url=" + encodedCanonical);
            case SOUNDCLOUD -> URI.create("https://soundcloud.com/oembed?url=" + encodedCanonical + "&format=json");
        };
    }

    private Optional<OEmbedMetadata> parseMetadata(String body) {
        try {
            JsonNode root = objectMapper.readTree(body);
            if (root == null || !root.isObject()) {
                return Optional.empty();
            }
            String title = safeText(root.get("title"));
            String authorName = safeText(root.get("author_name"));
            String thumbnailUrl = sanitizeThumbnailUrl(safeText(root.get("thumbnail_url")));
            return Optional.of(new OEmbedMetadata(title, authorName, thumbnailUrl));
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    private static String safeText(JsonNode node) {
        if (node == null || !node.isTextual()) {
            return null;
        }
        String trimmed = node.asText().trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String sanitizeThumbnailUrl(String url) {
        if (url == null || url.length() > 1024 || !url.startsWith("https://")) {
            return null;
        }
        return url;
    }
}
