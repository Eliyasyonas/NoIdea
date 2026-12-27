package com.tech.ares.repository;

import com.tech.ares.entity.Fix;
import com.tech.ares.enums.FixStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.UUID;

public interface FixRepository extends JpaRepository<Fix, UUID> {

    boolean existsByServerIdAndStatusIn(UUID serverId, Collection<FixStatus> statuses);
}