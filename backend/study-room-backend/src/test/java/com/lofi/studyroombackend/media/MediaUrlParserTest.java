package com.lofi.studyroombackend.media;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MediaUrlParserTest {

    private final MediaUrlParser parser = new MediaUrlParser();

    @Test
    void parsesYouTubeWatchLiveShortsEmbedShortLinkAndPlaylist() {
        ParsedMediaTarget watch = parser.parse("https://www.youtube.com/watch?v=jfKfPfyJRdk&t=30s");
        assertThat(watch.id()).isEqualTo("youtube:video:jfKfPfyJRdk");
        assertThat(watch.provider()).isEqualTo(MediaProvider.YOUTUBE);
        assertThat(watch.mediaType()).isEqualTo(MediaType.VIDEO);
        assertThat(watch.canonicalUrl()).isEqualTo("https://www.youtube.com/watch?v=jfKfPfyJRdk");
        assertThat(watch.embedUrl()).isEqualTo("https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0&modestbranding=1");
        assertThat(watch.defaultThumbnailUrl()).isEqualTo("https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg");

        ParsedMediaTarget shortLink = parser.parse("https://youtu.be/lTRiuFIWV54?si=abc123");
        assertThat(shortLink.id()).isEqualTo("youtube:video:lTRiuFIWV54");
        assertThat(shortLink.mediaType()).isEqualTo(MediaType.VIDEO);

        ParsedMediaTarget live = parser.parse("https://youtube.com/live/4xDzrJKXOOY?feature=share");
        assertThat(live.externalId()).isEqualTo("4xDzrJKXOOY");

        ParsedMediaTarget shorts = parser.parse("https://m.youtube.com/shorts/n61ULEU7CO0");
        assertThat(shorts.externalId()).isEqualTo("n61ULEU7CO0");

        ParsedMediaTarget embed = parser.parse("https://music.youtube.com/embed/jfKfPfyJRdk");
        assertThat(embed.externalId()).isEqualTo("jfKfPfyJRdk");

        ParsedMediaTarget playlist = parser.parse("https://www.youtube.com/playlist?list=PL6NdkXsPL07KN01gH2vucrHCEyyC5z-kJ");
        assertThat(playlist.id()).isEqualTo("youtube:playlist:PL6NdkXsPL07KN01gH2vucrHCEyyC5z-kJ");
        assertThat(playlist.mediaType()).isEqualTo(MediaType.PLAYLIST);
        assertThat(playlist.embedUrl()).isEqualTo("https://www.youtube-nocookie.com/embed/videoseries?list=PL6NdkXsPL07KN01gH2vucrHCEyyC5z-kJ&rel=0&modestbranding=1");
        assertThat(playlist.defaultThumbnailUrl()).isNull();
    }

    @Test
    void parsesSpotifyTrackAlbumPlaylistEpisodeShowWithOptionalIntlPrefix() {
        ParsedMediaTarget track = parser.parse("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=test");
        assertThat(track.id()).isEqualTo("spotify:track:4uLU6hMCjMI75M1A2tKUQC");
        assertThat(track.provider()).isEqualTo(MediaProvider.SPOTIFY);
        assertThat(track.mediaType()).isEqualTo(MediaType.TRACK);
        assertThat(track.canonicalUrl()).isEqualTo("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
        assertThat(track.embedUrl()).isEqualTo("https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC?utm_source=generator&theme=0");

        ParsedMediaTarget playlist = parser.parse("https://open.spotify.com/intl-vi/playlist/37i9dQZF1DWWQRwui0ExPn/");
        assertThat(playlist.id()).isEqualTo("spotify:playlist:37i9dQZF1DWWQRwui0ExPn");
        assertThat(playlist.mediaType()).isEqualTo(MediaType.PLAYLIST);
        assertThat(playlist.canonicalUrl()).isEqualTo("https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn");

        assertThat(parser.parse("https://open.spotify.com/album/1ATL5GLyefJaxhQzSPVrLX").mediaType()).isEqualTo(MediaType.ALBUM);
        assertThat(parser.parse("https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ").mediaType()).isEqualTo(MediaType.EPISODE);
        assertThat(parser.parse("https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL").mediaType()).isEqualTo(MediaType.SHOW);
    }

    @Test
    void parsesSoundCloudTrackAndSet() {
        ParsedMediaTarget track = parser.parse("https://soundcloud.com/lofi_girl/midnight-coffee?si=xyz");
        assertThat(track.id()).isEqualTo("soundcloud:track:lofi_girl/midnight-coffee");
        assertThat(track.provider()).isEqualTo(MediaProvider.SOUNDCLOUD);
        assertThat(track.mediaType()).isEqualTo(MediaType.TRACK);
        assertThat(track.canonicalUrl()).isEqualTo("https://soundcloud.com/lofi_girl/midnight-coffee");
        assertThat(track.embedUrl()).startsWith("https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Flofi_girl%2Fmidnight-coffee");

        ParsedMediaTarget set = parser.parse("https://www.soundcloud.com/chilled-cow/sets/study-beats/");
        assertThat(set.id()).isEqualTo("soundcloud:set:chilled-cow/sets/study-beats");
        assertThat(set.mediaType()).isEqualTo(MediaType.SET);
        assertThat(set.canonicalUrl()).isEqualTo("https://soundcloud.com/chilled-cow/sets/study-beats");
    }

    @Test
    void rejectsShortenedLinksReservedPathsSsrfAttemptsAndInvalidInputs() {
        String[] invalidUrls = {
                "",
                "   ",
                "ftp://www.youtube.com/watch?v=jfKfPfyJRdk",
                "javascript:alert(1)",
                "https://user:pass@www.youtube.com/watch?v=jfKfPfyJRdk",
                "https://www.youtube.com:8443/watch?v=jfKfPfyJRdk",
                "https://127.0.0.1/watch?v=jfKfPfyJRdk",
                "https://169.254.169.254/latest/meta-data",
                "https://evil.com/https://www.youtube.com/watch?v=jfKfPfyJRdk",
                "https://spotify.link/abc123",
                "https://bit.ly/3xyz",
                "https://www.youtube.com/watch?v=too_short",
                "https://www.youtube.com/watch?v=jfKfPfyJRdk extra",
                "https://open.spotify.com/artist/1234567890123456789012",
                "https://open.spotify.com/track/not22chars",
                "https://soundcloud.com/discover/sets",
                "https://soundcloud.com/settings/account",
                "https://soundcloud.com/artist/sets",
                "https://soundcloud.com/artist/other/track"
        };

        for (String invalid : invalidUrls) {
            assertThatThrownBy(() -> parser.parse(invalid))
                    .as("Expected rejection for URL: %s", invalid)
                    .isInstanceOf(ResponseStatusException.class)
                    .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
    }
}
