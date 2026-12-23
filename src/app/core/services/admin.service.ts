import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { catchError, Observable, throwError } from 'rxjs';
import { API_BASE_URL } from './api-config';
import {
  DashboardResumoResponse,
  PedidoResponse,
  ProdutoResponse
} from '../models/api.models';

export interface MovimentacaoEstoquePayload {
  sku: string;
  quantidade: number;
  motivo: string;
  tipoMovimentacao?: 'ENTRADA' | 'SAIDA' | 'AJUSTE';
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  obterDashboard(): Observable<DashboardResumoResponse> {
    return this.http.get<DashboardResumoResponse>(`${this.baseUrl}/admin/dashboard`);
  }

  criarProduto(payload: Partial<ProdutoResponse>): Observable<ProdutoResponse> {
    return this.http.post<ProdutoResponse>(`${this.baseUrl}/admin/products`, payload);
  }

  registrarMovimentacaoEstoque(payload: MovimentacaoEstoquePayload): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/admin/inventory/movements`, payload);
  }

  atualizarStatusPedido(pedidoId: number, novoStatus: string): Observable<void> {
    return this.http.patch<void>(`${this.baseUrl}/admin/orders/${pedidoId}/status`, { novoStatus });
  }

  listarPedidosAdmin(status?: string, periodo?: string): Observable<PedidoResponse[]> {
  let params = new HttpParams();
  if (status && status !== 'Todos') {
    params = params.set('status', status);
  }
  if (periodo) {
    params = params.set('periodo', periodo);
  }

  return this.http.get<PedidoResponse[]>(`${this.baseUrl}/admin/orders`, { params }).pipe(
    catchError((err) => {
      if (err?.status === 404) {
        return this.http.get<PedidoResponse[]>(`${this.baseUrl}/orders`);
      }
      return throwError(() => err);
    })
  );
}

  despacharPedido(pedidoId: number, codigoRastreio: string): Observable<unknown> {
    return this.http.patch(`${this.baseUrl}/admin/orders/${pedidoId}/dispatch`, {
      codigoRastreio
    });
  }
}