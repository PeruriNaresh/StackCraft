package com.stackcraft.assessment.service;

import com.stackcraft.assessment.model.entity.Assessment;
import com.stackcraft.assessment.repository.AssessmentRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

@Service
public class AssessmentCatalogService {

    private final AssessmentRepository assessmentRepository;

    public AssessmentCatalogService(AssessmentRepository assessmentRepository) {
        this.assessmentRepository = assessmentRepository;
    }

    public List<Assessment> getAllAssessments() {
        return assessmentRepository.findAll();
    }

    public List<Assessment> getAssessmentsByLevel(int level) {
        return assessmentRepository.findByLevel(level);
    }

    public Optional<Assessment> getAssessmentByCode(String code) {
        return assessmentRepository.findByCode(code);
    }

    public Assessment saveAssessment(Assessment assessment) {
        return assessmentRepository.save(assessment);
    }
}
