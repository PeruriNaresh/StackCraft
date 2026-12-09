import { Component } from '@angular/core';

@Component({
  selector: 'app-booking',
  template: '<div>Booking Form</div>'
})
export class BookingComponent {
  // BUG: Date string sent with time/ISO format instead of yyyy-MM-dd expected by backend
  formatDateForBackend(date: Date): string {
    return date.toISOString(); // Backend fails with DateTimeParseException!
  }
}