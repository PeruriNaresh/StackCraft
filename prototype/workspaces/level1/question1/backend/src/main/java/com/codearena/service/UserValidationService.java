package com.codearena.service;

import org.springframework.stereotype.Service;

@Service
public class UserValidationService {

    public record ValidationResult(boolean isValid, String message) {}

    /**
     * Requirement:
     * 1. If email is null or doesn't contain '@', return ValidationResult(false, "Invalid email format")
     * 2. If age < 18, return ValidationResult(false, "User must be at least 18 years old")
     * 3. If password is null or length < 8 or does not contain any digit (0-9), return ValidationResult(false, "Password must be at least 8 characters and contain a number")
     * 4. Otherwise, return ValidationResult(true, "Validation passed")
     */
    public ValidationResult validateUser(String email, int age, String password) {
        // TODO: Candidate must implement this service method
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}