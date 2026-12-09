package com.codearena.service;

import org.springframework.stereotype.Service;

@Service
public class InventoryService {

    public record ReservationResult(String sku, int reservedQty, int remainingStock, boolean lowStockAlert) {}

    /**
     * Requirement:
     * 1. If requestedQty <= 0, throw IllegalArgumentException("Quantity must be positive")
     * 2. If requestedQty > availableStock, throw IllegalStateException("Insufficient inventory")
     * 3. Calculate remainingStock = availableStock - requestedQty
     * 4. If remainingStock <= 5, set lowStockAlert = true, else false
     * 5. Return ReservationResult
     */
    public ReservationResult reserve(String sku, int requestedQty, int availableStock) {
        // TODO: Candidate must implement this service method
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}