package com.tech.ares.service;

import com.tech.ares.check.Check;
import com.tech.ares.entity.CheckResult;
import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Scan;
import com.tech.ares.entity.Server;
import com.tech.ares.enums.CheckStatus;
import com.tech.ares.enums.ScanStatus;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.ScanRepository;
import com.tech.ares.repository.ServerRepository;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ScanExecutionService {

    private final ScanRepository scanRepository;
    private final ServerRepository serverRepository;
    private final CheckResultRepository checkResultRepository;
    private final FindingRepository findingRepository;
    private final Map<String, Check> checksByType;

    public ScanExecutionService(ScanRepository scanRepository,
                                ServerRepository serverRepository,
                                CheckResultRepository checkResultRepository,
                                FindingRepository findingRepository,
                                List<Check> checks) {
        this.scanRepository = scanRepository;
        this.serverRepository = serverRepository;
        this.checkResultRepository = checkResultRepository;
        this.findingRepository = findingRepository;
        Map<String, Check> checksMap = new HashMap<>();
        for (Check check : checks) {
            checksMap.put(check.checkType(), check);
        }
        this.checksByType = Map.copyOf(checksMap);
    }

    public void executeScan(UUID scanId) {
        Scan scan = scanRepository.findById(scanId).orElse(null);
        if (scan == null) {
            return;
        }
        scan.markRunning();
        scanRepository.save(scan);

        List<CheckResult> checkResults = checkResultRepository.findAllByScanIdOrderByCheckTypeAsc(scanId);
        Server server = serverRepository.findById(scan.getServerId()).orElse(null);
        if (server == null) {
            checkResults.forEach(result -> result.finish(CheckStatus.FAILED, "Server no longer exists"));
            checkResultRepository.saveAll(checkResults);
            scan.finish(ScanStatus.FAILED);
            scanRepository.save(scan);
            return;
        }

        boolean interrupted = false;
        for (int index = 0; index < checkResults.size(); index++) {
            CheckResult checkResult = checkResults.get(index);
            checkResult.markRunning();
            checkResultRepository.save(checkResult);
            try {
                Check check = checksByType.get(checkResult.getCheckType());
                if (check == null) {
                    throw new IllegalStateException("Check is no longer available");
                }
                List<Check.FindingData> results = check.execute(server);
                List<Finding> findings = results.stream()
                        .map(result -> new Finding(server.getServerId(), scanId, checkResult.getCheckResultId(),
                                result.serviceName(), result.port(), result.protocol(), result.listenAddress(),
                                result.blocked(), result.severity(), result.evidence(), result.availableFixTypes()))
                        .toList();
                findingRepository.saveAll(findings);
                checkResult.finish(CheckStatus.COMPLETED, null);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                checkResult.finish(CheckStatus.FAILED, "Check was interrupted");
                interrupted = true;
            } catch (Exception exception) {
                checkResult.finish(CheckStatus.FAILED, errorMessage(exception));
            }
            checkResultRepository.save(checkResult);

            if (interrupted) {
                for (int remaining = index + 1; remaining < checkResults.size(); remaining++) {
                    CheckResult pendingResult = checkResults.get(remaining);
                    pendingResult.finish(CheckStatus.FAILED, "Scan was interrupted");
                    checkResultRepository.save(pendingResult);
                }
                break;
            }
        }

        long completedChecks = checkResults.stream()
                .filter(result -> result.getStatus() == CheckStatus.COMPLETED)
                .count();
        ScanStatus finalStatus = completedChecks == checkResults.size() && !checkResults.isEmpty()
                ? ScanStatus.COMPLETED
                : completedChecks > 0 ? ScanStatus.PARTIAL : ScanStatus.FAILED;
        scan.finish(finalStatus);
        scanRepository.save(scan);
    }

    private static String errorMessage(Exception exception) {
        String message = exception.getMessage();
        if (message == null || message.isBlank()) {
            message = "Check failed";
        }
        return message.length() <= 2_000 ? message : message.substring(0, 2_000);
    }
}