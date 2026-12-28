package com.tech.ares.ai.request;

import java.util.List;
import java.util.Objects;

public record AiRequest(AiRequestType type, List<AiMessage> messages) {

    public AiRequest {
        Objects.requireNonNull(type, "type must not be null");
        messages = List.copyOf(messages);
        if (messages.isEmpty()) {
            throw new IllegalArgumentException("messages must not be empty");
        }
        if (messages.size() > 50) {
            throw new IllegalArgumentException("messages must not contain more than 50 items");
        }
        if (messages.stream().mapToLong(message -> message.content().length()).sum() > 30_000) {
            throw new IllegalArgumentException("combined message content must not exceed 30000 characters");
        }
        if (messages.stream().noneMatch(message -> message.role() == AiMessageRole.USER)) {
            throw new IllegalArgumentException("messages must contain at least one user message");
        }
    }
}