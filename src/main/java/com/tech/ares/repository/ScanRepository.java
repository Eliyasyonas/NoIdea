package com.tech.ares.repository;

import com.tech.ares.entity.Scan;
import com.tech.ares.enums.ScanStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface ScanRepository extends JpaRepository<Scan, UUID> {

    boolean existsByServerIdAndStatusIn(UUID serverId, Collection<ScanStatus> statuses);

    Optional<Scan> findFirstByServerIdAndStatusInOrderByFinishedAtDesc(
            UUID serverId, Collection<ScanStatus> statuses);
}