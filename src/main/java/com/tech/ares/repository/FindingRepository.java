package com.tech.ares.repository;

import com.tech.ares.entity.Finding;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface FindingRepository extends JpaRepository<Finding, UUID> {

    List<Finding> findAllByCheckResultIdInOrderByServiceNameAsc(Collection<UUID> checkResultIds);

    List<Finding> findAllByServerIdAndScanIdOrderByServiceNameAsc(UUID serverId, UUID scanId);
}