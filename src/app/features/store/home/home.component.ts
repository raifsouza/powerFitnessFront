import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CatalogService } from '../../../core/services/catalog.service';
import { CartService } from '../../../core/services/cart.service';
import { ProdutoResponse, VariacaoResponse } from '../../../core/models/api.models';

export interface ProdutoVitrineVM extends ProdutoResponse {
  badge?: string;
  coresDisponiveis: { nome: string; hex: string }[];
  tamanhosDisponiveis: string[];
  corSelecionada: string;
  tamanhoSelecionado: string;
}

export interface CapaHeroLocal {
  id?: number;
  slug?: string;
  nome?: string;
  imagem?: string;
  preco?: number;
  precoPromo?: number | null;
}

export interface HeroCapaView {
  slug: string;
  nome: string;
  imagem: string;
  precoAtual: number;
  precoOriginal?: number;
}


@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPipe],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss'
})
export class HomeComponent implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);

  produtosDestaque = signal<ProdutoVitrineVM[]>([]);
  carregando = signal(true);

 readonly produtoCapa = computed<ProdutoVitrineVM | null>(() => {
    const lista = this.produtosDestaque();
    if (!lista.length) return null;

    const capaId = this.capaCustom()?.id;
    if (capaId != null) {
      const encontrado = lista.find((p) => p.id === capaId);
      if (encontrado) return encontrado;
    }

    return lista[0];
  });

  readonly capaCustom = signal<CapaHeroLocal | null>(this.lerCapaLocal());



  readonly diferenciais = [
    // {
    //   titulo: 'PAGAMENTO VIA PIX',
    //   subtitulo: 'Aprovação imediata e 5% OFF extra',
    //   icone: 'pix'
    // },
    {
      titulo: 'CARTÃO EM ATÉ 3x',
      subtitulo: 'Parcelamento sem juros no checkout',
      icone: 'cartao'
    },
    {
      titulo: 'ENVIO RASTREÁVEL',
      subtitulo: 'Acompanhe cada etapa no painel',
      icone: 'envio'
    },
    {
      titulo: 'ZERO TRANSPARÊNCIA',
      subtitulo: 'Tecnologia têxtil de alta compressão',
      icone: 'escudo'
    }
  ];

  readonly categoriasCards = [
    {
      subtitulo: 'ALTA COMPRESSÃO',
      titulo: 'Conjuntos & Looks',
      slug: 'roupas-fitness',
      imagem: 'assets/conjuntos.jpg'
    },
    {
      subtitulo: 'PERFORMANCE & CORRIDA',
      titulo: 'Calçados Esportivos',
      slug: 'calcados-fitness',
      imagem: 'assets/calcados.jpg'
    },
    {
      subtitulo: 'ESSENCIAIS DO TREINO',
      titulo: 'Bolsas & Acessórios',
      slug: 'acessorios-fitness',
      imagem: 'assets/acessorios.jpg'
    }
  ];

  readonly heroCapaView = computed<HeroCapaView | null>(() => {
    const prod = this.produtoCapa();
    const custom = this.capaCustom();

    if (prod) {
      return {
        slug: prod.slug,
        nome: prod.nome,
        imagem: custom?.imagem || prod.imagens?.[0] || '/assets/images/hero-powerfitness.jpg',
        precoAtual: prod.precoPromocional ?? prod.precoVenda,
        precoOriginal: prod.precoPromocional ? prod.precoVenda : undefined
      };
    }

    if (custom?.nome || custom?.imagem) {
      return {
        slug: custom.slug || '',
        nome: custom.nome || 'Coleção Cápsula',
        imagem: custom.imagem || '/assets/images/hero-powerfitness.jpg',
        precoAtual: custom.precoPromo ?? custom.preco ?? 0,
        precoOriginal: custom.precoPromo ? custom.preco : undefined
      };
    }

    return null;
  });
  

  ngOnInit(): void {
    this.catalogService.listarProdutos().subscribe({
      next: (produtos) => {
        const apenasDestaquesAdmin = produtos
          .filter((p) => p.ativo && p.destaqueHome)
          .slice(0, 4);

        this.produtosDestaque.set(
          apenasDestaquesAdmin.map((p, idx) => this.mapearParaVitrine(p, idx))
        );
        this.carregando.set(false);
      },
      error: () => {
        this.produtosDestaque.set([]);
        this.carregando.set(false);
      }
    });
  }

  private lerCapaLocal() {
  try {
    const raw = localStorage.getItem('pf_hero_cover_product');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
  }

  private mapearParaVitrine(produto: ProdutoResponse, index: number): ProdutoVitrineVM {
    const coresUnicas = Array.from(
      new Set(produto.variacoes.map((v) => v.cor).filter((c): c is string => !!c))
    );
    const tamanhosUnicos = Array.from(
      new Set(
        produto.variacoes
          .map((v) => v.tamanho || v.numeracao)
          .filter((t): t is string => !!t)
      )
    );

    const badgesPadrao = ['DESTAQUE', 'LANÇAMENTO', 'CURADORIA', 'EDIÇÃO LIMITADA'];
    let badge = badgesPadrao[index % badgesPadrao.length];
    if (produto.precoPromocional && produto.precoVenda > produto.precoPromocional) {
      const pct = Math.round((1 - produto.precoPromocional / produto.precoVenda) * 100);
      badge = `-${pct}% OFF`;
    }

    return {
      ...produto,
      badge,
      coresDisponiveis: coresUnicas.map((nome) => ({ nome, hex: this.resolverHexCor(nome) })),
      tamanhosDisponiveis: tamanhosUnicos,
      corSelecionada: coresUnicas[0] || '',
      tamanhoSelecionado: tamanhosUnicos[0] || ''
    };
  }

  selecionarCor(produto: ProdutoVitrineVM, cor: string): void {
    produto.corSelecionada = cor;
  }

  selecionarTamanho(produto: ProdutoVitrineVM, tamanho: string): void {
    produto.tamanhoSelecionado = tamanho;
  }

  comprarRapido(produto: ProdutoVitrineVM): void {
    const variacao: VariacaoResponse | undefined =
      produto.variacoes.find(
        (v) =>
          (!produto.corSelecionada || v.cor === produto.corSelecionada) &&
          (!produto.tamanhoSelecionado || (v.tamanho || v.numeracao) === produto.tamanhoSelecionado)
      ) || produto.variacoes[0];

    if (!variacao) {
      this.router.navigate(['/produto', produto.slug]);
      return;
    }

    this.cartService.adicionarItem(variacao.id, 1);
  }

  private resolverHexCor(nomeCor: string): string {
    const mapa: Record<string, string> = {
      ameixa: '#8A2256',
      vinho: '#4A112D',
      rose: '#C85A91',
      rosa: '#F2DCE4',
      preto: '#262224',
      offwhite: '#FAF7F8',
      branco: '#FFFFFF'
    };
    return mapa[nomeCor.toLowerCase().trim()] || '#8A2256';
  }
}