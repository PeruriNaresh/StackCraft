import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Product {
  id?: string;
  name: string;
  price: number;
  category: string;
}

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private readonly apiUrl = 'http://localhost:8080/api/v1/products';

  constructor(private http: HttpClient) {}

  /**
   * Requirement:
   * 1. Implement getProducts(category: string, page: number, size: number): Observable<Product[]>
   *    Use HttpParams to send category, page, and size.
   * 2. Implement createProduct(product: Product): Observable<Product>
   *    Send product as JSON RequestBody to this.apiUrl.
   */
  // TODO: Implement both methods here
}