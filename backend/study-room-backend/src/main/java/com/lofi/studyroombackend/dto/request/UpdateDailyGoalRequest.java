package com.lofi.studyroombackend.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

// Body cho PATCH /api/gamification/me/goal.
// Giới hạn 15..720 phút (tối thiểu 15 phút, tối đa 12 giờ/ngày) để tránh nhập số âm hoặc phi thực tế.
@Getter
@Setter
@NoArgsConstructor
public class UpdateDailyGoalRequest {

    @NotNull(message = "Mục tiêu học hàng ngày không được để trống")
    @Min(value = 15, message = "Mục tiêu học hàng ngày phải ít nhất 15 phút")
    @Max(value = 720, message = "Mục tiêu học hàng ngày tối đa 720 phút")
    private Integer dailyGoalMinutes;

    public UpdateDailyGoalRequest(Integer dailyGoalMinutes) {
        this.dailyGoalMinutes = dailyGoalMinutes;
    }
}
