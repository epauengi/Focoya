package com.lofi.studyroombackend.media;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class MediaUrlParser {

    private static final String UNSUPPORTED_MESSAGE =
            "Chỉ hỗ trợ đường dẫn trực tiếp từ YouTube, Spotify hoặc SoundCloud (không hỗ trợ link rút gọn).";

    private static final Set<String> YOUTUBE_HOSTS = Set.of(
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "music.youtube.com",
            "youtu.be"
    );

    private static final Set<String> SPOTIFY_HOSTS = Set.of("open.spotify.com");

    private static final Set<String> SOUNDCLOUD_HOSTS = Set.of(
            "soundcloud.com",
            "www.soundcloud.com",
            "m.soundcloud.com"
    );

    private static final Set<String> SOUNDCLOUD_RESERVED_SEGMENTS = Set.of(
            "discover", "stream", "search", "settings", "you", "upload",
            "charts", "people", "pages", "terms-of-use", "privacy",
            "signin", "signup", "notifications", "messages", "pro", "jobs"
    );

    private static final Pattern YOUTUBE_VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final Pattern YOUTUBE_PLAYLIST_ID = Pattern.compile("^[A-Za-z0-9_-]{10,64}$");
    private static final Pattern YOUTUBE_PATH_VIDEO = Pattern.compile("^/(?:live|shorts|embed)/([A-Za-z0-9_-]{11})/?$");
    private static final Pattern SPOTIFY_PATH = Pattern.compile(
            "^/(?:intl-[a-zA-Z0-9-]+/)?(track|album|playlist|episode|show)/([A-Za-z0-9]{22})/?$"
    );
    private static final Pattern SOUNDCLOUD_SEGMENT = Pattern.compile("^[a-zA-Z0-9_-]{1,120}$");

    public ParsedMediaTarget parse(String rawUrl) {
        if (rawUrl == null) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || containsControlOrWhitespace(trimmed)) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        URI uri;
        try {
            uri = new URI(trimmed);
        } catch (URISyntaxException ex) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) && !"http".equals(scheme)) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }
        if (uri.getRawUserInfo() != null || uri.getPort() != -1 || uri.getHost() == null) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if (YOUTUBE_HOSTS.contains(host)) {
            return parseYouTube(host, uri);
        }
        if (SPOTIFY_HOSTS.contains(host)) {
            return parseSpotify(uri);
        }
        if (SOUNDCLOUD_HOSTS.contains(host)) {
            return parseSoundCloud(uri);
        }

        throw badRequest(UNSUPPORTED_MESSAGE);
    }

    private ParsedMediaTarget parseYouTube(String host, URI uri) {
        String path = uri.getPath() == null ? "" : uri.getPath();

        if ("youtu.be".equals(host)) {
            String candidate = path.startsWith("/") ? path.substring(1) : path;
            if (candidate.endsWith("/")) {
                candidate = candidate.substring(0, candidate.length() - 1);
            }
            if (!YOUTUBE_VIDEO_ID.matcher(candidate).matches()) {
                throw badRequest(UNSUPPORTED_MESSAGE);
            }
            return youtubeVideoTarget(candidate);
        }

        Matcher pathVideoMatcher = YOUTUBE_PATH_VIDEO.matcher(path);
        if (pathVideoMatcher.matches()) {
            return youtubeVideoTarget(pathVideoMatcher.group(1));
        }

        Map<String, String> query = parseQueryParams(uri.getRawQuery());
        if ("/watch".equals(path) || "/watch/".equals(path)) {
            String videoId = query.get("v");
            if (videoId != null && YOUTUBE_VIDEO_ID.matcher(videoId).matches()) {
                return youtubeVideoTarget(videoId);
            }
            String listId = query.get("list");
            if ((videoId == null || videoId.isBlank())
                    && listId != null && YOUTUBE_PLAYLIST_ID.matcher(listId).matches()) {
                return youtubePlaylistTarget(listId);
            }
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        if ("/playlist".equals(path) || "/playlist/".equals(path)) {
            String listId = query.get("list");
            if (listId != null && YOUTUBE_PLAYLIST_ID.matcher(listId).matches()) {
                return youtubePlaylistTarget(listId);
            }
        }

        throw badRequest(UNSUPPORTED_MESSAGE);
    }

    private ParsedMediaTarget youtubeVideoTarget(String videoId) {
        String canonicalUrl = "https://www.youtube.com/watch?v=" + videoId;
        String embedUrl = "https://www.youtube-nocookie.com/embed/" + videoId + "?rel=0&modestbranding=1";
        String thumbnailUrl = "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
        return new ParsedMediaTarget(
                "youtube:video:" + videoId,
                MediaProvider.YOUTUBE,
                MediaType.VIDEO,
                videoId,
                canonicalUrl,
                embedUrl,
                "Video YouTube",
                "YouTube",
                thumbnailUrl
        );
    }

    private ParsedMediaTarget youtubePlaylistTarget(String playlistId) {
        String canonicalUrl = "https://www.youtube.com/playlist?list=" + playlistId;
        String embedUrl = "https://www.youtube-nocookie.com/embed/videoseries?list=" + playlistId + "&rel=0&modestbranding=1";
        return new ParsedMediaTarget(
                "youtube:playlist:" + playlistId,
                MediaProvider.YOUTUBE,
                MediaType.PLAYLIST,
                playlistId,
                canonicalUrl,
                embedUrl,
                "Danh sách phát YouTube",
                "YouTube",
                null
        );
    }

    private ParsedMediaTarget parseSpotify(URI uri) {
        String path = uri.getPath() == null ? "" : uri.getPath();
        Matcher matcher = SPOTIFY_PATH.matcher(path);
        if (!matcher.matches()) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        String rawType = matcher.group(1).toLowerCase(Locale.ROOT);
        String id = matcher.group(2);
        MediaType mediaType = switch (rawType) {
            case "track" -> MediaType.TRACK;
            case "album" -> MediaType.ALBUM;
            case "playlist" -> MediaType.PLAYLIST;
            case "episode" -> MediaType.EPISODE;
            case "show" -> MediaType.SHOW;
            default -> throw badRequest(UNSUPPORTED_MESSAGE);
        };

        String canonicalUrl = "https://open.spotify.com/" + rawType + "/" + id;
        String embedUrl = "https://open.spotify.com/embed/" + rawType + "/" + id + "?utm_source=generator&theme=0";
        String defaultTitle = switch (mediaType) {
            case TRACK -> "Bài hát Spotify";
            case ALBUM -> "Album Spotify";
            case PLAYLIST -> "Playlist Spotify";
            case EPISODE -> "Podcast Episode Spotify";
            case SHOW -> "Podcast Show Spotify";
            default -> "Spotify";
        };

        return new ParsedMediaTarget(
                "spotify:" + rawType + ":" + id,
                MediaProvider.SPOTIFY,
                mediaType,
                id,
                canonicalUrl,
                embedUrl,
                defaultTitle,
                "Spotify",
                null
        );
    }

    private ParsedMediaTarget parseSoundCloud(URI uri) {
        String path = uri.getPath() == null ? "" : uri.getPath();
        String trimmedPath = path.replaceAll("^/+|/+$", "");
        if (trimmedPath.isEmpty()) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        String[] segments = trimmedPath.split("/");
        if (segments.length != 2 && segments.length != 3) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }
        for (String segment : segments) {
            if (!SOUNDCLOUD_SEGMENT.matcher(segment).matches()) {
                throw badRequest(UNSUPPORTED_MESSAGE);
            }
        }

        String user = segments[0];
        if (SOUNDCLOUD_RESERVED_SEGMENTS.contains(user.toLowerCase(Locale.ROOT))) {
            throw badRequest(UNSUPPORTED_MESSAGE);
        }

        MediaType mediaType;
        String slug;
        String canonicalUrl;
        if (segments.length == 2) {
            if ("sets".equalsIgnoreCase(segments[1])) {
                throw badRequest(UNSUPPORTED_MESSAGE);
            }
            mediaType = MediaType.TRACK;
            slug = user + "/" + segments[1];
            canonicalUrl = "https://soundcloud.com/" + slug;
        } else {
            if (!"sets".equalsIgnoreCase(segments[1])) {
                throw badRequest(UNSUPPORTED_MESSAGE);
            }
            mediaType = MediaType.SET;
            slug = user + "/sets/" + segments[2];
            canonicalUrl = "https://soundcloud.com/" + slug;
        }

        String encodedUrl = URLEncoder.encode(canonicalUrl, StandardCharsets.UTF_8);
        String embedUrl = "https://w.soundcloud.com/player/?url=" + encodedUrl
                + "&color=%235b6ef5&auto_play=false&hide_related=true"
                + "&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=false";

        return new ParsedMediaTarget(
                "soundcloud:" + (mediaType == MediaType.SET ? "set:" : "track:") + slug.toLowerCase(Locale.ROOT),
                MediaProvider.SOUNDCLOUD,
                mediaType,
                slug,
                canonicalUrl,
                embedUrl,
                mediaType == MediaType.SET ? "Playlist SoundCloud" : "Bài hát SoundCloud",
                user,
                null
        );
    }

    private static Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> params = new HashMap<>();
        if (rawQuery == null || rawQuery.isEmpty()) {
            return params;
        }
        for (String pair : rawQuery.split("&")) {
            if (pair.isEmpty()) {
                continue;
            }
            int idx = pair.indexOf('=');
            String rawKey = idx >= 0 ? pair.substring(0, idx) : pair;
            String rawVal = idx >= 0 ? pair.substring(idx + 1) : "";
            try {
                String key = URLDecoder.decode(rawKey, StandardCharsets.UTF_8);
                String val = URLDecoder.decode(rawVal, StandardCharsets.UTF_8);
                params.putIfAbsent(key, val);
            } catch (IllegalArgumentException ignored) {
                // Skip malformed percent-encoding in unrelated tracking query parameters.
            }
        }
        return params;
    }

    private static boolean containsControlOrWhitespace(String value) {
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch <= 0x20 || ch == 0x7F || Character.isWhitespace(ch)) {
                return true;
            }
        }
        return false;
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
