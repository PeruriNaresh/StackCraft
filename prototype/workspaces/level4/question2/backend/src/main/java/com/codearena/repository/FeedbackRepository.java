package com.codearena.repository;

import com.codearena.entity.CustomerFeedback;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

// TODO: Spring Data JPA repository with aggregation query methods
@Repository
public interface FeedbackRepository extends JpaRepository<CustomerFeedback, Long> {
    long countByRatingLessThan(int threshold);
    Double findAverageRating();
}