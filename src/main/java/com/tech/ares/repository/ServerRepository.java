package com.tech.ares.repository;

import com.tech.ares.entity.Server;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ServerRepository extends JpaRepository<Server, UUID> {

    List<Server> findAllByServerIdIn(Collection<UUID> serverIds);
}