package com.stackcraft.assessment.service;

import org.springframework.stereotype.Component;
import java.util.List;

/**
 * Configuration-driven Editable File Restriction & Path Traversal Security Guard.
 * Prevents candidates from tampering with pom.xml, hidden-tests/, assessment.json, or read-only controllers.
 */
@Component
public class WorkspaceSecurityGuard {

    private static final List<String> GLOBALLY_FORBIDDEN_PATTERNS = List.of(
            "..",
            "hidden-tests/",
            "assessment.json",
            ".git/",
            "blueprint.json"
    );

    public boolean isWritePermitted(String filePath, List<String> configuredEditableFiles) {
        if (filePath == null || filePath.isBlank()) {
            return false;
        }
        String normalized = filePath.replace('\\', '/').trim();
        for (String forbidden : GLOBALLY_FORBIDDEN_PATTERNS) {
            if (normalized.contains(forbidden)) {
                return false;
            }
        }
        if (configuredEditableFiles == null || configuredEditableFiles.isEmpty()) {
            return false;
        }
        return configuredEditableFiles.stream().anyMatch(rule ->
                rule.endsWith("/") ? normalized.startsWith(rule) : normalized.equals(rule)
        );
    }
}
