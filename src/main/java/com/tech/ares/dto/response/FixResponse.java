package com.tech.ares.dto.response;

import java.util.UUID;

public record FixResponse(UUID fixId, UUID findingId, String fixType, String status, String errorMessage) {
}