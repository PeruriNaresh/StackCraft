package com.codearena.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class OrderDiscountServiceHiddenTest {

    private final OrderDiscountService service = new OrderDiscountService();

    @Test
    void calculatesGoldTier15PercentDiscount() {
        OrderDiscountService.DiscountResult res = service.calculateDiscount(100.0, "GOLD", false);
        assertNotNull(res);
        assertEquals(15.0, res.discountPercentage(), 0.01);
        assertEquals(85.0, res.finalAmount(), 0.01);
    }

    @Test
    void calculatesSilverTier10PercentDiscount() {
        OrderDiscountService.DiscountResult res = service.calculateDiscount(200.0, "SILVER", false);
        assertNotNull(res);
        assertEquals(10.0, res.discountPercentage(), 0.01);
        assertEquals(180.0, res.finalAmount(), 0.01);
    }

    @Test
    void appliesFirstOrderBonusAndCap() {
        OrderDiscountService.DiscountResult res = service.calculateDiscount(100.0, "GOLD", true);
        assertNotNull(res);
        assertEquals(20.0, res.discountPercentage(), 0.01);
        assertEquals(80.0, res.finalAmount(), 0.01);
    }
}
