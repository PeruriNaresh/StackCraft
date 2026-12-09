package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.ExecutionLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface ExecutionLogRepository extends JpaRepository<ExecutionLog, String> {
    List<ExecutionLog> findBySessionId(String sessionId);
    List<ExecutionLog> findByUserId(String userId);
}
