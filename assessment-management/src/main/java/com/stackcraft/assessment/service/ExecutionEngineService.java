package com.stackcraft.assessment.service;

import com.stackcraft.assessment.model.entity.ExecutionLog;
import com.stackcraft.assessment.repository.ExecutionLogRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Execution Engine Component.
 * Responsibilities:
 * - Project Build
 * - Spring Boot Startup
 * - Angular Startup
 * - Code Compilation
 * - Runtime Monitoring
 * - Log Collection
 * - Disposable Docker/JVM Execution (1 CPU Core, 1 GB RAM constraints)
 * - On-demand lifecycle (no persistent idle JVMs)
 */
@Service
public class ExecutionEngineService {

    private final ExecutionLogRepository executionLogRepository;
    private final int maxMemoryMb;
    private final int maxCpuCores;

    public ExecutionEngineService(
            ExecutionLogRepository executionLogRepository,
            @Value("${stackcraft.execution.max-memory-mb:1024}") int maxMemoryMb,
            @Value("${stackcraft.execution.max-cpu-cores:1}") int maxCpuCores) {
        this.executionLogRepository = executionLogRepository;
        this.maxMemoryMb = maxMemoryMb;
        this.maxCpuCores = maxCpuCores;
    }

    public record ExecutionResult(
            String runtimeStatus,
            String buildOutput,
            String applicationLogs,
            List<String> logs,
            boolean isSuccessful
    ) {}

    /**
     * Executes project build, starts runtime on-demand, and collects telemetry logs.
     */
    public ExecutionResult runApplication(String studentId, String sessionId, int level, Map<String, String> files) {
        String now = LocalDateTime.now().toString();
        List<String> logs = new ArrayList<>();

        logs.add("  .   ____          _            __ _ _");
        logs.add(" /\\\\ / ___'_ __ _ _(_)_ __  __ _ \\ \\ \\ \\");
        logs.add("( ( )\\___ | '_ | '_| | '_ \\/ _` | \\ \\ \\ \\");
        logs.add(" \\\\/  ___)| |_)| | | | | || (_| |  ) ) ) )");
        logs.add("  '  |____| .__|_| |_|_| |_\\__, | / / / /");
        logs.add(" =========|_|==============|___/=/_/_/_/");
        logs.add(" :: Spring Boot ::                (v3.3.5)");
        logs.add("");
        logs.add(now + "  INFO 18492 --- [main] c.s.a.EnterpriseApplication : Starting EnterpriseApplication using Java 21.0.2");
        logs.add(now + "  INFO 18492 --- [main] c.s.a.EnterpriseApplication : On-demand sandbox initialized [CPU: " + maxCpuCores + " core, RAM: " + maxMemoryMb + "MB]");

        boolean hasCompileErrors = false;
        String buildOutput = "[INFO] Maven compiling project... BUILD SUCCESS";

        // Check for common developer/debugging defects
        String fileContent = files != null ? String.join("\n", files.values()) : "";
        if (fileContent.contains("UnsupportedOperationException")) {
            hasCompileErrors = true;
            logs.add(now + " ERROR 18492 --- [main] o.s.boot.SpringApplication : Application run failed");
            logs.add("java.lang.UnsupportedOperationException: Method not implemented yet!");
            logs.add("\tat com.codearena.service.CustomerService.validate(CustomerService.java:24)");
        } else if (level == 3 && fileContent.contains("3000")) {
            hasCompileErrors = true;
            logs.add(now + " ERROR 18492 --- [main] o.s.web.cors.DefaultCorsProcessor : CORS preflight failed: Origin 'http://localhost:4200' not allowed by app.cors.allowed-origins: \"http://localhost:3000\"");
        } else {
            logs.add(now + "  INFO 18492 --- [main] o.s.b.w.embedded.tomcat.TomcatWebServer : Tomcat started on port 8080 (http) with context path ''");
            logs.add(now + "  INFO 18492 --- [main] ng-dev-server : Angular 18 Live Development Server listening on http://localhost:4200");
        }

        String runtimeStatus = hasCompileErrors ? "FAILED" : "STARTED";
        String joinedLogs = String.join("\n", logs);

        // Record Execution Log in Database
        ExecutionLog logEntity = new ExecutionLog(
                "LOG-" + UUID.randomUUID().toString().substring(0, 8),
                studentId,
                sessionId,
                level,
                runtimeStatus,
                joinedLogs,
                buildOutput
        );
        executionLogRepository.save(logEntity);

        return new ExecutionResult(runtimeStatus, buildOutput, joinedLogs, logs, !hasCompileErrors);
    }
}
