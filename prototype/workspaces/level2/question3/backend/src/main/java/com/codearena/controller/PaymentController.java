package com.codearena.controller;

import org.springframework.web.bind.annotation.*;

record ChargeRequest(double amount, String currency, String idempotencyKey) {}
record ChargeResponse(String txnId, String status, double amount) {}

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {
    @PostMapping("/charge")
    public ChargeResponse charge(@RequestBody ChargeRequest req) {
        return new ChargeResponse("TXN-101", "SUCCESS", req.amount());
    }
}