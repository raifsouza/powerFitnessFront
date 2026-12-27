import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CatalogService } from '../../../core/services/catalog.service';
import { CartService } from '../../../core/services/cart.service';
import { ProdutoResponse } from '../../../core/models/api.models';

interface CategoriaFiltro {
  slug: string;
  label: string;
  subcategoria?: boolean;
  slugsEquivalentes: string[];
}

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, CurrencyPipe],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss'
})
export class CatalogComponent implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly cartService = inject(CartService);
  private readonly route = inject(ActivatedRoute);
  

  todosProdutos = signal<ProdutoResponse[]>([]);
  categoriaSelecionada = signal<string>('todos');
  tamanhoSelecionado = signal<string>('Todos');
  corSelecionada = signal<string>('');
  precoMaximo = signal<number>(400);
  ordenacao = signal<string>('destaques');
  termoBusca = signal<string>('');

  readonly categoriasFiltro: CategoriaFiltro[] = [
    { slug: 'todos', label: 'Todos', slugsEquivalentes: [] },
    {
      slug: 'roupas-femininas',
      label: 'Roupas Femininas',
      slugsEquivalentes: ['roupas-femininas', 'roupas-fitness', 'conjuntos', 'macacoes', 'bodys', 'blusas', 'calcas']
    },
    { slug: 'conjuntos', label: 'Conjuntos', subcategoria: true, slugsEquivalentes: ['conjuntos'] },
    { slug: 'macacoes', label: 'Macacões', subcategoria: true, slugsEquivalentes: ['macacoes'] },
    { slug: 'bodys', label: 'Bodys', subcategoria: true, slugsEquivalentes: ['bodys'] },
    { slug: 'blusas', label: 'Blusas', subcategoria: true, slugsEquivalentes: ['blusas'] },
    { slug: 'calcas', label: 'Calças', subcategoria: true, slugsEquivalentes: ['calcas'] },
    {
      slug: 'calcados-femininos',
      label: 'Calçados Femininos',
      slugsEquivalentes: ['calcados-femininos', 'calcados-fitness', 'calcados', 'calcado', 'tenis']
    },
    {
      slug: 'acessorios',
      label: 'Acessórios',
      slugsEquivalentes: ['acessorios', 'acessorios-fitness']
    }
  ];

  readonly tamanhosOpcoes = ['Todos', 'P', 'M', 'G', '36', '37', '38', 'Único'];

  readonly coresPalette = [
    { nome: 'Ameixa', hex: '#8A2256' },
    { nome: 'Rose', hex: '#C85A91' },
    { nome: 'Vinho', hex: '#4A112D' },
    { nome: 'Rosa', hex: '#F2DCE4' },
    { nome: 'Preto', hex: '#262224' }
  ];

  produtosFiltrados = computed(() => {
    const catSlug = this.categoriaSelecionada();
    const tam = this.tamanhoSelecionado();
    const cor = this.corSelecionada().toLowerCase();
    const maxPreco = this.precoMaximo();
    const busca = this.termoBusca().trim().toLowerCase();
    const ordem = this.ordenacao();

    const catObj = this.categoriasFiltro.find(
    c => c.slug === catSlug || c.slugsEquivalentes.includes(catSlug)
    );

    let lista = this.todosProdutos().filter(p => {
      const precoEfetivo = p.precoPromocional ?? p.precoVenda;
      if (precoEfetivo > maxPreco) return false;

      if (catSlug !== 'todos' && catObj) {
        const pSlug = this.normalizar(p.categoriaSlug || '');
        const pNome = this.normalizar(p.categoriaNome || '');
        const bateu = catObj.slugsEquivalentes.some(s => {
        const sNorm = this.normalizar(s);
        const sEspaco = sNorm.replace(/-/g, ' ');
            return pSlug.includes(sNorm) || pNome.includes(sEspaco);
        });
        if (!bateu) return false;
      }

      if (busca && !p.nome.toLowerCase().includes(busca) && !(p.descricao || '').toLowerCase().includes(busca)) {
        return false;
      }

      if (tam !== 'Todos') {
        const temTam = p.variacoes.some(v => (v.tamanho || v.numeracao || '').toUpperCase() === tam.toUpperCase());
        if (!temTam) return false;
      }

      if (cor) {
        const temCor = p.variacoes.some(v => (v.cor || '').toLowerCase().includes(cor));
        if (!temCor) return false;
      }

      return true;
    });

    if (ordem === 'menor-preco') {
      lista = [...lista].sort((a, b) => (a.precoPromocional ?? a.precoVenda) - (b.precoPromocional ?? b.precoVenda));
    } else if (ordem === 'maior-preco') {
      lista = [...lista].sort((a, b) => (b.precoPromocional ?? b.precoVenda) - (a.precoPromocional ?? a.precoVenda));
    }

    return lista;
  });

 ngOnInit(): void {
  this.route.queryParams.subscribe(params => {
    if (params['categoria']) {
      const catParam = String(params['categoria']).toLowerCase();
      const encontrada = this.categoriasFiltro.find(
        c => c.slug === catParam || c.slugsEquivalentes.includes(catParam)
      );
      this.categoriaSelecionada.set(encontrada ? encontrada.slug : catParam);
    } else {
      this.categoriaSelecionada.set('todos');
    }

    if (params['q']) {
      this.termoBusca.set(params['q']);
    } else {
      this.termoBusca.set('');
    }
  });

  this.catalogService.listarProdutos().subscribe({
    next: (produtos) => this.todosProdutos.set(produtos)
  });
}

  limparFiltros(): void {
    this.categoriaSelecionada.set('todos');
    this.tamanhoSelecionado.set('Todos');
    this.corSelecionada.set('');
    this.precoMaximo.set(400);
    this.termoBusca.set('');
    this.ordenacao.set('destaques');
  }

  private normalizar(texto: string): string {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos e cedilha (ç -> c)
    .trim();
}

  comprarVariacaoInicial(produto: ProdutoResponse): void {
    const primeira = produto.variacoes.find(v => v.ativo) || produto.variacoes[0];
    if (primeira) {
      this.cartService.adicionarItem(primeira.id, 1);
    }
  }
}