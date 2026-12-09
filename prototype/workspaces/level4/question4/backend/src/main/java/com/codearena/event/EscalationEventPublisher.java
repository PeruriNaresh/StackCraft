package com.codearena.event;

import org.springframework.stereotype.Component;

@Component
public class EscalationEventPublisher {
    public void publishEscalationAlert(Long ticketId, String priority) {
        // Dispatches pager alert for CRITICAL SLA tickets
    }
}