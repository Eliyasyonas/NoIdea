package com.tech.ares.service;

import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class ScanJobExecutor {

    private final ScanExecutionService scanExecutionService;

    public ScanJobExecutor(ScanExecutionService scanExecutionService) {
        this.scanExecutionService = scanExecutionService;
    }

    @Async("taskExecutor")
    public void executeScan(UUID scanId) {
        scanExecutionService.executeScan(scanId);
    }
}