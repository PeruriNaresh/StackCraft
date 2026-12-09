import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface CustomerDTO {
  id: string;
  name: string;
  email: string;
  tier: string;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly apiUrl = 'http://localhost:8080/api/v1/customers';

  constructor(private http: HttpClient) {}

  // TODO: Implement searchCustomers(query: string): Observable<CustomerDTO[]> using HttpParams
  // TODO: Implement createCustomer(payload: Partial<CustomerDTO>): Observable<CustomerDTO> using this.http.post
}