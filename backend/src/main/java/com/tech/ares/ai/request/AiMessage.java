package com.tech.ares.ai.request;

import java.util.Objects;

public record AiMessage(AiMessageRole role, String content) {

    public AiMessage {
        Objects.requireNonNull(role, "role must not be null");
        if (content == null || content.isBlank()) {
            throw new IllegalArgumentException("content must not be blank");
        }
    }
}