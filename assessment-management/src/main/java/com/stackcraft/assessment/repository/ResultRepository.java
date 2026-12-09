package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.Result;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface ResultRepository extends JpaRepository<Result, String> {
    Optional<Result> findBySessionId(String sessionId);
    List<Result> findByStudentId(String studentId);
}
