package com.lofi.studyroombackend.media.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResolveMediaRequest(
        @NotBlank(message = "Vui lòng nhập đường dẫn video hoặc bài hát")
        @Size(max = 512, message = "Đường dẫn quá dài (tối đa 512 ký tự)")
        String url
) {
}
