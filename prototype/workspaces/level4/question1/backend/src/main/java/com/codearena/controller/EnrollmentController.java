package com.codearena.controller;

import com.codearena.service.EnrollmentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

record EnrollmentRequest(String studentId, String courseCode) {}
record EnrollmentResponse(Long enrollmentId, String status, String message, int remainingSeats) {}

@RestController
@RequestMapping("/api/enrollments")
@CrossOrigin(origins = "http://localhost:4200")
public class EnrollmentController {
    private final EnrollmentService enrollmentService;

    public EnrollmentController(EnrollmentService enrollmentService) {
        this.enrollmentService = enrollmentService;
    }

    @PostMapping
    public ResponseEntity<EnrollmentResponse> enroll(@RequestBody EnrollmentRequest request) {
        // TODO: Candidate must map HTTP status CREATED / CONFLICT
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}