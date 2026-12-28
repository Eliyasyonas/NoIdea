package com.tech.ares.dto.response;

import java.time.Instant;
import java.util.UUID;

public record ServerRegistrationResponse(UUID serverId, String command, Instant expiresAt) {
}