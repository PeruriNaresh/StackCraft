import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { TicketService } from '../services/ticket.service';

@Component({ selector: 'app-ticket-form', template: '<form [formGroup]="form"></form>' })
export class TicketFormComponent {
  form: FormGroup;
  constructor(private fb: FormBuilder, private ticketService: TicketService) {
    this.form = this.fb.group({ subject: ['', Validators.required], priority: ['MEDIUM', Validators.required] });
  }
  // TODO: Candidate implement submitTicket()
}