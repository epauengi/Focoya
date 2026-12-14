package com.lofi.studyroombackend.dto.response;

import lombok.Getter;

import java.util.List;

// Kết quả phân trang cho API lịch sử học
@Getter
public class StudySessionHistoryResponse {

    private final List<StudySessionHistoryItemResponse> sessions;
    private final int page;
    private final int size;
    private final long totalElements;
    private final int totalPages;

    public StudySessionHistoryResponse(List<StudySessionHistoryItemResponse> sessions,
                                       int page,
                                       int size,
                                       long totalElements,
                                       int totalPages) {
        this.sessions = sessions;
        this.page = page;
        this.size = size;
        this.totalElements = totalElements;
        this.totalPages = totalPages;
    }
}
