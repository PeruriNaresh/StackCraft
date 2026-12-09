package com.codearena.entity;

import java.time.LocalDateTime;

// TODO: Annotate @Entity and @Table(name = "expense_claims")
public class ExpenseClaimEntity {
    private Long id;
    private String description;
    private double amount;
    private String approvalStatus;
    private LocalDateTime submittedAt;

    public ExpenseClaimEntity() {}
    public ExpenseClaimEntity(String description, double amount, String approvalStatus) {
        this.description = description;
        this.amount = amount;
        this.approvalStatus = approvalStatus;
        this.submittedAt = LocalDateTime.now();
    }
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }
    public String getApprovalStatus() { return approvalStatus; }
    public void setApprovalStatus(String approvalStatus) { this.approvalStatus = approvalStatus; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }
}