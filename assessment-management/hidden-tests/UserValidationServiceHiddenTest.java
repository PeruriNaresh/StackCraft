package com.codearena.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UserValidationServiceHiddenTest {

    private final UserValidationService service = new UserValidationService();

    @Test
    void rejectsInvalidEmailWithoutAtSymbol() {
        UserValidationService.ValidationResult res = service.validateUser("invalid-email", 25, "Pass1234");
        assertNotNull(res, "ValidationResult must not be null");
        assertFalse(res.isValid(), "Email without '@' must be rejected");
        assertTrue(res.message() != null && res.message().toLowerCase().contains("email"),
                "Error message must mention email");
    }

    @Test
    void rejectsUnderageUserBelow18() {
        UserValidationService.ValidationResult res = service.validateUser("user@stackcraft.io", 16, "Pass1234");
        assertNotNull(res, "ValidationResult must not be null");
        assertFalse(res.isValid(), "Age < 18 must be rejected");
        assertTrue(res.message() != null && (res.message().contains("18") || res.message().toLowerCase().contains("age")),
                "Error message must mention age >= 18 constraint");
    }

    @Test
    void rejectsWeakPasswordAndAcceptsValidUser() {
        UserValidationService.ValidationResult weak = service.validateUser("user@stackcraft.io", 22, "short");
        assertNotNull(weak);
        assertFalse(weak.isValid(), "Short password without digits must be rejected");

        UserValidationService.ValidationResult valid = service.validateUser("user@stackcraft.io", 24, "StrongPass9");
        assertNotNull(valid);
        assertTrue(valid.isValid(), "Valid user inputs must pass validation");
    }
}
