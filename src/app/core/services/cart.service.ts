import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { AuthService } from './auth.service';
import { CatalogService } from './catalog.service';

export interface ItemSacola {
  variacaoId: number;
  sku: string;
  nomeProduto: string;
  slugProduto: string;
  cor?: string;
  tamanho?: string;
  precoUnitario: number;
  quantidade: number;
  imagem?: string;
}

const CART_STORAGE_KEY = 'pf_cart_items';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly authService = inject(AuthService);
  private readonly catalogService = inject(CatalogService);

  readonly itens = signal<ItemSacola[]>(this.lerSacolaInicial());

  readonly totalItens = computed(() =>
    this.itens().reduce((acc, item) => acc + item.quantidade, 0)
  );

  readonly subtotal = computed(() =>
    this.itens().reduce((acc, item) => acc + item.precoUnitario * item.quantidade, 0)
  );

  carregarCarrinhoBackend(): Observable<ItemSacola[]> {
    return this.http.get<ItemSacola[]>(`${this.baseUrl}/cart`).pipe(
      tap((itensBackend) => this.atualizarLista(itensBackend ?? []))
    );
  }

  adicionarItem(variacaoId: number, quantidade = 1): void {
    const existente = this.itens().find((i) => i.variacaoId === variacaoId);
    if (existente) {
      this.alterarQuantidade(variacaoId, existente.quantidade + quantidade);
      return;
    }

    this.catalogService.listarProdutos().subscribe({
      next: (produtos) => {
        for (const prod of produtos) {
          const variacao = prod.variacoes.find((v) => v.id === variacaoId);
          if (variacao) {
            const novoItem: ItemSacola = {
                variacaoId: variacao.id,
                sku: variacao.sku,
                nomeProduto: prod.nome,
                slugProduto: prod.slug,
                cor: variacao.cor ?? undefined,
                tamanho: (variacao.tamanho ?? variacao.numeracao) ?? undefined,
                precoUnitario: variacao.precoFinal ?? prod.precoPromocional ?? prod.precoVenda,
                quantidade,
                imagem: prod.imagens[0]
              };
            this.atualizarLista([...this.itens(), novoItem]);
            this.enviarItemBackend(variacaoId, quantidade).subscribe({ error: () => {} });
            return;
          }
        }
      }
    });
  }

  alterarQuantidade(variacaoId: number, novaQuantidade: number): void {
    if (novaQuantidade <= 0) {
      this.removerItem(variacaoId);
      return;
    }
    const atualizada = this.itens().map((item) =>
      item.variacaoId === variacaoId ? { ...item, quantidade: novaQuantidade } : item
    );
    this.atualizarLista(atualizada);
    this.enviarItemBackend(variacaoId, novaQuantidade).subscribe({ error: () => {} });
  }

  removerItem(variacaoId: number): void {
    const atualizada = this.itens().filter((item) => item.variacaoId !== variacaoId);
    this.atualizarLista(atualizada);
    if (this.authService.isAuthenticated()) {
      this.http
        .delete(`${this.baseUrl}/cart/items/${variacaoId}`)
        .subscribe({ error: () => {} });
    }
  }

  limparLocal(): void {
    this.atualizarLista([]);
  }

  /**
   * Garante que os itens locais existem no carrinho persistido do backend
   * antes de chamar POST /api/v1/orders/checkout.
   */
  sincronizarCarrinhoAntesCheckout(): Observable<void> {
    if (!this.authService.isAuthenticated()) {
      return of(void 0);
    }

    const itensLocais = this.itens();
    if (!itensLocais.length) {
      return of(void 0);
    }

    return this.http.get<ItemSacola[]>(`${this.baseUrl}/cart`).pipe(
      catchError(() => of([] as ItemSacola[])),
      switchMap((itensBackend) => {
        const mapaBackend = new Map<number, number>(
          (itensBackend ?? []).map((i) => [i.variacaoId, i.quantidade])
        );

        const chamadas: Observable<unknown>[] = [];

        for (const item of itensLocais) {
          const qtdBackend = mapaBackend.get(item.variacaoId);
          if (qtdBackend === undefined) {
            chamadas.push(
              this.http.post(`${this.baseUrl}/cart/items`, {
                variacaoId: item.variacaoId,
                quantidade: item.quantidade
              })
            );
          } else if (qtdBackend !== item.quantidade) {
            chamadas.push(this.enviarItemBackend(item.variacaoId, item.quantidade));
          }
        }

        if (!chamadas.length) {
          return of(void 0);
        }

        return forkJoin(chamadas).pipe(map(() => void 0));
      })
    );
  }

  private enviarItemBackend(variacaoId: number, quantidade: number): Observable<unknown> {
    if (!this.authService.isAuthenticated()) {
      return of(null);
    }
    return this.http.post(`${this.baseUrl}/cart/items`, { variacaoId, quantidade });
  }

  private atualizarLista(novaLista: ItemSacola[]): void {
    this.itens.set(novaLista);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(novaLista));
    } catch {
      // Ignora indisponibilidade de storage
    }
  }

  private lerSacolaInicial(): ItemSacola[] {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as ItemSacola[];
      }
    } catch {
      // Ignora indisponibilidade de storage
    }
    return [];
  }
}