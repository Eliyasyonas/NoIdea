package com.tech.ares.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import software.amazon.awssdk.services.ssm.SsmClient;
import software.amazon.awssdk.services.ssm.model.CreateActivationRequest;
import software.amazon.awssdk.services.ssm.model.DescribeInstanceInformationRequest;
import software.amazon.awssdk.services.ssm.model.GetCommandInvocationRequest;
import software.amazon.awssdk.services.ssm.model.GetCommandInvocationResponse;
import software.amazon.awssdk.services.ssm.model.InstanceInformationStringFilter;
import software.amazon.awssdk.services.ssm.model.InvocationDoesNotExistException;
import software.amazon.awssdk.services.ssm.model.SendCommandResponse;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
public class SsmService {

    private static final Duration ACTIVATION_LIFETIME = Duration.ofHours(24);
    private static final Duration COMMAND_TIMEOUT = Duration.ofMinutes(5);
    private static final long POLL_INTERVAL_MILLIS = 2_000;
    private static final String CHECK_DOCUMENT = "Checker-Check-ImportantServices";
    private static final String FIX_DOCUMENT = "Checker-Fix-BlockPort";
    private static final Set<String> ACTIVE_COMMAND_STATUSES = Set.of("Pending", "InProgress", "Delayed", "Cancelling");

    private final SsmClient ssmClient;
    private final JsonMapper jsonMapper;
    private final String activationRole;
    private final String region;

    public SsmService(
            SsmClient ssmClient,
            JsonMapper jsonMapper,
            @Value("${ares.aws.ssm-activation-role:}") String activationRole,
            @Value("${ares.aws.region:us-east-1}") String region
    ) {
        this.ssmClient = ssmClient;
        this.jsonMapper = jsonMapper;
        this.activationRole = activationRole;
        this.region = region;
    }

    public RegistrationActivation createActivation() {
        if (activationRole.isBlank()) {
            throw new IllegalStateException("Configure ares.aws.ssm-activation-role before registering servers");
        }

        Instant expiresAt = Instant.now().plus(ACTIVATION_LIFETIME);
        var activation = ssmClient.createActivation(CreateActivationRequest.builder()
                .description("Ares server registration")
                .iamRole(activationRole)
                .registrationLimit(1)
                .expirationDate(expiresAt)
                .build());

        String command = """
                set -e
                if ! snap list amazon-ssm-agent >/dev/null 2>&1; then sudo snap install amazon-ssm-agent --classic; fi
                sudo systemctl stop snap.amazon-ssm-agent.amazon-ssm-agent.service
                sudo /snap/amazon-ssm-agent/current/amazon-ssm-agent -register -code %s -id %s -region %s
                sudo systemctl start snap.amazon-ssm-agent.amazon-ssm-agent.service
                """.formatted(
                shellQuote(activation.activationCode()),
                shellQuote(activation.activationId()),
                shellQuote(region)
        );

        return new RegistrationActivation(activation.activationId(), command, expiresAt);
    }

    public Optional<ManagedNode> findOnlineNodeForActivation(String activationId) {
        requireText(activationId, "activationId");

        List<InstanceInformationStringFilter> filters = List.of(
                InstanceInformationStringFilter.builder().key("ActivationIds").values(activationId).build(),
                InstanceInformationStringFilter.builder().key("PingStatus").values("Online").build()
        );
        return ssmClient.describeInstanceInformation(DescribeInstanceInformationRequest.builder()
                        .filters(filters)
                        .build())
                .instanceInformationList()
                .stream()
                .filter(node -> activationId.equals(node.activationId()))
                .filter(node -> "Online".equals(node.pingStatusAsString()))
                .map(node -> new ManagedNode(node.instanceId(), node.pingStatusAsString()))
                .findFirst();
    }

    public String sendImportantServicesCheck(String managedNodeId) {
        return sendFixedDocument(managedNodeId, CHECK_DOCUMENT, Map.of());
    }

    public String sendBlockPortFix(String managedNodeId, int port, String protocol) {
        requireText(managedNodeId, "managedNodeId");
        if (port < 1 || port > 65_535) {
            throw new IllegalArgumentException("port must be between 1 and 65535");
        }

        String normalizedProtocol = protocol == null ? "" : protocol.toLowerCase(Locale.ROOT);
        if (!Set.of("tcp", "udp").contains(normalizedProtocol)) {
            throw new IllegalArgumentException("protocol must be tcp or udp");
        }
        if (port == 443 && normalizedProtocol.equals("tcp")) {
            throw new IllegalArgumentException("Blocking TCP port 443 could cut off the SSM agent connection");
        }

        return sendFixedDocument(managedNodeId, FIX_DOCUMENT, Map.of(
                "port", List.of(Integer.toString(port)),
                "protocol", List.of(normalizedProtocol)
        ));
    }

