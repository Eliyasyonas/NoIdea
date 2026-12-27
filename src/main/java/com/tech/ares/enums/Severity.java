package com.tech.ares.enums;

import java.util.Locale;

public enum Severity {
    INFO,
    LOW,
    MEDIUM,
    HIGH,
    CRITICAL;

    public String toValue() {
        return name().toLowerCase(Locale.ROOT);
    }
}