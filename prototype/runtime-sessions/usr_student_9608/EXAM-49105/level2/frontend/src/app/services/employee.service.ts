import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Employee {
  id: string;
  name: string;
  department: string;
}

@Injectable({
  providedIn: 'root'
})
export class EmployeeService {
  private readonly baseUrl = 'http://localhost:8080/api/v1/employees';

  constructor(private http: HttpClient) {}

  /**
   * Requirement:
   * 1. getEmployee(id: string): Observable<Employee> -> GET {baseUrl}/{id}
   * 2. updateDepartment(id: string, department: string): Observable<Employee> -> PUT {baseUrl}/{id}/department
   *    Include HttpHeaders: { 'X-Department-Key': 'DEPT-SEC-2026' }
   */
  // TODO: Implement methods here
}