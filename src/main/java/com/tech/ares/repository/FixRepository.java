package com.tech.ares.repository;

import com.tech.ares.entity.Fix;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface FixRepository extends JpaRepository<Fix, UUID> {
}