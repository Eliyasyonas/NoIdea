package com.tech.ares.enums;

import java.util.Locale;

public enum FixStatus {
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED;

    public String toValue() {
        return name().toLowerCase(Locale.ROOT);
    }
}