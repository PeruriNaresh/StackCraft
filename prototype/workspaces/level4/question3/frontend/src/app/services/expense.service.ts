import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ExpenseClaim { description: string; amount: number; }
export interface ClaimStatus { claimId: number; approvalStatus: string; message: string; }

@Injectable({ providedIn: 'root' })
export class ExpenseService {
  private apiUrl = 'http://localhost:8080/api/expenses';

  constructor(private http: HttpClient) {}

  submitClaim(claim: ExpenseClaim): Observable<ClaimStatus> {
    return this.http.post<ClaimStatus>(`${this.apiUrl}/submit`, claim);
  }
}