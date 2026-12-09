import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface FeedbackRequest { rating: number; comment: string; }
export interface FeedbackResult { id: number; positiveSentiment: boolean; message: string; }

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private apiUrl = 'http://localhost:8080/api/feedback';

  constructor(private http: HttpClient) {}

  submitFeedback(req: FeedbackRequest): Observable<FeedbackResult> {
    return this.http.post<FeedbackResult>(this.apiUrl, req);
  }
}