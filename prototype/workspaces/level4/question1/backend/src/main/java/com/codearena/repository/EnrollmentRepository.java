package com.codearena.repository;

import com.codearena.entity.CourseEnrollment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

// TODO: Define Spring Data JPA repository with custom query contracts
@Repository
public interface EnrollmentRepository extends JpaRepository<CourseEnrollment, Long> {
    long countByCourseCode(String courseCode);
    boolean existsByStudentIdAndCourseCode(String studentId, String courseCode);
}