package com.tech.ares.dto.response;

import java.util.UUID;

public record ServerResponse(UUID serverId, String name, String status) {
}