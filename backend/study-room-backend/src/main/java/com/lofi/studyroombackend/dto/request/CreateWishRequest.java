package com.lofi.studyroombackend.dto.request;

import com.lofi.studyroombackend.entity.enums.WishCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class CreateWishRequest {

    @NotBlank(message = "Nội dung điều ước không được để trống")
    @Size(min = 2, max = 140, message = "Điều ước cần từ 2 đến 140 ký tự")
    private String content;

    private WishCategory category = WishCategory.EXAM;

    @Size(max = 20, message = "Màu giấy không hợp lệ")
    private String paperColor = "cream";

    @Size(max = 20, message = "Màu chữ không hợp lệ")
    private String inkColor = "ink";

    private boolean anonymous = false;
}
