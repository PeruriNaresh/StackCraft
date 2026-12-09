package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.Submission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface SubmissionRepository extends JpaRepository<Submission, String> {
    List<Submission> findBySessionId(String sessionId);
    List<Submission> findByStudentId(String studentId);
}
