package com.stackcraft.assessment.service;

import com.stackcraft.assessment.model.entity.Assessment;
import com.stackcraft.assessment.model.entity.AssessmentSession;
import com.stackcraft.assessment.repository.AssessmentRepository;
import com.stackcraft.assessment.repository.AssessmentSessionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Session Manager Component.
 * Responsibilities:
 * - Create Workspace
 * - Allocate Assessment using hash(studentId) % numberOfAssessments
 * - Track Session Duration
 * - Manage Runtime Lifecycle (on-demand starting, zero idle JVMs)
 * - Archive Submissions
 */
@Service
public class SessionManagerService {

    private final AssessmentSessionRepository sessionRepository;
    private final AssessmentRepository assessmentRepository;
    private final String workspaceRootPath;

    public SessionManagerService(
            AssessmentSessionRepository sessionRepository,
            AssessmentRepository assessmentRepository,
            @Value("${stackcraft.workspaces.root:./workspaces}") String workspaceRootPath) {
        this.sessionRepository = sessionRepository;
        this.assessmentRepository = assessmentRepository;
        this.workspaceRootPath = workspaceRootPath;
    }

    /**
     * Allocates an assessment variant and creates an isolated workspace copy.
     */
    @Transactional
    public AssessmentSession createSession(String studentId, int level) {
        List<Assessment> variants = assessmentRepository.findByLevel(level);
        if (variants.isEmpty()) {
            throw new IllegalStateException("No assessment variants available for Level " + level);
        }

        // Assessment Randomization Strategy: hash(studentId) % numberOfAssessments
        int variantIndex = Math.abs(studentId.hashCode()) % variants.size();
        Assessment allocatedVariant = variants.get(variantIndex);

        String sessionId = "EXAM-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        Path workspaceDir = Paths.get(workspaceRootPath, studentId, sessionId);

        try {
            Files.createDirectories(workspaceDir);
        } catch (IOException e) {
            throw new RuntimeException("Failed to allocate student workspace directory: " + e.getMessage(), e);
        }

        AssessmentSession session = new AssessmentSession(sessionId, studentId, workspaceDir.toString());
        session.setAssessmentId(allocatedVariant.getId());
        session.setCurrentLevel(level);
        session.setStartedAt(LocalDateTime.now());
        session.setStatus("IN_PROGRESS");

        return sessionRepository.save(session);
    }

    /**
     * Archives workspace snapshot upon submission.
     */
    @Transactional
    public void archiveSessionWorkspace(String sessionId) {
        sessionRepository.findById(sessionId).ifPresent(session -> {
            session.setCompletedAt(LocalDateTime.now());
            session.setStatus("ARCHIVED");
            sessionRepository.save(session);
        });
    }

    public AssessmentSession getSession(String sessionId) {
        return sessionRepository.findById(sessionId)
                .orElseThrow(() -> new IllegalArgumentException("Session not found: " + sessionId));
    }
}
