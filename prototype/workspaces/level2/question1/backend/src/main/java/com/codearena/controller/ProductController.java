package com.codearena.controller;

import org.springframework.web.bind.annotation.*;
import java.util.List;

record ProductDTO(String id, String name, double price, String category) {}
record ProductRequest(String name, double price, String category) {}

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {
    @GetMapping
    public List<ProductDTO> getProducts(@RequestParam String category, @RequestParam int page, @RequestParam int size) {
        return List.of();
    }
    @PostMapping
    public ProductDTO createProduct(@RequestBody ProductRequest req) {
        return new ProductDTO("p1", req.name(), req.price(), req.category());
    }
}