package com.codearena.controller;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/tickets")
public class TicketController {
    @PostMapping
    public Object createTicket(@RequestBody Object req) {
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}