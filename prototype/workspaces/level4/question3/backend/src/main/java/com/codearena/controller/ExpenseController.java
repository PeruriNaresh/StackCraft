package com.codearena.controller;

import com.codearena.service.ExpenseApprovalService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

record ExpenseClaim(String description, double amount) {}
record ClaimStatus(Long claimId, String approvalStatus, String message) {}

@RestController
@RequestMapping("/api/expenses")
@CrossOrigin(origins = "http://localhost:4200")
public class ExpenseController {
    private final ExpenseApprovalService expenseService;

    public ExpenseController(ExpenseApprovalService expenseService) {
        this.expenseService = expenseService;
    }

    @PostMapping("/submit")
    public ResponseEntity<ClaimStatus> submitClaim(@RequestBody ExpenseClaim claim) {
        // TODO: Candidate must map HTTP status CREATED / BAD_REQUEST
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}