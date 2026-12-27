package com.tech.ares.service;

import com.tech.ares.dto.response.FixResponse;
import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Fix;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.FixStatus;
import com.tech.ares.enums.ScanStatus;
import com.tech.ares.enums.ServerStatus;
import com.tech.ares.exception.ApiException;
import com.tech.ares.fix.FixOperation;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class FixService {

    private static final Set<FixStatus> ACTIVE_FIX_STATUSES = Set.of(FixStatus.QUEUED, FixStatus.RUNNING);
    private static final Set<ScanStatus> ACTIVE_SCAN_STATUSES = Set.of(ScanStatus.QUEUED, ScanStatus.RUNNING);

    private final FindingRepository findingRepository;
    private final FixRepository fixRepository;
    private final ScanRepository scanRepository;
    private final ServerRepository serverRepository;
    private final ServerRegistrationService serverRegistrationService;
    private final FixJobExecutor fixJobExecutor;
    private final Map<String, FixOperation> operationsByType;

    public FixService(FindingRepository findingRepository,
                      FixRepository fixRepository,
                      ScanRepository scanRepository,
                      ServerRepository serverRepository,
                      ServerRegistrationService serverRegistrationService,
                      FixJobExecutor fixJobExecutor,
                      List<FixOperation> operations) {
        this.findingRepository = findingRepository;
        this.fixRepository = fixRepository;
        this.scanRepository = scanRepository;
        this.serverRepository = serverRepository;
        this.serverRegistrationService = serverRegistrationService;
        this.fixJobExecutor = fixJobExecutor;
        this.operationsByType = operationMap(operations);
    }

    public UUID startFix(UUID findingId, String fixType) {
        Finding finding = findingRepository.findById(findingId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Finding not found"));
        if (fixType == null || fixType.isBlank() || !finding.getAvailableFixTypes().contains(fixType)
                || !operationsByType.containsKey(fixType)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST",
                    "The requested fix type is not available for this finding");
        }

        UUID serverId = finding.getServerId();
        if (scanRepository.existsByServerIdAndStatusIn(serverId, ACTIVE_SCAN_STATUSES)
                || fixRepository.existsByServerIdAndStatusIn(serverId, ACTIVE_FIX_STATUSES)) {
            throw new ApiException(HttpStatus.CONFLICT, "JOB_IN_PROGRESS",
                    "A scan or fix is already running for this server");
        }

        Server server = serverRepository.findById(serverId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Server not found"));
        server = serverRegistrationService.refreshServerStatus(server);
        if (server.getStatus() != ServerStatus.ONLINE
                || server.getManagedNodeId() == null || server.getManagedNodeId().isBlank()) {
            throw new ApiException(HttpStatus.CONFLICT, "SERVER_OFFLINE",
                    "Server is not online in Systems Manager");
        }

        Fix fix = fixRepository.save(new Fix(serverId, findingId, fixType));
        fixJobExecutor.executeFix(fix.getFixId());
        return fix.getFixId();
    }

    public FixResponse getFix(UUID fixId) {
        Fix fix = fixRepository.findById(fixId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Fix not found"));
        return toResponse(fix);
    }

    private FixResponse toResponse(Fix fix) {
        return new FixResponse(fix.getFixId(), fix.getFindingId(), fix.getFixType(),
                fix.getStatus().toValue(), fix.getErrorMessage());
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

}