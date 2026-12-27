package com.tech.ares.repository;

import com.tech.ares.entity.CheckResult;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CheckResultRepository extends JpaRepository<CheckResult, UUID> {

    List<CheckResult> findAllByScanIdOrderByCheckTypeAsc(UUID scanId);
}