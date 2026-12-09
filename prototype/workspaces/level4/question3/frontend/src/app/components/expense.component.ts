import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ExpenseService, ClaimStatus } from '../services/expense.service';

@Component({
  selector: 'app-expense',
  template: `
    <div class="expense-card">
      <h3>Submit Expense Claim</h3>
      <form [formGroup]="expenseForm" (ngSubmit)="onSubmit()">
        <input formControlName="description" placeholder="Description" />
        <input type="number" formControlName="amount" placeholder="Amount ($)" />
        <button type="submit" [disabled]="expenseForm.invalid">Submit Claim</button>
      </form>
      <div *ngIf="statusResult" class="status-badge" [class.approved]="statusResult.approvalStatus === 'AUTO_APPROVED'">
        {{ statusResult.approvalStatus }}: {{ statusResult.message }}
      </div>
    </div>
  `
})
export class ExpenseComponent implements OnInit {
  expenseForm!: FormGroup;
  statusResult: ClaimStatus | null = null;

  constructor(private fb: FormBuilder, private expenseService: ExpenseService) {}

  ngOnInit() {
    this.expenseForm = this.fb.group({
      description: ['', [Validators.required]],
      amount: [0, [Validators.required, Validators.min(0.01)]]
    });
  }

  onSubmit() {
    // TODO: Candidate must submit claim to expenseService
  }
}