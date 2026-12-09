package com.codearena.event;

import org.springframework.stereotype.Component;

// TODO: Dispatches compliance audit notifications for escalated claims
@Component
public class ExpenseAuditPublisher {
    public record ManagerApprovalRequiredEvent(Long claimId, double amount, String description) {}

    public void publishManagerApprovalRequest(ManagerApprovalRequiredEvent event) {
        // TODO: Dispatch notification to managerial workflow queue
    }
}