package com.stackcraft.assessment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

/**
 * Spring Boot Enterprise Skill Assessment Platform Core Service.
 * Manages assessment catalog, variant assignment, student workspaces,
 * on-demand Docker/JVM execution engine, log streaming, and evaluation strategies.
 */
@SpringBootApplication
@EnableAsync
public class AssessmentManagementApplication {

    public static void main(String[] args) {
        SpringApplication.run(AssessmentManagementApplication.class, args);
    }
}
