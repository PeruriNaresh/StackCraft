package com.codearena.controller;

import org.springframework.web.bind.annotation.*;

record EmployeeDTO(String id, String name, String department) {}

@RestController
@RequestMapping("/api/v1/employees")
public class EmployeeController {
    @GetMapping("/{id}")
    public EmployeeDTO getById(@PathVariable String id) { return new EmployeeDTO(id, "John", "Engineering"); }

    @PutMapping("/{id}/department")
    public EmployeeDTO updateDept(@PathVariable String id, @RequestBody String department, @RequestHeader("X-Department-Key") String key) {
        return new EmployeeDTO(id, "John", department);
    }
}