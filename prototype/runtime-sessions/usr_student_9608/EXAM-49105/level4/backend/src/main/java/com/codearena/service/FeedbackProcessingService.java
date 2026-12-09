package com.codearena.service;

import com.codearena.entity.CustomerFeedback;
import com.codearena.repository.FeedbackRepository;
import com.codearena.event.FeedbackTelemetryPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class FeedbackProcessingService {
    private final FeedbackRepository repository;
    private final FeedbackTelemetryPublisher telemetryPublisher;

    public FeedbackProcessingService(FeedbackRepository repository, FeedbackTelemetryPublisher telemetryPublisher) {
        this.repository = repository;
        this.telemetryPublisher = telemetryPublisher;
    }

    public record FeedbackResult(Long id, boolean positiveSentiment, String message) {}

    public FeedbackResult processFeedback(int rating, String comment) {
        // TODO: Candidate must validate rating (1-5), comment length (>=10), save, and publish low rating alert
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}