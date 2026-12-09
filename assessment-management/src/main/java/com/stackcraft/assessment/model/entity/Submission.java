package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "submission")
public class Submission {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "student_id", nullable = false, length = 64)
    private String studentId;

    @Column(name = "level_num", nullable = false)
    private int levelNum;

    @Column(name = "submitted_files", columnDefinition = "JSONB")
    private String submittedFilesJson;

    @Column(nullable = false)
    private int score = 0;

    @Column(nullable = false, length = 50)
    private String status;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt = LocalDateTime.now();

    public Submission() {}

    public Submission(String id, String sessionId, String studentId, int levelNum, int score, String status) {
        this.id = id;
        this.sessionId = sessionId;
        this.studentId = studentId;
        this.levelNum = levelNum;
        this.score = score;
        this.status = status;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public int getLevelNum() { return levelNum; }
    public void setLevelNum(int levelNum) { this.levelNum = levelNum; }
    public String getSubmittedFilesJson() { return submittedFilesJson; }
    public void setSubmittedFilesJson(String submittedFilesJson) { this.submittedFilesJson = submittedFilesJson; }
    public int getScore() { return score; }
    public void setScore(int score) { this.score = score; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }
}
