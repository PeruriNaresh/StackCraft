package com.stackcraft.assessment.repository;

import com.stackcraft.assessment.model.entity.Score;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface ScoreRepository extends JpaRepository<Score, String> {
    List<Score> findBySessionId(String sessionId);
    List<Score> findByStudentId(String studentId);
}
