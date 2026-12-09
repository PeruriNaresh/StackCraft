package com.codearena.entity;

import java.time.LocalDateTime;

// TODO: Annotate with @Entity and @Table(name = "course_enrollments")
public class CourseEnrollment {
    // TODO: Define @Id @GeneratedValue private Long id;
    private Long id;
    private String studentId;
    private String courseCode;
    private LocalDateTime enrolledAt;
    private String status;

    public CourseEnrollment() {}
    public CourseEnrollment(String studentId, String courseCode, String status) {
        this.studentId = studentId;
        this.courseCode = courseCode;
        this.status = status;
        this.enrolledAt = LocalDateTime.now();
    }
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getCourseCode() { return courseCode; }
    public void setCourseCode(String courseCode) { this.courseCode = courseCode; }
    public LocalDateTime getEnrolledAt() { return enrolledAt; }
    public void setEnrolledAt(LocalDateTime enrolledAt) { this.enrolledAt = enrolledAt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}