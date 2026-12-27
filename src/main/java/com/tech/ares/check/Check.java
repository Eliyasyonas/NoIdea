package com.tech.ares.check;

import com.tech.ares.entity.Server;
import com.tech.ares.enums.Severity;

import java.util.List;

public interface Check {

    String checkType();

    List<FindingData> execute(Server server) throws InterruptedException;

    record FindingData(
            String serviceName,
            int port,
            String protocol,
            String listenAddress,
            boolean blocked,
            Severity severity,
            String evidence,
            List<String> availableFixTypes
    ) {
        public FindingData {
            availableFixTypes = List.copyOf(availableFixTypes);
        }
    }
}