package com.tech.ares.service;

import com.tech.ares.check.Check;
import com.tech.ares.dto.response.CheckResultResponse;
import com.tech.ares.dto.response.FindingResponse;
import com.tech.ares.dto.response.ScanResponse;
import com.tech.ares.entity.CheckResult;
import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Scan;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.FixStatus;
import com.tech.ares.enums.ScanStatus;
import com.tech.ares.enums.ServerStatus;
import com.tech.ares.exception.ApiException;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.FixRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class ScanService {

    private static final Set<ScanStatus> ACTIVE_SCAN_STATUSES = Set.of(ScanStatus.QUEUED, ScanStatus.RUNNING);

    private final ServerRepository serverRepository;
    private final ServerRegistrationService serverRegistrationService;
    private final ScanRepository scanRepository;
    private final FixRepository fixRepository;
    private final CheckResultRepository checkResultRepository;
    private final FindingRepository findingRepository;
    private final ScanJobExecutor scanJobExecutor;
    private final Map<String, Check> checksByType;

    public ScanService(ServerRepository serverRepository,
                       ServerRegistrationService serverRegistrationService,
                       ScanRepository scanRepository,
                       FixRepository fixRepository,
                       CheckResultRepository checkResultRepository,
                       FindingRepository findingRepository,
                       ScanJobExecutor scanJobExecutor,
                       List<Check> checks) {
        this.serverRepository = serverRepository;
        this.serverRegistrationService = serverRegistrationService;
        this.scanRepository = scanRepository;
        this.fixRepository = fixRepository;
        this.checkResultRepository = checkResultRepository;
        this.findingRepository = findingRepository;
        this.scanJobExecutor = scanJobExecutor;
        this.checksByType = checkMap(checks);
    }

    public UUID startScan(UUID serverId, List<String> checkTypes) {
        validateCheckTypes(checkTypes);

        Server server = serverRepository.findById(serverId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Server not found"));
        server = serverRegistrationService.refreshServerStatus(server);
        if (server.getStatus() != ServerStatus.ONLINE
                || server.getManagedNodeId() == null || server.getManagedNodeId().isBlank()) {
            throw new ApiException(HttpStatus.CONFLICT, "SERVER_OFFLINE", "Server is not online in Systems Manager");
        }

        if (scanRepository.existsByServerIdAndStatusIn(serverId, ACTIVE_SCAN_STATUSES)) {
            throw new ApiException(HttpStatus.CONFLICT, "JOB_IN_PROGRESS", "A scan is already running for this server");
        }
        if (fixRepository.existsByServerIdAndStatusIn(serverId, Set.of(FixStatus.QUEUED, FixStatus.RUNNING))) {
            throw new ApiException(HttpStatus.CONFLICT, "JOB_IN_PROGRESS", "A fix is already running for this server");
        }

        Scan scan = scanRepository.save(new Scan(serverId));
        List<CheckResult> checkResults = checkTypes.stream()
                .map(checkType -> new CheckResult(scan.getScanId(), checkType))
                .toList();
        checkResultRepository.saveAll(checkResults);
        scanJobExecutor.executeScan(scan.getScanId());
        return scan.getScanId();
    }

    public ScanResponse getScan(UUID scanId) {
        Scan scan = scanRepository.findById(scanId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Scan not found"));
        List<CheckResult> checkResults = checkResultRepository.findAllByScanIdOrderByCheckTypeAsc(scanId);
        List<UUID> checkResultIds = checkResults.stream()
                .map(CheckResult::getCheckResultId)
                .filter(id -> id != null)
                .toList();
        Map<UUID, List<Finding>> findingsByCheckResultId = checkResultIds.isEmpty()
                ? Map.of()
                : groupFindings(findingRepository.findAllByCheckResultIdInOrderByServiceNameAsc(checkResultIds));

        List<CheckResultResponse> checkResultResponses = checkResults.stream()
                .map(result -> new CheckResultResponse(
                        result.getCheckType(),
                        result.getStatus().toValue(),
                        result.getErrorMessage(),
                        findingsByCheckResultId.getOrDefault(result.getCheckResultId(), List.of()).stream()
                                .map(this::toFindingResponse)
                                .toList()))
                .toList();
        return new ScanResponse(scan.getScanId(), scan.getServerId(), scan.getStatus().toValue(),
                scan.getStartedAt(), scan.getFinishedAt(), checkResultResponses);
    }

    private void validateCheckTypes(List<String> checkTypes) {
        if (checkTypes == null || checkTypes.isEmpty() || checkTypes.size() > 20) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Provide between 1 and 20 check types");
        }
        if (new HashSet<>(checkTypes).size() != checkTypes.size()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Check types must not contain duplicates");
        }
        for (String checkType : checkTypes) {
            if (checkType == null || checkType.isBlank() || !checksByType.containsKey(checkType)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Unknown check type: " + checkType);
            }
        }
    }

    private static Map<String, Check> checkMap(Collection<Check> checks) {
        Map<String, Check> result = new HashMap<>();
        for (Check check : checks) {
            String checkType = check.checkType();
            if (checkType == null || checkType.isBlank() || result.putIfAbsent(checkType, check) != null) {
                throw new IllegalStateException("Check types must be non-blank and unique");
            }
        }
        return Map.copyOf(result);
    }

    private static Map<UUID, List<Finding>> groupFindings(List<Finding> findings) {
        Map<UUID, List<Finding>> grouped = new HashMap<>();
        for (Finding finding : findings) {
            grouped.computeIfAbsent(finding.getCheckResultId(), ignored -> new ArrayList<>()).add(finding);
        }
        return grouped;
    }

    private FindingResponse toFindingResponse(Finding finding) {
        return new FindingResponse(finding.getFindingId(), finding.getServiceName(), finding.getPort(),
                finding.getProtocol(), finding.getListenAddress(), finding.isBlocked(),
                finding.getSeverity().toValue(), finding.getEvidence(), finding.getAvailableFixTypes());
    }
}