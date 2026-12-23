package com.lofi.studyroombackend.config;

import com.lofi.studyroombackend.security.JwtAuthenticationFilter;
import com.lofi.studyroombackend.security.JwtTokenProvider;
import com.lofi.studyroombackend.security.UserAccessGuard;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtTokenProvider jwtTokenProvider;
    private final String allowedOrigin;
    private final UserAccessGuard userAccessGuard;

    @Autowired
    public SecurityConfig(JwtTokenProvider jwtTokenProvider,
                          @Value("${cors.allowed-origin}") String allowedOrigin,
                          ObjectProvider<UserAccessGuard> userAccessGuardProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.allowedOrigin = allowedOrigin;
        this.userAccessGuard = userAccessGuardProvider == null ? null : userAccessGuardProvider.getIfAvailable();
    }

    public SecurityConfig(JwtTokenProvider jwtTokenProvider, String allowedOrigin) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.allowedOrigin = allowedOrigin;
        this.userAccessGuard = null;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        // CORS: cho phép trang FE (khác port) gọi API. Cấu hình chi tiết ở hàm corsConfigurationSource() bên dưới.
        http.cors(cors -> cors.configurationSource(corsConfigurationSource()));

        // Tắt CSRF: API dùng JWT trong header, không dùng cookie session nên không bị CSRF.
        http.csrf(csrf -> csrf.disable());

        // STATELESS: server không tạo/giữ session. Mỗi request tự mang token để chứng minh mình là ai.
        http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));

        // Luật "URL nào cần gì". Spring đọc từ trên xuống, gặp luật khớp đầu tiên thì dùng.
        http.authorizeHttpRequests(auth -> {
            // Đăng ký, đăng nhập, refresh: chưa có token nên phải mở.
            auth.requestMatchers("/api/auth/**").permitAll();
            // WebSocket handshake is anonymous; STOMP CONNECT authenticates the JWT.
            auth.requestMatchers("/ws-room").permitAll();
            // Khu vực quản trị: bắt buộc vai trò ADMIN.
            auth.requestMatchers("/api/admin/**").hasRole("ADMIN");
            // Explore + Preview: khách chưa đăng nhập vẫn xem được phòng (giống FE). Chỉ mở GET.
            // "/api/rooms/me" phải đứng TRƯỚC "/api/rooms/{roomId}" để không bị coi là roomId công khai.
            // "/api/rooms/{roomId}" chỉ khớp đúng 1 đoạn sau /rooms, nên /api/rooms/join/{code} vẫn cần đăng nhập.
            auth.requestMatchers(HttpMethod.GET, "/api/rooms/me").authenticated();
            auth.requestMatchers(HttpMethod.GET, "/api/rooms", "/api/rooms/{roomId}").permitAll();
            // Danh mục huy hiệu (TSK-26): công khai; /api/users/me/badges vẫn yêu cầu đăng nhập.
            auth.requestMatchers(HttpMethod.GET, "/api/badges").permitAll();
            // File hợp đồng API của Tiên + Swagger UI (sau này).
            auth.requestMatchers("/openapi.yaml", "/swagger-ui/**", "/v3/api-docs/**").permitAll();
            // Spring chuyển lỗi (400, 409...) sang /error để trả JSON. Không mở thì mọi lỗi đều biến thành 401.
            auth.requestMatchers("/error").permitAll();
            // Còn lại: phải đăng nhập. Luật này phải nằm CUỐI.
            auth.anyRequest().authenticated();
        });

        // Chưa đăng nhập -> 401 JSON. Không đủ quyền -> 403 JSON.
        http.exceptionHandling(ex -> ex
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setStatus(401);
                    response.setContentType("application/json;charset=UTF-8");
                    response.getWriter().write("{\"status\":401,\"message\":\"Bạn chưa đăng nhập hoặc token không hợp lệ\"}");
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setStatus(403);
                    response.setContentType("application/json;charset=UTF-8");
                    response.getWriter().write("{\"status\":403,\"message\":\"Bạn không có quyền quản trị để thực hiện thao tác này\"}");
                }));

        // Chen filter đọc JWT vào dãy filter, đứng TRƯỚC filter đăng nhập mặc định của Spring.
        http.addFilterBefore(new JwtAuthenticationFilter(jwtTokenProvider, userAccessGuard), UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    // Dùng để mã hóa mật khẩu khi đăng ký và so mật khẩu khi đăng nhập.
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    // CORS: trình duyệt chỉ cho trang ở origin này đọc response của API.
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of(allowedOrigin));                                  // trang FE, ví dụ http://localhost:5174
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type"));                // FE được gửi 2 header này

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);                                   // áp dụng cho mọi URL
        return source;
    }
}
