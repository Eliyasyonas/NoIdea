package com.tech.ares.dto.response;

import java.util.List;

public record CheckResultResponse(String checkType, String status, String errorMessage, List<FindingResponse> findings) {
    public CheckResultResponse {
        findings = List.copyOf(findings);
    }
}