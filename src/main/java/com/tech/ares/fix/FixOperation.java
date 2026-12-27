package com.tech.ares.fix;

import com.tech.ares.entity.Finding;
import com.tech.ares.entity.Server;

public interface FixOperation {

    String fixType();

    void execute(Server server, Finding finding) throws InterruptedException;
}