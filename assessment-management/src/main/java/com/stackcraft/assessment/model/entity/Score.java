package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "score")
public class Score {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "student_id", nullable = false, length = 64)
    private String studentId;

    @Column(name = "session_id", nullable = false, length = 64)
    private String sessionId;

    @Column(name = "level_num", nullable = false)
    private int levelNum;

    @Column(name = "raw_score")
    private int rawScore = 0;

    private int penalty = 0;

    @Column(name = "final_score")
    private int finalScore = 0;

    @Column(name = "awarded_at")
    private LocalDateTime awardedAt = LocalDateTime.now();

    public Score() {}

    public Score(String id, String studentId, String sessionId, int levelNum, int rawScore, int penalty, int finalScore) {
        this.id = id;
        this.studentId = studentId;
        this.sessionId = sessionId;
        this.levelNum = levelNum;
        this.rawScore = rawScore;
        this.penalty = penalty;
        this.finalScore = finalScore;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public int getLevelNum() { return levelNum; }
    public void setLevelNum(int levelNum) { this.levelNum = levelNum; }
    public int getRawScore() { return rawScore; }
    public void setRawScore(int rawScore) { this.rawScore = rawScore; }
    public int getPenalty() { return penalty; }
    public void setPenalty(int penalty) { this.penalty = penalty; }
    public int getFinalScore() { return finalScore; }
    public void setFinalScore(int finalScore) { this.finalScore = finalScore; }
    public LocalDateTime getAwardedAt() { return awardedAt; }
    public void setAwardedAt(LocalDateTime awardedAt) { this.awardedAt = awardedAt; }
}
