package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.config.SecurityConfig;
import com.lofi.studyroombackend.dto.response.CharacterHubResponse;
import com.lofi.studyroombackend.dto.response.CharacterLoadoutResponse;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.entity.enums.CharacterBaseStyle;
import com.lofi.studyroombackend.entity.enums.CharacterGender;
import com.lofi.studyroombackend.entity.enums.CharacterMode;
import com.lofi.studyroombackend.exception.GlobalExceptionHandler;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.service.CharacterService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = CharacterController.class, properties = {
        "jwt.secret=character-security-test-secret-at-least-32-bytes",
        "jwt.access-token-minutes=30",
        "jwt.refresh-token-days=7",
        "cors.allowed-origin=http://localhost:5174"
})
@Import({SecurityConfig.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class CharacterControllerSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private CharacterService characterService;

    @Test
    void endpointsRequireValidAccessToken() throws Exception {
        mvc.perform(get("/api/character/me")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/character/mystery-box/open")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/character/loadout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void getCharacterHubWorksWithValidAccessToken() throws Exception {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail("char@focoya.test");
        String accessToken = tokens.generateAccessToken(user);

        CharacterLoadoutResponse loadout = new CharacterLoadoutResponse(
                CharacterMode.CUSTOM, "skin_student", CharacterGender.FEMALE, CharacterBaseStyle.POLYFORK,
                "p0", "h0", "o0", "a0", "u0", "f0", "/room-assets/midnight.png", "char:v2:c:f:p0:h0:o0:a0:u0");
        when(characterService.getCharacterHub(eq(user.getId()), any()))
                .thenReturn(new CharacterHubResponse(450, 400, 5, loadout, List.of(), List.of(), List.of()));

        mvc.perform(get("/api/character/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.focusCoins").value(450))
                .andExpect(jsonPath("$.mysteryBoxPrice").value(400))
                .andExpect(jsonPath("$.loadout.mode").value("CUSTOM"))
                .andExpect(jsonPath("$.loadout.baseGender").value("FEMALE"))
                .andExpect(jsonPath("$.loadout.baseStyle").value("POLYFORK"))
                .andExpect(jsonPath("$.loadout.avatarKey").value("char:v2:c:f:p0:h0:o0:a0:u0"));
    }
}
