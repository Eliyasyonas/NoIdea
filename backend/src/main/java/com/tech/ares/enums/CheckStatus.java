package com.tech.ares.enums;

import java.util.Locale;

public enum CheckStatus {
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED;

    public String toValue() {
        return name().toLowerCase(Locale.ROOT);
    }
}