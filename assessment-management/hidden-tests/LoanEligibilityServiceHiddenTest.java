package com.codearena.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class LoanEligibilityServiceHiddenTest {

    private final LoanEligibilityService service = new LoanEligibilityService();

    @Test
    void rejectsLowCreditScoreBelow650() {
        LoanEligibilityService.EligibilityResult res = service.evaluate(600, 80000.0, 15000.0);
        assertNotNull(res);
        assertFalse(res.approved(), "Credit score below 650 must be rejected");
    }

    @Test
    void rejectsExcessiveDebtToIncomeRatio() {
        LoanEligibilityService.EligibilityResult res = service.evaluate(720, 50000.0, 25000.0);
        assertNotNull(res);
        assertFalse(res.approved(), "Debt ratio > 40% of annual income must be rejected");
    }

    @Test
    void approvesQualifiedApplicantWithCalculatedMaxLoan() {
        LoanEligibilityService.EligibilityResult res = service.evaluate(750, 100000.0, 20000.0);
        assertNotNull(res);
        assertTrue(res.approved(), "Applicant with score >= 650 and DTI <= 40% must be approved");
        assertTrue(res.maxApprovedAmount() >= 300000.0, "Approved amount should reflect income multiple");
    }
}
