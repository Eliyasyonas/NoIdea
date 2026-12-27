package com.tech.ares.service;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class FixJobExecutor {

    private final FixExecutionService fixExecutionService;

    public FixJobExecutor(FixExecutionService fixExecutionService) {
        this.fixExecutionService = fixExecutionService;
    }

    @Async("taskExecutor")
    public void executeFix(UUID fixId) {
        fixExecutionService.executeFix(fixId);
    }
}