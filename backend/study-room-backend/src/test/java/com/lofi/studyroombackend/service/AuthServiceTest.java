package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.request.RegisterRequest;
import com.lofi.studyroombackend.dto.response.AuthResponse;
import com.lofi.studyroombackend.entity.GamificationProfileEntity;
import com.lofi.studyroombackend.entity.UserEntity;
import com.lofi.studyroombackend.repository.GamificationProfileRepository;
import com.lofi.studyroombackend.repository.UserRepository;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtTokenProvider jwtTokenProvider;

    @Mock
    private GamificationProfileRepository gamificationProfileRepository;

    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        authService = new AuthServiceImpl(
                userRepository, passwordEncoder, jwtTokenProvider, gamificationProfileRepository);
    }

    @Test
    void register_createsUserAndGrantsStarter20000FocusCoins() {
        RegisterRequest request = new RegisterRequest();
        request.setEmail("  NewUser@Example.COM ");
        request.setPassword("secret123");
        request.setDisplayName("  New Learner ");

        when(userRepository.existsByEmail("newuser@example.com")).thenReturn(false);
        when(passwordEncoder.encode("secret123")).thenReturn("$2a$hashed");
        when(userRepository.save(any(UserEntity.class))).thenAnswer(inv -> {
            UserEntity saved = inv.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });
        when(gamificationProfileRepository.save(any(GamificationProfileEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(jwtTokenProvider.generateAccessToken(any(UserEntity.class))).thenReturn("access-token");
        when(jwtTokenProvider.generateRefreshToken(any(UserEntity.class))).thenReturn("refresh-token");

        AuthResponse response = authService.register(request);

        assertEquals("access-token", response.getAccessToken());
        assertEquals("refresh-token", response.getRefreshToken());
        assertEquals("newuser@example.com", response.getUser().getEmail());

        ArgumentCaptor<UserEntity> userCaptor = ArgumentCaptor.forClass(UserEntity.class);
        verify(userRepository).save(userCaptor.capture());

        ArgumentCaptor<GamificationProfileEntity> profileCaptor =
                ArgumentCaptor.forClass(GamificationProfileEntity.class);
        verify(gamificationProfileRepository).save(profileCaptor.capture());

        GamificationProfileEntity savedProfile = profileCaptor.getValue();
        assertSame(userCaptor.getValue(), savedProfile.getUser());
        assertEquals(20_000, savedProfile.getFocusCoins());
    }

    @Test
    void register_duplicateEmail_throwsConflictWithoutCreatingProfile() {
        RegisterRequest request = new RegisterRequest();
        request.setEmail("taken@example.com");
        request.setPassword("secret123");
        request.setDisplayName("Taken User");

        when(userRepository.existsByEmail("taken@example.com")).thenReturn(true);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.register(request));

        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
        verify(userRepository, never()).save(any(UserEntity.class));
        verify(gamificationProfileRepository, never()).save(any(GamificationProfileEntity.class));
    }
}
