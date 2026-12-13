package com.lofi.studyroombackend.controller;

import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;
import com.lofi.studyroombackend.service.StudyAnalyticsService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

// Mọi API ở đây đều yêu cầu đăng nhập 
// Tách riêng controller đọc/thống kê để không xung đột với 
@RestController
@RequestMapping("/api")
public class StudyAnalyticsController {

    private final StudyAnalyticsService studyAnalyticsService;

    public StudyAnalyticsController(StudyAnalyticsService studyAnalyticsService) {
        this.studyAnalyticsService = studyAnalyticsService;
    }

    
    @GetMapping("/study-sessions")
    public StudySessionHistoryResponse getStudyHistory(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) UUID roomId,
            @RequestParam(required = false) StudySessionStatus status,
            @RequestParam(required = false) String tz,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return studyAnalyticsService.getHistory(userId, from, to, roomId, status, tz, page, size);
    }

    
    @GetMapping("/analytics/study")
    public StudyAnalyticsResponse getStudyAnalytics(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String tz) {
        return studyAnalyticsService.getAnalytics(userId, from, to, tz);
    }
}
