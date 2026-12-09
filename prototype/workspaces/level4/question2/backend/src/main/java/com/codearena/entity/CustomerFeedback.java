package com.codearena.entity;

import java.time.LocalDateTime;

// TODO: Annotate @Entity and @Table(name = "customer_feedback")
public class CustomerFeedback {
    private Long id;
    private int rating;
    private String comment;
    private String sentimentCategory;
    private LocalDateTime submittedAt;

    public CustomerFeedback() {}
    public CustomerFeedback(int rating, String comment, String sentimentCategory) {
        this.rating = rating;
        this.comment = comment;
        this.sentimentCategory = sentimentCategory;
        this.submittedAt = LocalDateTime.now();
    }
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public int getRating() { return rating; }
    public void setRating(int rating) { this.rating = rating; }
    public String getComment() { return comment; }
    public void setComment(String comment) { this.comment = comment; }
    public String getSentimentCategory() { return sentimentCategory; }
    public void setSentimentCategory(String sentimentCategory) { this.sentimentCategory = sentimentCategory; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }
}