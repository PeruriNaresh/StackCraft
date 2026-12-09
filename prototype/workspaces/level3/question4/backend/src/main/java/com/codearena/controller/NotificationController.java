package com.codearena.controller;

import com.codearena.service.NotificationService;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {
    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @PostMapping("/send")
    public Map<String, String> send(@RequestBody Map<String, String> body) {
        String res = notificationService.dispatch(body.getOrDefault("recipient", "user"), body.getOrDefault("message", "hi"));
        return Map.of("status", "SENT", "detail", res);
    }
}