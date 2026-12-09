package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "execution_log")
public class ExecutionLog {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "user_id", nullable = false, length = 64)
    private String userId;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "level_num", nullable = false)
    private int levelNum;

    @Column(nullable = false, length = 50)
    private String status;

    @Column(columnDefinition = "TEXT")
    private String logs;

    @Column(name = "build_output", columnDefinition = "TEXT")
    private String buildOutput;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public ExecutionLog() {}

    public ExecutionLog(String id, String userId, String sessionId, int levelNum, String status, String logs, String buildOutput) {
        this.id = id;
        this.userId = userId;
        this.sessionId = sessionId;
        this.levelNum = levelNum;
        this.status = status;
        this.logs = logs;
        this.buildOutput = buildOutput;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public int getLevelNum() { return levelNum; }
    public void setLevelNum(int levelNum) { this.levelNum = levelNum; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getLogs() { return logs; }
    public void setLogs(String logs) { this.logs = logs; }
    public String getBuildOutput() { return buildOutput; }
    public void setBuildOutput(String buildOutput) { this.buildOutput = buildOutput; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
