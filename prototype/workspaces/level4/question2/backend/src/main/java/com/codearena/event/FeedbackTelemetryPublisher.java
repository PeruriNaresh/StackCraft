package com.codearena.event;

import org.springframework.stereotype.Component;

// TODO: Dispatches telemetry alerts when rating < 3
@Component
public class FeedbackTelemetryPublisher {
    public record LowRatingAlertEvent(Long feedbackId, int rating, String comment) {}

    public void publishLowRatingAlert(LowRatingAlertEvent event) {
        // TODO: Dispatch telemetry notification
    }
}