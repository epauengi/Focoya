package com.lofi.studyroombackend.service;

import com.lofi.studyroombackend.dto.response.StudyAnalyticsResponse;
import com.lofi.studyroombackend.dto.response.StudySessionHistoryResponse;
import com.lofi.studyroombackend.entity.enums.StudySessionStatus;

import java.time.LocalDate;
import java.util.UUID;

public interface StudyAnalyticsService {

    // Lịch sử phiên học của user hiện tại
    StudySessionHistoryResponse getHistory(UUID userId,
                                           LocalDate from,
                                           LocalDate to,
                                           UUID roomId,
                                           StudySessionStatus status,
                                           String timezone,
                                           int page,
                                           int size);

    // Thống kê học tập tổng hợp chỉ tính trên các phiên COMPLETED.
    StudyAnalyticsResponse getAnalytics(UUID userId,
                                        LocalDate from,
                                        LocalDate to,
                                        String timezone);
}
