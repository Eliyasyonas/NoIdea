package com.tech.ares.service;

import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Fix;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.FixStatus;
import com.tech.ares.fix.FixOperation;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ServerRepository;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class FixExecutionService {

    private final FixRepository fixRepository;
    private final FindingRepository findingRepository;
    private final ServerRepository serverRepository;
    private final Map<String, FixOperation> operationsByType;

    public FixExecutionService(FixRepository fixRepository,
                               FindingRepository findingRepository,
                               ServerRepository serverRepository,
                               List<FixOperation> operations) {
        this.fixRepository = fixRepository;
        this.findingRepository = findingRepository;
        this.serverRepository = serverRepository;
        this.operationsByType = operationMap(operations);
    }

    public void executeFix(UUID fixId) {
        Fix fix = fixRepository.findById(fixId).orElse(null);
        if (fix == null) {
            return;
        }
        fix.markRunning();
        fixRepository.save(fix);

        try {
            Finding finding = findingRepository.findById(fix.getFindingId())
                    .orElseThrow(() -> new IllegalStateException("Finding no longer exists"));
            Server server = serverRepository.findById(fix.getServerId())
                    .orElseThrow(() -> new IllegalStateException("Server no longer exists"));
            FixOperation operation = operationsByType.get(fix.getFixType());
            if (operation == null) {
                throw new IllegalStateException("Fix type is no longer available");
            }
            operation.execute(server, finding);
            fix.finish(FixStatus.COMPLETED, null);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            fix.finish(FixStatus.FAILED, "Fix execution was interrupted");
        } catch (Exception exception) {
            fix.finish(FixStatus.FAILED, errorMessage(exception));
        }
        fixRepository.save(fix);
    }

    private static Map<String, FixOperation> operationMap(Collection<FixOperation> operations) {
        Map<String, FixOperation> result = new HashMap<>();
        for (FixOperation operation : operations) {
            String fixType = operation.fixType();
            if (fixType == null || fixType.isBlank() || result.putIfAbsent(fixType, operation) != null) {
                throw new IllegalStateException("Fix types must be non-blank and unique");
            }
        }
        return Map.copyOf(result);
    }

    private static String errorMessage(Exception exception) {
        String message = exception.getMessage();
        if (message == null || message.isBlank()) {
            message = "Fix failed";
        }
        return message.length() <= 2_000 ? message : message.substring(0, 2_000);
    }
}