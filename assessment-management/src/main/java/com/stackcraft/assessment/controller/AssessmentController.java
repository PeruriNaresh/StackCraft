package com.stackcraft.assessment.controller;

import com.stackcraft.assessment.model.entity.Assessment;
import com.stackcraft.assessment.model.entity.AssessmentSession;
import com.stackcraft.assessment.service.AssessmentCatalogService;
import com.stackcraft.assessment.service.EvaluationService;
import com.stackcraft.assessment.service.ExecutionEngineService;
import com.stackcraft.assessment.service.SessionManagerService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/assessments")
@CrossOrigin(origins = "*")
public class AssessmentController {

    private final AssessmentCatalogService catalogService;
    private final SessionManagerService sessionManager;
    private final ExecutionEngineService executionEngine;
    private final EvaluationService evaluationService;

    public AssessmentController(
            AssessmentCatalogService catalogService,
            SessionManagerService sessionManager,
            ExecutionEngineService executionEngine,
            EvaluationService evaluationService) {
        this.catalogService = catalogService;
        this.sessionManager = sessionManager;
        this.executionEngine = executionEngine;
        this.evaluationService = evaluationService;
    }

    @GetMapping
    public ResponseEntity<List<Assessment>> getCatalog() {
        return ResponseEntity.ok(catalogService.getAllAssessments());
    }

    @GetMapping("/level/{level}")
    public ResponseEntity<List<Assessment>> getByLevel(@PathVariable int level) {
        return ResponseEntity.ok(catalogService.getAssessmentsByLevel(level));
    }

    @PostMapping("/session/launch")
    public ResponseEntity<AssessmentSession> launchSession(@RequestBody Map<String, Object> req) {
        String studentId = (String) req.getOrDefault("studentId", "usr_student_01");
        int level = req.containsKey("level") ? ((Number) req.get("level")).intValue() : 1;
        AssessmentSession session = sessionManager.createSession(studentId, level);
        return ResponseEntity.ok(session);
    }

    @PostMapping("/execution/run")
    public ResponseEntity<ExecutionEngineService.ExecutionResult> runCode(@RequestBody Map<String, Object> req) {
        String studentId = (String) req.getOrDefault("studentId", "usr_student_01");
        String sessionId = (String) req.getOrDefault("sessionId", "EXAM-DEMO");
        int level = req.containsKey("level") ? ((Number) req.get("level")).intValue() : 1;
        @SuppressWarnings("unchecked")
        Map<String, String> files = (Map<String, String>) req.get("files");

        ExecutionEngineService.ExecutionResult result = executionEngine.runApplication(studentId, sessionId, level, files);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/execution/submit")
    public ResponseEntity<EvaluationService.EvaluationResult> submitCode(@RequestBody Map<String, Object> req) {
        String sessionId = (String) req.getOrDefault("sessionId", "EXAM-DEMO");
        int level = req.containsKey("level") ? ((Number) req.get("level")).intValue() : 1;
        String strategy = (String) req.getOrDefault("evaluationStrategy", "HIDDEN_JUNIT_TESTS");
        @SuppressWarnings("unchecked")
        Map<String, String> files = (Map<String, String>) req.get("files");

        EvaluationService.EvaluationResult result = evaluationService.evaluateSubmission(level, strategy, files);
        if (result.passed()) {
            sessionManager.archiveSessionWorkspace(sessionId);
        }
        return ResponseEntity.ok(result);
    }
}
