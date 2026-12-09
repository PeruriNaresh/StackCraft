import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { EnrollmentService, EnrollmentResponse } from '../services/enrollment.service';

@Component({
  selector: 'app-enrollment',
  template: `
    <div class="enrollment-card">
      <h3>Course Enrollment</h3>
      <div class="seat-badge">Remaining Seats: {{ remainingSeats }} / 30</div>
      <form [formGroup]="enrollForm" (ngSubmit)="onEnroll()">
        <input formControlName="studentId" placeholder="Student ID" />
        <input formControlName="courseCode" placeholder="Course Code" />
        <button type="submit" [disabled]="enrollForm.invalid || remainingSeats <= 0">Enroll Now</button>
      </form>
      <div *ngIf="message" [class.success]="isSuccess" [class.error]="!isSuccess">{{ message }}</div>
    </div>
  `
})
export class EnrollmentComponent implements OnInit {
  enrollForm!: FormGroup;
  remainingSeats: number = 30;
  message: string = '';
  isSuccess: boolean = false;

  constructor(private fb: FormBuilder, private enrollmentService: EnrollmentService) {}

  ngOnInit() {
    this.enrollForm = this.fb.group({
      studentId: ['', [Validators.required]],
      courseCode: ['', [Validators.required]]
    });
  }

  onEnroll() {
    // TODO: Candidate must validate form and invoke enrollmentService
  }
}