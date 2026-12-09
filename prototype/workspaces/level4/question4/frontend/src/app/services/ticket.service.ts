import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class TicketService {
  constructor(private http: HttpClient) {}
  createTicket(payload: { subject: string; priority: string }): Observable<any> {
    return this.http.post('http://localhost:8080/api/v1/tickets', payload);
  }
}