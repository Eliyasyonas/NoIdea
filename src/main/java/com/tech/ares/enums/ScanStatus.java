package com.tech.ares.enums;

import java.util.Locale;

public enum ScanStatus {
    QUEUED,
    RUNNING,
    COMPLETED,
    PARTIAL,
    FAILED;

    public String toValue() {
        return name().toLowerCase(Locale.ROOT);
    }
}