package com.tech.ares.dto.response;

import java.util.List;
import java.util.UUID;

public record FindingResponse(
        UUID findingId,
        String serviceName,
        int port,
        String protocol,
        String listenAddress,
        boolean blocked,
        String severity,
        String evidence,
        List<String> availableFixTypes
) {
    public FindingResponse {
        availableFixTypes = List.copyOf(availableFixTypes);
    }
}