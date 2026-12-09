package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "result")
public class Result {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "student_id", nullable = false, length = 64)
    private String studentId;

    @Column(name = "final_score", nullable = false)
    private int finalScore = 0;

    @Column(name = "max_score", nullable = false)
    private int maxScore = 4000;

    @Column(nullable = false, length = 50)
    private String status;

    @Column(nullable = false)
    private boolean passed = false;

    @Column(name = "completed_at")
    private LocalDateTime completedAt = LocalDateTime.now();

    public Result() {}

    public Result(String id, String sessionId, String studentId, int finalScore, int maxScore, String status, boolean passed) {
        this.id = id;
        this.sessionId = sessionId;
        this.studentId = studentId;
        this.finalScore = finalScore;
        this.maxScore = maxScore;
        this.status = status;
        this.passed = passed;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public int getFinalScore() { return finalScore; }
    public void setFinalScore(int finalScore) { this.finalScore = finalScore; }
    public int getMaxScore() { return maxScore; }
    public void setMaxScore(int maxScore) { this.maxScore = maxScore; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public boolean isPassed() { return passed; }
    public void setPassed(boolean passed) { this.passed = passed; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }
}
