package com.tech.ares.aws;

import com.tech.ares.aws.command.SsmCommandService;
import com.tech.ares.aws.exception.AwsSsmException;
import com.tech.ares.service.SsmService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.ssm.SsmClient;
import software.amazon.awssdk.services.ssm.model.CreateActivationRequest;
import software.amazon.awssdk.services.ssm.model.DescribeInstanceInformationRequest;
import software.amazon.awssdk.services.ssm.model.InstanceInformationStringFilter;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Service
public class AwsSsmService implements SsmService {

    private static final Duration ACTIVATION_LIFETIME = Duration.ofHours(24);

    private final SsmClient ssmClient;
    private final String activationRole;
    private final String region;
    private final SsmCommandService commandService;

    public AwsSsmService(
            SsmClient ssmClient,
            @Value("${ares.aws.ssm-activation-role:}") String activationRole,
            @Value("${ares.aws.region:us-east-1}") String region,
            SsmCommandService commandService
    ) {
        this.ssmClient = ssmClient;
        this.activationRole = activationRole;
        this.region = region;
        this.commandService = commandService;
    }

    @Override
    public RegistrationActivation createActivation() {
        if (activationRole.isBlank()) {
            throw new IllegalStateException("Configure ares.aws.ssm-activation-role before registering servers");
        }

        Instant expiresAt = Instant.now().plus(ACTIVATION_LIFETIME);
        var activation = createSsmActivation(expiresAt);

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

    @Override
    public Optional<ManagedNode> findOnlineNodeForActivation(String activationId) {
        requireText(activationId, "activationId");

        List<InstanceInformationStringFilter> filters = List.of(
                InstanceInformationStringFilter.builder().key("ActivationIds").values(activationId).build(),
                InstanceInformationStringFilter.builder().key("PingStatus").values("Online").build()
        );
        try {
            return ssmClient.describeInstanceInformation(DescribeInstanceInformationRequest.builder()
                            .filters(filters)
                            .build())
                    .instanceInformationList()
                    .stream()
                    .filter(node -> activationId.equals(node.activationId()))
                    .filter(node -> "Online".equals(node.pingStatusAsString()))
                    .map(node -> new ManagedNode(node.instanceId(), node.pingStatusAsString()))
                    .findFirst();
        } catch (SdkException exception) {
            throw new AwsSsmException("describeInstanceInformation", exception);
        }
    }

    @Override
    public String sendImportantServicesCheck(String managedNodeId) {
        return commandService.sendImportantServicesCheck(managedNodeId);
    }

    @Override
    public String sendBlockPortFix(String managedNodeId, int port, String protocol) {
        return commandService.sendBlockPortFix(managedNodeId, port, protocol);
    }

    @Override
    public CommandResult waitForCommand(String commandId, String managedNodeId) throws InterruptedException {
        return commandService.waitForCommand(commandId, managedNodeId);
    }

    private software.amazon.awssdk.services.ssm.model.CreateActivationResponse createSsmActivation(Instant expiresAt) {
        try {
            return ssmClient.createActivation(CreateActivationRequest.builder()
                    .description("Ares server registration")
                    .iamRole(activationRole)
                    .registrationLimit(1)
                    .expirationDate(expiresAt)
                    .build());
        } catch (SdkException exception) {
            throw new AwsSsmException("createActivation", exception);
        }
    }

    private static void requireText(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
    }

    private static String shellQuote(String value) {
        return "'" + value.replace("'", "'\"'\"'") + "'";
    }
}