    public CommandResult waitForCommand(String commandId, String managedNodeId) throws InterruptedException {
        requireText(commandId, "commandId");
        requireText(managedNodeId, "managedNodeId");

        long deadline = System.nanoTime() + COMMAND_TIMEOUT.toNanos();
        while (true) {
            if (System.nanoTime() >= deadline) {
                return timeoutResult();
            }

            try {
                var response = ssmClient.getCommandInvocation(GetCommandInvocationRequest.builder()
                        .commandId(commandId)
                        .instanceId(managedNodeId)
                        .build());
                String status = response.statusAsString();
                if ("Success".equals(status)) {
                    return successfulInvocationResult(status, response);
                }
                if (!ACTIVE_COMMAND_STATUSES.contains(status)) {
                    return new CommandResult(status, response.responseCode(), response.standardOutputContent(),
                            response.standardErrorContent(), null,
                            "SSM command finished with status " + status, false);
                }
            } catch (InvocationDoesNotExistException ignored) {
                // Run Command results can take a short time to become visible after dispatch.
            }

            long remainingNanos = deadline - System.nanoTime();
            if (remainingNanos <= 0) {
                return timeoutResult();
            }
            long sleepMillis = Math.min(POLL_INTERVAL_MILLIS, Math.max(1, Duration.ofNanos(remainingNanos).toMillis()));
            Thread.sleep(sleepMillis);
        }
    }

    private String sendFixedDocument(String managedNodeId, String documentName, Map<String, List<String>> parameters) {
        requireText(managedNodeId, "managedNodeId");
        SendCommandResponse response = ssmClient.sendCommand(request -> request
                .instanceIds(managedNodeId)
                .documentName(documentName)
                .parameters(parameters));
        if (response.command() == null || response.command().commandId() == null) {
            throw new IllegalStateException("SSM did not return a command ID");
        }
        return response.command().commandId();
    }

    private CommandResult successfulInvocationResult(String status, GetCommandInvocationResponse response) {
        String output = response.standardOutputContent();
        String standardError = response.standardErrorContent();
        try {
            if (output == null || output.isBlank()) {
                return new CommandResult(status, response.responseCode(), output, standardError, null,
                        "SSM document returned invalid or truncated JSON", false);
            }
            JsonNode documentOutput = jsonMapper.readTree(output);
            JsonNode schemaVersion = documentOutput == null ? null : documentOutput.get("schemaVersion");
            JsonNode type = documentOutput == null ? null : documentOutput.get("type");
            JsonNode successNode = documentOutput == null ? null : documentOutput.get("success");
            if (documentOutput == null || !documentOutput.isObject()
                    || schemaVersion == null || schemaVersion.isNull()
                    || type == null || !type.isString()
                    || successNode == null || !successNode.isBoolean()
                    || !documentOutput.has("data")
                    || !documentOutput.has("error")) {
                return new CommandResult(status, response.responseCode(), output, standardError, null,
                        "SSM document output did not match the expected JSON envelope", false);
            }

            JsonNode errorNode = documentOutput.get("error");
            String error = errorNode == null || errorNode.isNull() ? null
                    : errorNode.isString() ? errorNode.asString() : errorNode.toString();
            boolean success = successNode.asBoolean();
            if (!success && error == null) {
                error = "SSM document reported failure";
            }
            return new CommandResult(status, response.responseCode(), output, standardError,
                    documentOutput.get("data"), error, success);
        } catch (JacksonException exception) {
            return new CommandResult(status, response.responseCode(), output, standardError, null,
                    "SSM document returned invalid or truncated JSON", false);
        }
    }

    private static CommandResult timeoutResult() {
        return new CommandResult("TimedOut", null, "", "", null,
                "SSM command did not finish before the polling timeout", false);
    }

    private static void requireText(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
    }

    private static String shellQuote(String value) {
        return "'" + value.replace("'", "'\"'\"'") + "'";
    }

    public record RegistrationActivation(String activationId, String command, Instant expiresAt) {
    }

    public record ManagedNode(String instanceId, String pingStatus) {
    }

    public record CommandResult(
            String status,
            Integer responseCode,
            String standardOutput,
            String standardError,
            JsonNode data,
            String error,
            boolean success
    ) {
    }
}