import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import {
  EnderecoResponse,
  OpcaoFreteResponse,
  PedidoResponse
} from '../models/api.models';

export interface ItemFreteRequest {
  variacaoId: number;
  quantidade: number;
}

export interface EnderecoRequest {
  identificacao: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  principal: boolean;
}

export interface PagamentoResponse {
  id: number;
  numeroPedido: string;
  metodo: string;
  gateway: string;
  transacaoExternaId: string;
  status: string;
  valor: number;
  parcelas: number;
  checkoutUrl?: string | null;
  checkout_url?: string | null;
  pixQrCode?: string | null;
  pixCopiaCola?: string | null;
  pixExpiraEm?: string | null;
  cartaoBandeira?: string | null;
  cartaoUltimosDigitos?: string | null;
}

export interface ConfirmarRetornoInfinitePayPayload {
  orderNsu: string;
  transactionNsu?: string | null;
  slug?: string | null;
  receiptUrl?: string | null;
  captureMethod?: string | null;
}

export interface IniciarPagamentoPayload {
  pedidoId: number;
  metodo: 'PIX' | 'CARTAO_CREDITO';
  parcelas?: number;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  cotarFrete(cep: string, itens: ItemFreteRequest[]): Observable<OpcaoFreteResponse[]> {
    return this.http.post<OpcaoFreteResponse[]>(`${this.baseUrl}/shipping/quote`, {
      cep,
      itens
    });
  }

  listarEnderecos(): Observable<EnderecoResponse[]> {
    return this.http.get<EnderecoResponse[]>(`${this.baseUrl}/customer/addresses`);
  }

  criarEndereco(payload: EnderecoRequest): Observable<EnderecoResponse> {
    return this.http.post<EnderecoResponse>(`${this.baseUrl}/customer/addresses`, payload);
  }

  definirEnderecoPrincipal(id: number): Observable<unknown> {
    return this.http.patch(`${this.baseUrl}/customer/addresses/${id}/principal`, {});
  }

  finalizarCheckout(enderecoId: number, valorFrete: number): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(`${this.baseUrl}/orders/checkout`, {
      enderecoId,
      valorFrete
    });
  }

  listarPedidos(): Observable<PedidoResponse[]> {
    return this.http.get<PedidoResponse[]>(`${this.baseUrl}/orders`);
  }

  iniciarPagamento(
    pedidoId: number,
    metodo: 'PIX' | 'CARTAO_CREDITO',
    parcelas = 1
  ): Observable<PagamentoResponse> {
    const payload: IniciarPagamentoPayload = { pedidoId, metodo, parcelas };
    return this.http.post<PagamentoResponse>(`${this.baseUrl}/payments`, payload);
  }

  confirmarRetornoInfinitePay(
    payload: ConfirmarRetornoInfinitePayPayload
  ): Observable<PagamentoResponse> {
    return this.http.post<PagamentoResponse>(
      `${this.baseUrl}/payments/confirmar-retorno`,
      payload
    );
  }
}