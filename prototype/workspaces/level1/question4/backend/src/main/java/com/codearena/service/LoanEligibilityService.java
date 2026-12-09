package com.codearena.service;

import org.springframework.stereotype.Service;

@Service
public class LoanEligibilityService {

    public record EligibilityResult(boolean approved, double maxApprovedAmount, String reason) {}

    /**
     * Requirement:
     * 1. If creditScore < 650, return EligibilityResult(false, 0.0, "Credit score below minimum threshold (650)")
     * 2. If annualIncome <= 0 or existingDebt > annualIncome * 0.40, return EligibilityResult(false, 0.0, "Debt-to-income ratio exceeds 40%")
     * 3. Otherwise, return EligibilityResult(true, annualIncome * 4.0, "Approved")
     */
    public EligibilityResult evaluate(int creditScore, double annualIncome, double existingDebt) {
        // TODO: Candidate must implement this service method
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}