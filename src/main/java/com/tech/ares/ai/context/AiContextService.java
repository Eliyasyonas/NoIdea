package com.tech.ares.ai.context;

import com.tech.ares.entity.CheckResult;
import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Scan;
import com.tech.ares.enums.ScanStatus;
import com.tech.ares.repository.CheckResultRepository;
import com.tech.ares.repository.FindingRepository;
import com.tech.ares.repository.ScanRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class AiContextService {

    private static final int MAX_CONTEXT_LENGTH = 12_000;
    private static final int MAX_FINDINGS = 50;
    private static final int MAX_EVIDENCE_LENGTH = 300;
    private static final List<ScanStatus> FINISHED_SCAN_STATUSES =
            List.of(ScanStatus.COMPLETED, ScanStatus.PARTIAL, ScanStatus.FAILED);
    private static final String DEFAULT_CONTEXT = "Ares is a server-security monitoring and remediation application. "
            + "This assistant helps explain security checks and guide users through Ares results. "
            + "Use only evidence provided in the conversation or backend context, explain uncertainty, "
            + "and never claim that a host was inspected or changed unless the provided data supports it.";

    private final ScanRepository scanRepository;
    private final CheckResultRepository checkResultRepository;
    private final FindingRepository findingRepository;

    public AiContextService(ScanRepository scanRepository,
                            CheckResultRepository checkResultRepository,
                            FindingRepository findingRepository) {
        this.scanRepository = scanRepository;
        this.checkResultRepository = checkResultRepository;
        this.findingRepository = findingRepository;
    }

    public String contextForServer(UUID serverId) {
        return scanRepository.findFirstByServerIdAndStatusInOrderByFinishedAtDesc(serverId, FINISHED_SCAN_STATUSES)
                .map(this::contextWithScan)
                .orElse(DEFAULT_CONTEXT + " No finished scan results are available for this server yet; "
                        + "do not infer its current configuration.");
    }

    private String contextWithScan(Scan scan) {
        StringBuilder context = new StringBuilder(DEFAULT_CONTEXT)
                .append("\n\nLatest available scan: status=")
                .append(scan.getStatus().toValue())
                .append(", startedAt=").append(scan.getStartedAt())
                .append(", finishedAt=").append(scan.getFinishedAt());

        List<CheckResult> checkResults = checkResultRepository.findAllByScanIdOrderByCheckTypeAsc(scan.getScanId());
        context.append("\nCheck results:");
        if (checkResults.isEmpty()) {
            context.append(" none recorded.");
        } else {
            for (CheckResult checkResult : checkResults) {
                context.append("\n- ").append(checkResult.getCheckType())
                        .append(": ").append(checkResult.getStatus().toValue());
                if (checkResult.getErrorMessage() != null && !checkResult.getErrorMessage().isBlank()) {
                    context.append("; error: ").append(oneLine(checkResult.getErrorMessage(), MAX_EVIDENCE_LENGTH));
                }
            }
        }

        List<Finding> findings = findingRepository.findAllByServerIdAndScanIdOrderByServiceNameAsc(
                scan.getServerId(), scan.getScanId());
        context.append("\nFindings:");
        if (findings.isEmpty()) {
            context.append(" none recorded.");
        } else {
            int includedFindings = Math.min(findings.size(), MAX_FINDINGS);
            for (int i = 0; i < includedFindings; i++) {
                appendFinding(context, findings.get(i));
            }
            if (findings.size() > includedFindings) {
                context.append("\n- ").append(findings.size() - includedFindings)
                        .append(" additional finding(s) omitted.");
            }
        }

        return limit(context.toString());
    }

    private void appendFinding(StringBuilder context, Finding finding) {
        context.append("\n- service=").append(oneLine(finding.getServiceName(), 100))
                .append("; endpoint=").append(oneLine(finding.getListenAddress(), 100))
                .append(':').append(finding.getPort()).append('/').append(oneLine(finding.getProtocol(), 10))
                .append("; severity=").append(finding.getSeverity().toValue())
                .append("; blocked=").append(finding.isBlocked())
                .append("; evidence=").append(oneLine(finding.getEvidence(), MAX_EVIDENCE_LENGTH))
                .append("; availableFixTypes=").append(String.join(", ", finding.getAvailableFixTypes()));
    }

    private String oneLine(String value, int maxLength) {
        String normalized = value.replace('\r', ' ').replace('\n', ' ').trim();
        if (normalized.length() <= maxLength) {
            return normalized;
        }
        return normalized.substring(0, maxLength) + "…";
    }

    private String limit(String context) {
        if (context.length() <= MAX_CONTEXT_LENGTH) {
            return context;
        }
        String suffix = "\n[Additional scan context omitted to fit the AI context limit.]";
        return context.substring(0, MAX_CONTEXT_LENGTH - suffix.length()) + suffix;
    }
}