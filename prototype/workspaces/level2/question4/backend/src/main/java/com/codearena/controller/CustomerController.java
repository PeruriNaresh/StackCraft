package com.codearena.controller;

import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/customers")
public class CustomerController {
    @GetMapping
    public List<Map<String, String>> search(@RequestParam(defaultValue = "") String query) {
        return List.of(Map.of("id", "CUST-101", "name", "Alex Mercer", "email", "alex@stackcraft.io", "tier", "GOLD"));
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> payload) {
        Map<String, Object> created = new LinkedHashMap<>(payload);
        created.put("id", "CUST-" + System.currentTimeMillis());
        return created;
    }
}