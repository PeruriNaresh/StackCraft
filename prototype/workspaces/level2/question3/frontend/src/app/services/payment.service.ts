import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PaymentPayload {
  amount: number;
  currency: string;
}

export interface PaymentResponse {
  txnId: string;
  status: string;
  amount: number;
}

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private readonly apiUrl = 'http://localhost:8080/api/v1/payments/charge';

  constructor(private http: HttpClient) {}

  /**
   * Requirement:
   * Implement processCharge(payload: PaymentPayload): Observable<PaymentResponse>
   * Must generate a unique 'idempotencyKey' (e.g. 'IDEM-' + Math.random().toString(36).substring(2))
   * and POST JSON { amount, currency, idempotencyKey } to apiUrl.
   */
  // TODO: Implement processCharge here
}