package com.codearena.service;

import com.codearena.entity.ExpenseClaimEntity;
import com.codearena.repository.ExpenseRepository;
import com.codearena.event.ExpenseAuditPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ExpenseApprovalService {
    private final ExpenseRepository repository;
    private final ExpenseAuditPublisher auditPublisher;

    public ExpenseApprovalService(ExpenseRepository repository, ExpenseAuditPublisher auditPublisher) {
        this.repository = repository;
        this.auditPublisher = auditPublisher;
    }

    public record ClaimResult(Long claimId, String approvalStatus, String message) {}

    public ClaimResult processExpenseClaim(String description, double amount) {
        // TODO: Candidate must validate amount (> 0), evaluate threshold ($5000), save, and publish manager approval
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}