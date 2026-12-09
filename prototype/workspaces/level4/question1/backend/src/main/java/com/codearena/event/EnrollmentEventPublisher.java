package com.codearena.event;

import org.springframework.stereotype.Component;

// TODO: Event publisher notifying audit listener of new enrollments
@Component
public class EnrollmentEventPublisher {
    public record EnrollmentConfirmedEvent(String studentId, String courseCode, Long enrollmentId) {}

    public void publishEnrollmentEvent(EnrollmentConfirmedEvent event) {
        // TODO: Dispatch application event or message broker notification
    }
}