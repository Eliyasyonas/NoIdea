package com.tech.ares.fix;

import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Server;
import com.tech.ares.service.SsmService;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.Set;

@Component
public class BlockPortFix implements FixOperation {

    public static final String FIX_TYPE = "network.block-port";

    private static final Set<String> SUPPORTED_PROTOCOLS = Set.of("tcp", "udp");

    private final SsmService ssmService;

    public BlockPortFix(SsmService ssmService) {
        this.ssmService = ssmService;
    }

    @Override
    public String fixType() {
        return FIX_TYPE;
    }

    @Override
    public void execute(Server server, Finding finding) throws InterruptedException {
        if (!finding.getAvailableFixTypes().contains(FIX_TYPE) || finding.isBlocked()) {
            throw new IllegalArgumentException("This finding is not eligible for the block-port fix");
        }
        if (finding.getPort() < 1 || finding.getPort() > 65_535) {
            throw new IllegalArgumentException("Port must be between 1 and 65535");
        }

        String protocol = finding.getProtocol() == null
                ? ""
                : finding.getProtocol().toLowerCase(Locale.ROOT);
        if (!SUPPORTED_PROTOCOLS.contains(protocol)) {
            throw new IllegalArgumentException("Protocol must be tcp or udp");
        }
        if (finding.getPort() == 443 && protocol.equals("tcp")) {
            throw new IllegalArgumentException("Blocking TCP port 443 could cut off the SSM agent connection");
        }
        if (server.getManagedNodeId() == null || server.getManagedNodeId().isBlank()) {
            throw new IllegalStateException("Server is not online in Systems Manager");
        }

        String commandId = ssmService.sendBlockPortFix(server.getManagedNodeId(), finding.getPort(), protocol);
        SsmService.CommandResult result = ssmService.waitForCommand(commandId, server.getManagedNodeId());
        if (!result.success()) {
            throw new IllegalStateException(result.error() == null ? "SSM block-port fix failed" : result.error());
        }
        if (!FIX_TYPE.equals(result.type())) {
            throw new IllegalStateException("SSM returned output for an unexpected fix type");
        }
    }
}