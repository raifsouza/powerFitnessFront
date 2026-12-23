import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CatalogService } from '../../../core/services/catalog.service';
import { CartService } from '../../../core/services/cart.service';
import { OrderService } from '../../../core/services/order.service';
import {
  OpcaoFreteResponse,
  ProdutoResponse,
  VariacaoResponse
} from '../../../core/models/api.models';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, CurrencyPipe],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.scss'
})
export class ProductDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalogService = inject(CatalogService);
  private readonly cartService = inject(CartService);
  private readonly orderService = inject(OrderService);

  produto = signal<ProdutoResponse | null>(null);
  carregando = signal(true);
  imagemAtiva = signal(0);
  corSelecionada = signal('');
  tamanhoSelecionado = signal('');
  quantidade = signal(1);
  cep = signal('01452-002');
  freteSelecionado = signal<OpcaoFreteResponse | null>(null);
  opcoesFrete = signal<OpcaoFreteResponse[]>([]);
  adicionadoAviso = signal(false);

  coresDisponiveis: string[] = [];
  tamanhosDisponiveis: string[] = [];

  private norm(v?: string | null): string {
    return (v ?? '').trim().toLowerCase();
  }

  variacaoAtual = computed<VariacaoResponse | null>(() => {
  const p = this.produto();
  const variacoes = p?.variacoes ?? [];
  if (!variacoes.length) return null;

  const cor = this.norm(this.corSelecionada());
  const tam = this.norm(this.tamanhoSelecionado());

  if (!cor && !tam) {
    return variacoes.find((v) => v.ativo) ?? variacoes[0];
  }

  const exata = variacoes.find((v) => {
    const matchCor = !cor || this.norm(v.cor) === cor;
    const matchTam = !tam || this.norm(v.tamanho || v.numeracao) === tam;
    return matchCor && matchTam;
  });

  return exata ?? null;
});

estoqueAtual = computed<number | null>(() => {
  const v = this.variacaoAtual();
  if (!v) return 0;
  if (typeof v.estoqueDisponivel === 'number') {
    return Math.max(0, v.estoqueDisponivel);
  }
  return null; // dado ausente no payload da API
});

  precoAtual = computed(() => {
    const v = this.variacaoAtual();
    const p = this.produto();
    if (v?.precoFinal && v.precoFinal > 0) return v.precoFinal;
    return p?.precoPromocional ?? p?.precoVenda ?? 0;
  });


  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug') || '';
      this.carregarProduto(slug);
    });
  }

  private carregarProduto(slug: string): void {
    this.carregando.set(true);
    this.imagemAtiva.set(0);
    this.freteSelecionado.set(null);
    this.opcoesFrete.set([]);

    this.catalogService.buscarPorSlug(slug).subscribe({
      next: (p) => {
        this.produto.set(p);
        this.coresDisponiveis = Array.from(
          new Set((p.variacoes || []).map((v) => v.cor).filter((c): c is string => !!c))
        );
        this.tamanhosDisponiveis = Array.from(
          new Set(
            (p.variacoes || [])
              .map((v) => v.tamanho || v.numeracao)
              .filter((t): t is string => !!t)
          )
        );
        this.corSelecionada.set(this.coresDisponiveis[0] || '');
        this.tamanhoSelecionado.set(this.tamanhosDisponiveis[0] || '');
        this.carregando.set(false);
      },
      error: () => {
        this.carregando.set(false);
      }
    });
  }

  selecionarImagem(index: number): void {
    this.imagemAtiva.set(index);
  }

  selecionarCor(cor: string): void {
    this.corSelecionada.set(cor);
  }

  selecionarTamanho(tamanho: string): void {
    this.tamanhoSelecionado.set(tamanho);
  }

  alterarQuantidade(delta: number): void {
  const estoque = this.estoqueAtual() ?? 0;
  const maxEstoque = Math.max(1, estoque);
  const prox = Math.min(maxEstoque, Math.max(1, this.quantidade() + delta));
  this.quantidade.set(prox);
}

  adicionarAoCarrinho(irParaCheckout: boolean): void {
    const v = this.variacaoAtual();
    if (!v) return;

    this.cartService.adicionarItem(v.id, this.quantidade());
    this.adicionadoAviso.set(true);
    setTimeout(() => this.adicionadoAviso.set(false), 2200);

    if (irParaCheckout) {
      this.router.navigate(['/checkout']);
    }
  }

  cotarFrete(): void {
    const v = this.variacaoAtual();
    const cepLimpo = this.cep().trim();
    if (!v || !cepLimpo) return;

    this.orderService
      .cotarFrete(cepLimpo, [{ variacaoId: v.id, quantidade: this.quantidade() }])
      .subscribe({
        next: (opcoes) => {
          this.opcoesFrete.set(opcoes);
          this.freteSelecionado.set(opcoes[0] || null);
        }
      });
  }
}