package com.codearena.service;

import com.codearena.entity.CourseEnrollment;
import com.codearena.repository.EnrollmentRepository;
import com.codearena.event.EnrollmentEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class EnrollmentService {
    private final EnrollmentRepository repository;
    private final EnrollmentEventPublisher eventPublisher;

    public EnrollmentService(EnrollmentRepository repository, EnrollmentEventPublisher eventPublisher) {
        this.repository = repository;
        this.eventPublisher = eventPublisher;
    }

    public record EnrollmentResult(Long id, String status, String message, int remainingSeats) {}

    public EnrollmentResult enrollStudent(String studentId, String courseCode) {
        // TODO: Candidate must implement capacity lock (<= 30), duplicate check, save, and publish
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}