package com.tech.ares.enums;

import java.util.Locale;

public enum ServerStatus {
    PENDING,
    ONLINE,
    OFFLINE;

    public String toValue() {
        return name().toLowerCase(Locale.ROOT);
    }
}