package com.tech.ares.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record StartFixRequest(
        @NotBlank @Size(max = 100) String fixType
) {
}