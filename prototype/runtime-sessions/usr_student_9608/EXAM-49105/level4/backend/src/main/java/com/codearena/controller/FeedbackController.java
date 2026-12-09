package com.codearena.controller;

import com.codearena.service.FeedbackProcessingService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

record FeedbackRequest(int rating, String comment) {}
record FeedbackResult(Long id, boolean positiveSentiment, String message) {}

@RestController
@RequestMapping("/api/feedback")
@CrossOrigin(origins = "http://localhost:4200")
public class FeedbackController {
    private final FeedbackProcessingService feedbackService;

    public FeedbackController(FeedbackProcessingService feedbackService) {
        this.feedbackService = feedbackService;
    }

    @PostMapping
    public ResponseEntity<FeedbackResult> submitFeedback(@RequestBody FeedbackRequest request) {
        // TODO: Candidate must map HTTP status CREATED / BAD_REQUEST
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}