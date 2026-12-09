package com.codearena.repository;

import com.codearena.entity.ExpenseClaimEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

// TODO: Spring Data JPA repository with approval query contracts
@Repository
public interface ExpenseRepository extends JpaRepository<ExpenseClaimEntity, Long> {
    List<ExpenseClaimEntity> findByApprovalStatus(String status);
    double sumAmountByStatus(String status);
}