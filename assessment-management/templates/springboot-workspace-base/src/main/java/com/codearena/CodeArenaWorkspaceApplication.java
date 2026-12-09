package com.codearena;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.time.Instant;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@SpringBootApplication
public class CodeArenaWorkspaceApplication {

    public static void main(String[] args) {
        SpringApplication.run(CodeArenaWorkspaceApplication.class, args);
    }

    @Bean
    public WebMvcConfigurer corsConfigurer(
            @Value("${app.cors.allowed-origins:http://localhost:4200}") String allowedOrigins
    ) {
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**")
                        .allowedOrigins(allowedOrigins.split(","))
                        .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                        .allowedHeaders("*");
            }
        };
    }

    /**
     * Logs incoming HTTP requests and flushes System.out / System.err after every request
     * so student System.out.println() console logs and runtime exception stack traces
     * are always captured completely in Server Logs before the ephemeral JVM stops.
     */
    @Bean
    public OncePerRequestFilter consoleFlushAndRequestLogFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request,
                    HttpServletResponse response,
                    FilterChain filterChain
            ) throws ServletException, IOException {
                long started = System.currentTimeMillis();
                String query = request.getQueryString() != null ? "?" + request.getQueryString() : "";
                String path = request.getRequestURI() + query;
                if (!"/api/health".equals(request.getRequestURI())) {
                    System.out.println("[HTTP-REQ] " + request.getMethod() + " " + path);
                    System.out.flush();
                }
                try {
                    filterChain.doFilter(request, response);
                } finally {
                    long elapsed = System.currentTimeMillis() - started;
                    if (!"/api/health".equals(request.getRequestURI())) {
                        System.out.println("[HTTP-RES] " + request.getMethod() + " " + path
                                + " -> HTTP " + response.getStatus() + " (" + elapsed + "ms)");
                    }
                    System.out.flush();
                    System.err.flush();
                }
            }
        };
    }

    /**
     * Global runtime exception handler for any candidate @RestController so unhandled
     * exceptions always emit their full Java stack trace into Server Logs for debugging.
     */
    @RestControllerAdvice
    static class GlobalRuntimeExceptionLogger {
        @ExceptionHandler(Throwable.class)
        public ResponseEntity<Map<String, Object>> handleAnyException(Throwable ex, HttpServletRequest request) {
            HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
            if (ex instanceof IllegalArgumentException) {
                status = HttpStatus.BAD_REQUEST;
            } else if (ex instanceof IllegalStateException) {
                status = HttpStatus.CONFLICT;
            } else if (ex instanceof UnsupportedOperationException) {
                status = HttpStatus.NOT_IMPLEMENTED;
            }

            System.err.println("[RUNTIME-EXCEPTION] Unhandled " + ex.getClass().getName()
                    + " during " + request.getMethod() + " " + request.getRequestURI()
                    + ": " + (ex.getMessage() != null ? ex.getMessage() : "(no message)"));
            ex.printStackTrace(System.err);
            System.err.flush();
            System.out.flush();

            StringWriter sw = new StringWriter();
            ex.printStackTrace(new PrintWriter(sw));
            List<String> frames = Arrays.stream(sw.toString().split("\\r?\\n"))
                    .limit(18)
                    .toList();

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("status", status.value());
            body.put("error", status.getReasonPhrase());
            body.put("exception", ex.getClass().getName());
            body.put("message", ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName());
            body.put("path", request.getRequestURI());
            body.put("stackTrace", frames);
            return ResponseEntity.status(status).body(body);
        }
    }

    @RestController
    static class WorkspaceHealthController {
        @Value("${server.port:8080}")
        private String port;

        @Value("${app.cors.allowed-origins:http://localhost:4200}")
        private String corsOrigins;

        @GetMapping("/api/health")
        public Map<String, Object> health() {
            return Map.of(
                    "status", "UP",
                    "application", "stackcraft-student-workspace",
                    "port", port,
                    "corsAllowedOrigins", corsOrigins,
                    "timestamp", Instant.now().toString()
            );
        }
    }
}
