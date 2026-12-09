import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { FeedbackService, FeedbackResult } from '../services/feedback.service';

@Component({
  selector: 'app-feedback',
  template: `
    <div class="feedback-card">
      <h3>Customer Feedback</h3>
      <form [formGroup]="feedbackForm" (ngSubmit)="onSubmit()">
        <input type="number" formControlName="rating" min="1" max="5" placeholder="Rating (1-5)" />
        <textarea formControlName="comment" placeholder="Your feedback (min 10 chars)"></textarea>
        <button type="submit" [disabled]="feedbackForm.invalid">Submit Feedback</button>
      </form>
      <div *ngIf="resultMessage">{{ resultMessage }}</div>
    </div>
  `
})
export class FeedbackComponent implements OnInit {
  feedbackForm!: FormGroup;
  resultMessage: string = '';

  constructor(private fb: FormBuilder, private feedbackService: FeedbackService) {}

  ngOnInit() {
    this.feedbackForm = this.fb.group({
      rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
      comment: ['', [Validators.required, Validators.minLength(10)]]
    });
  }

  onSubmit() {
    // TODO: Candidate must submit feedback to feedbackService
  }
}