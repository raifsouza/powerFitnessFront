import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { ProdutoResponse } from '../models/api.models';

export interface CategoriaResponse {
  id: number;
  nome: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  listarCategorias(): Observable<CategoriaResponse[]> {
    return this.http.get<CategoriaResponse[]>(`${this.baseUrl}/catalog/categories`);
  }

  listarProdutos(): Observable<ProdutoResponse[]> {
    return this.http.get<ProdutoResponse[]>(`${this.baseUrl}/catalog/products`);
  }

  buscarPorSlug(slug: string): Observable<ProdutoResponse> {
    return this.http.get<ProdutoResponse>(`${this.baseUrl}/catalog/products/${slug}`);
  }
}