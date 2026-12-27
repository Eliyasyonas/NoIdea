package com.tech.ares.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ScanResponse(
        UUID scanId,
        UUID serverId,
        String status,
        Instant startedAt,
        Instant finishedAt,
        List<CheckResultResponse> checkResults
) {
    public ScanResponse {
        checkResults = List.copyOf(checkResults);
    }
}