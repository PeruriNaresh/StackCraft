package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "assessment_session")
public class AssessmentSession {

    @Id
    @Column(name = "session_id", length = 64)
    private String sessionId;

    @Column(name = "student_id", nullable = false, length = 64)
    private String studentId;

    @Column(name = "assessment_id", length = 64)
    private String assessmentId;

    @Column(name = "workspace_path", length = 500)
    private String workspacePath;

    @Column(name = "started_at")
    private LocalDateTime startedAt = LocalDateTime.now();

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(length = 50)
    private String status = "IN_PROGRESS";

    @Column(name = "current_level")
    private int currentLevel = 1;

    @Column(name = "total_score")
    private int totalScore = 0;

    @Column(name = "max_score")
    private int maxScore = 4000;

    public AssessmentSession() {}

    public AssessmentSession(String sessionId, String studentId, String workspacePath) {
        this.sessionId = sessionId;
        this.studentId = studentId;
        this.workspacePath = workspacePath;
    }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getAssessmentId() { return assessmentId; }
    public void setAssessmentId(String assessmentId) { this.assessmentId = assessmentId; }
    public String getWorkspacePath() { return workspacePath; }
    public void setWorkspacePath(String workspacePath) { this.workspacePath = workspacePath; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public void setStartedAt(LocalDateTime startedAt) { this.startedAt = startedAt; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getCurrentLevel() { return currentLevel; }
    public void setCurrentLevel(int currentLevel) { this.currentLevel = currentLevel; }
    public int getTotalScore() { return totalScore; }
    public void setTotalScore(int totalScore) { this.totalScore = totalScore; }
    public int getMaxScore() { return maxScore; }
    public void setMaxScore(int maxScore) { this.maxScore = maxScore; }
}
