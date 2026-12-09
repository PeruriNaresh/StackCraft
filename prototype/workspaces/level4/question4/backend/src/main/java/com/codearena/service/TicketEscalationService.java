package com.codearena.service;

import com.codearena.repository.TicketRepository;
import com.codearena.event.EscalationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketEscalationService {
    @Transactional
    public String createAndEvaluateTicket(String subject, String priority) {
        // TODO: Candidate must persist ticket and trigger EscalationEventPublisher if priority is CRITICAL
        throw new UnsupportedOperationException("Method not implemented yet!");
    }
}