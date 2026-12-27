package com.tech.ares.aws.exception;

import software.amazon.awssdk.core.exception.SdkException;

public class AwsSsmException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final String operation;

    public AwsSsmException(String operation, SdkException cause) {
        super("AWS Systems Manager operation failed: " + operation, cause);
        this.operation = operation;
    }

    public String operation() {
        return operation;
    }
}