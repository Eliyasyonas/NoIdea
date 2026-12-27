package com.tech.ares.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterServerRequest(
        @NotBlank @Size(max = 100) String name
) {
}