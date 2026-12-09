package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.Assessment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface AssessmentRepository extends JpaRepository<Assessment, String> {
    Optional<Assessment> findByCode(String code);
    List<Assessment> findByLevel(int level);
    List<Assessment> findByType(String type);
}
