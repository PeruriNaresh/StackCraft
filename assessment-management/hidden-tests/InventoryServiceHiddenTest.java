package com.codearena.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class InventoryServiceHiddenTest {

    private final InventoryService service = new InventoryService();

    @Test
    void rejectsInsufficientStock() {
        assertThrows(IllegalStateException.class, () -> service.reserve("SKU-100", 50, 10));
    }

    @Test
    void deductsRemainingStockAccurately() {
        InventoryService.ReservationResult res = service.reserve("SKU-100", 4, 20);
        assertNotNull(res);
        assertEquals(16, res.remainingStock());
        assertFalse(res.lowStockAlert());
    }

    @Test
    void triggersLowStockAlertWhenRemainingAtOrBelow5() {
        InventoryService.ReservationResult res = service.reserve("SKU-100", 22, 25);
        assertNotNull(res);
        assertEquals(3, res.remainingStock());
        assertTrue(res.lowStockAlert());
    }
}
