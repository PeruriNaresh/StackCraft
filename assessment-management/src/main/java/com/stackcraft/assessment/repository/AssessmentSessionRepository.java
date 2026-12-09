package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.AssessmentSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface AssessmentSessionRepository extends JpaRepository<AssessmentSession, String> {
    List<AssessmentSession> findByStudentId(String studentId);
    List<AssessmentSession> findByStatus(String status);
}
