import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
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
  private cacheProdutos$?: Observable<ProdutoResponse[]>;


  listarCategorias(): Observable<CategoriaResponse[]> {
    return this.http.get<CategoriaResponse[]>(`${this.baseUrl}/catalog/categories`);
  }

 listarProdutos(forceRefresh = false): Observable<ProdutoResponse[]> {
  if (!this.cacheProdutos$ || forceRefresh) {
    this.cacheProdutos$ = this.http
      .get<ProdutoResponse[]>(`${this.baseUrl}/catalog/products`)
      .pipe(shareReplay({ bufferSize: 1, refCount: false }));
  }
  return this.cacheProdutos$;
}

  buscarPorSlug(slug: string): Observable<ProdutoResponse> {
    return this.http.get<ProdutoResponse>(`${this.baseUrl}/catalog/products/${slug}`);
  }
}