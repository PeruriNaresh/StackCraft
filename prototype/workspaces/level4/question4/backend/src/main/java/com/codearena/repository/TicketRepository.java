package com.codearena.repository;

import com.codearena.entity.SupportTicket;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TicketRepository extends JpaRepository<SupportTicket, Long> {
    List<SupportTicket> findByPriority(String priority);
    long countByStatus(String status);
}