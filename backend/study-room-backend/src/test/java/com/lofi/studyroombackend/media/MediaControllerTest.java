package com.lofi.studyroombackend.media;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.media.dto.MediaItemResponse;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = MediaController.class, properties = {
        "jwt.secret=media-controller-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class MediaControllerTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private MediaService mediaService;

    @Test
    void endpointsRequireValidAccessToken() throws Exception {
        mvc.perform(get("/api/media/presets")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/media/resolve")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://youtu.be/jfKfPfyJRdk\"}"))
                .andExpect(status().isUnauthorized());

        UserEntity user = sampleUser();
        String refreshToken = tokens.generateRefreshToken(user);
        mvc.perform(get("/api/media/presets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getPresetsReturnsCatalogForAuthenticatedUser() throws Exception {
        UserEntity user = sampleUser();
        when(mediaService.getPresets()).thenReturn(List.of(sampleItem()));

        mvc.perform(get("/api/media/presets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.generateAccessToken(user)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("max-age=1800")))
                .andExpect(jsonPath("$[0].id").value("youtube:video:jfKfPfyJRdk"))
                .andExpect(jsonPath("$[0].provider").value("YOUTUBE"));
    }

    @Test
    void resolveReturnsResolvedItemAndHandlesValidationAndErrors() throws Exception {
        UserEntity user = sampleUser();
        String accessToken = tokens.generateAccessToken(user);

        // Blank URL -> 400 from @Valid
        mvc.perform(post("/api/media/resolve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
        verify(mediaService, never()).resolve(any(), any());

        // Oversized URL -> 400 from @Size
        String tooLong = "https://www.youtube.com/watch?v=" + "a".repeat(500);
        mvc.perform(post("/api/media/resolve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"" + tooLong + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // Valid request -> 200
        when(mediaService.resolve("https://youtu.be/jfKfPfyJRdk", user.getId())).thenReturn(sampleItem());
        mvc.perform(post("/api/media/resolve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://youtu.be/jfKfPfyJRdk\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.embedUrl").value("https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0&modestbranding=1"));

        // Unembeddable -> 404
        when(mediaService.resolve(eq("https://youtu.be/missing12345"), eq(user.getId())))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy nội dung"));
        mvc.perform(post("/api/media/resolve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://youtu.be/missing12345\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        // Rate limited -> 429
        when(mediaService.resolve(eq("https://youtu.be/ratelimit12"), eq(user.getId())))
                .thenThrow(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Quá nhanh"));
        mvc.perform(post("/api/media/resolve")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"https://youtu.be/ratelimit12\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status").value(429));
    }

    private static UserEntity sampleUser() {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("media-test@example.test");
        return user;
    }

    private static MediaItemResponse sampleItem() {
        return new MediaItemResponse(
                "youtube:video:jfKfPfyJRdk",
                MediaProvider.YOUTUBE,
                com.lofi.studyroombackend.media.MediaType.VIDEO,
                "jfKfPfyJRdk",
                "https://www.youtube.com/watch?v=jfKfPfyJRdk",
                "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0&modestbranding=1",
                "lofi hip hop radio",
                "Lofi Girl",
                "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
                true,
                "Lofi"
        );
    }
}
