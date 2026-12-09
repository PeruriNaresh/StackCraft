package com.stackcraft.assessment.service;

import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Generates immutable, deterministic Assessment Blueprints upon session start.
 * Enforces anti-cheating randomization, resume consistency, and audit traceability.
 */
@Service
public class BlueprintEngineService {

    public record LevelAssignment(
            int level,
            String questionId,
            String questionCode,
            String templateId,
            String templateVersion,
            List<String> editableFiles,
            List<String> readOnlyFiles,
            String evaluationStrategy
    ) {}

    public record AssessmentBlueprint(
            String blueprintId,
            String sessionCode,
            String sessionId,
            String studentId,
            boolean immutable,
            String deterministicSeed,
            String integrityHash,
            String navigationStrategy,
            String runtimeModel,
            int durationSeconds,
            Instant createdAt,
            List<LevelAssignment> levels
    ) {}

    public AssessmentBlueprint generateImmutableBlueprint(
            String studentId,
            String sessionId,
            Map<Integer, List<String>> variantPoolsByLevel
    ) {
        Instant now = Instant.now();
        String ymd = DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC).format(now);
        String seed = sha256Hex(studentId + ":FS-ENT-2026");
        String sig = sha256Hex(sessionId + ":" + studentId + ":" + seed).substring(0, 12).toUpperCase();

        String blueprintId = "BP-" + ymd + "-" + sig.substring(0, 6);
        String sessionCode = "SESSION-" + ymd + "-" + String.format("%04d", Math.abs(sessionId.hashCode()) % 10000);

        List<LevelAssignment> assignments = new ArrayList<>();
        for (int level = 1; level <= 4; level++) {
            List<String> pool = variantPoolsByLevel.getOrDefault(level, List.of("L" + level + "-Q1"));
            String picked = pickDeterministic(pool, seed, level);
            assignments.add(new LevelAssignment(
                    level,
                    picked,
                    picked,
                    resolveTemplateId(level),
                    "2.0.0",
                    resolveDefaultEditableFiles(level),
                    List.of("backend/pom.xml", "backend/src/main/java/com/codearena/EnterpriseApplication.java", "frontend/package.json", "frontend/angular.json"),
                    resolveEvaluationStrategy(level)
            ));
        }

        return new AssessmentBlueprint(
                blueprintId,
                sessionCode,
                sessionId,
                studentId,
                true,
                seed.substring(0, 16),
                sig,
                "SEQUENTIAL_LEVEL_LOCKING",
                "EPHEMERAL_ON_DEMAND",
                2700,
                now,
                Collections.unmodifiableList(assignments)
        );
    }

    private String pickDeterministic(List<String> pool, String seed, int level) {
        if (pool == null || pool.isEmpty()) return "L" + level + "-Q1";
        String sub = sha256Hex(seed + ":L" + level);
        long idx = Long.parseUnsignedLong(sub.substring(0, 8), 16) % pool.size();
        return pool.get((int) idx);
    }

    private String resolveTemplateId(int level) {
        return switch (level) {
            case 1 -> "java-validation-template";
            case 2 -> "angular-template";
            case 3 -> "debugging-template";
            case 4 -> "feature-template";
            default -> "springboot-template";
        };
    }

    private String resolveEvaluationStrategy(int level) {
        return switch (level) {
            case 1 -> "HIDDEN_JUNIT_TESTS";
            case 2 -> "ANGULAR_CONTRACT_VALIDATION";
            case 3 -> "RUNTIME_HEALTH_AND_DIAGNOSTICS";
            case 4 -> "FULLSTACK_INTEGRATION_SUITE";
            default -> "HIDDEN_JUNIT_TESTS";
        };
    }

    private List<String> resolveDefaultEditableFiles(int level) {
        return switch (level) {
            case 1 -> List.of("backend/src/main/java/com/codearena/service/CustomerService.java");
            case 2 -> List.of("frontend/src/app/services/customer.service.ts");
            case 3 -> List.of("backend/src/main/resources/application.yml", "frontend/src/app/components/booking.component.ts");
            case 4 -> List.of("backend/src/main/java/com/codearena/controller/", "backend/src/main/java/com/codearena/service/", "frontend/src/app/");
            default -> List.of();
        };
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(input.hashCode());
        }
    }
}
