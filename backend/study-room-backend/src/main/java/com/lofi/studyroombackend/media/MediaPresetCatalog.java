package com.lofi.studyroombackend.media;

import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class MediaPresetCatalog {

    private static final List<MediaItemResponse> PRESETS = List.of(
            new MediaItemResponse(
                    "youtube:video:jfKfPfyJRdk",
                    MediaProvider.YOUTUBE,
                    MediaType.VIDEO,
                    "jfKfPfyJRdk",
                    "https://www.youtube.com/watch?v=jfKfPfyJRdk",
                    "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0&modestbranding=1",
                    "lofi hip hop radio — beats to relax/study to",
                    "Lofi Girl",
                    "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
                    true,
                    "Lofi"
            ),
            new MediaItemResponse(
                    "youtube:video:lTRiuFIWV54",
                    MediaProvider.YOUTUBE,
                    MediaType.VIDEO,
                    "lTRiuFIWV54",
                    "https://www.youtube.com/watch?v=lTRiuFIWV54",
                    "https://www.youtube-nocookie.com/embed/lTRiuFIWV54?rel=0&modestbranding=1",
                    "1 A.M Study Session [lofi hip hop]",
                    "Lofi Girl",
                    "https://i.ytimg.com/vi/lTRiuFIWV54/hqdefault.jpg",
                    true,
                    "Đêm khuya"
            ),
            new MediaItemResponse(
                    "youtube:video:4xDzrJKXOOY",
                    MediaProvider.YOUTUBE,
                    MediaType.VIDEO,
                    "4xDzrJKXOOY",
                    "https://www.youtube.com/watch?v=4xDzrJKXOOY",
                    "https://www.youtube-nocookie.com/embed/4xDzrJKXOOY?rel=0&modestbranding=1",
                    "synthwave radio — beats to chill/game to",
                    "Lofi Girl",
                    "https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg",
                    true,
                    "Synthwave"
            ),
            new MediaItemResponse(
                    "youtube:video:n61ULEU7CO0",
                    MediaProvider.YOUTUBE,
                    MediaType.VIDEO,
                    "n61ULEU7CO0",
                    "https://www.youtube.com/watch?v=n61ULEU7CO0",
                    "https://www.youtube-nocookie.com/embed/n61ULEU7CO0?rel=0&modestbranding=1",
                    "Best of lofi hip hop — beats to relax/study to",
                    "Lofi Girl",
                    "https://i.ytimg.com/vi/n61ULEU7CO0/hqdefault.jpg",
                    true,
                    "Tập trung"
            ),
            new MediaItemResponse(
                    "spotify:playlist:37i9dQZF1DWWQRwui0ExPn",
                    MediaProvider.SPOTIFY,
                    MediaType.PLAYLIST,
                    "37i9dQZF1DWWQRwui0ExPn",
                    "https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn",
                    "https://open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn?utm_source=generator&theme=0",
                    "Lofi Beats",
                    "Spotify",
                    null,
                    true,
                    "Spotify"
            ),
            new MediaItemResponse(
                    "spotify:playlist:37i9dQZF1DWZeKCadgRdKQ",
                    MediaProvider.SPOTIFY,
                    MediaType.PLAYLIST,
                    "37i9dQZF1DWZeKCadgRdKQ",
                    "https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ",
                    "https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0",
                    "Deep Focus",
                    "Spotify",
                    null,
                    true,
                    "Spotify"
            )
    );

    public List<MediaItemResponse> getPresets() {
        return PRESETS;
    }
}
