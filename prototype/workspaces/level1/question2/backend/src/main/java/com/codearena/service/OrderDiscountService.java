package com.codearena.service;

import org.springframework.stereotype.Service;

@Service
public class OrderDiscountService {

    public record DiscountResult(double discountPercentage, double finalAmount) {}

    /**
     * Requirement:
     * - Tier 'GOLD': base discount = 15.0%
     * - Tier 'SILVER': base discount = 10.0%
     * - Tier 'REGULAR' or other: base discount = 5.0%
     * - If isFirstOrder == true: add +5.0% bonus discount
     * - Max discount cap is 30.0%
     * - Return DiscountResult(discountPercentage, finalAmount = orderTotal * (1 - discountPercentage/100))
     */
    public DiscountResult calculateDiscount(double orderTotal, String customerTier, boolean isFirstOrder) {
        // TODO: Candidate must implement this service method
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}