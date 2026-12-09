package com.stackcraft.assessment.model.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "assessment")
public class Assessment {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, unique = true, length = 100)
    private String code;

    @Column(nullable = false)
    private int level;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, length = 100)
    private String type;

    @Column(name = "template_id", length = 100)
    private String templateId;

    @Column(name = "evaluation_strategy", nullable = false, length = 100)
    private String evaluationStrategy;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public Assessment() {}

    public Assessment(String id, String code, int level, String title, String type, String templateId, String evaluationStrategy, String description) {
        this.id = id;
        this.code = code;
        this.level = level;
        this.title = title;
        this.type = type;
        this.templateId = templateId;
        this.evaluationStrategy = evaluationStrategy;
        this.description = description;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public int getLevel() { return level; }
    public void setLevel(int level) { this.level = level; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getTemplateId() { return templateId; }
    public void setTemplateId(String templateId) { this.templateId = templateId; }
    public String getEvaluationStrategy() { return evaluationStrategy; }
    public void setEvaluationStrategy(String evaluationStrategy) { this.evaluationStrategy = evaluationStrategy; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
