import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ProdutoResponse, VariacaoResponse } from '../../../core/models/api.models';
import { CartService } from '../../../core/services/cart.service';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPipe],
  templateUrl: './product-card.component.html',
  styleUrl: './product-card.component.scss'
})
export class ProductCardComponent implements OnChanges {
  private readonly cartService = inject(CartService);
  private readonly router = inject(Router);

  @Input({ required: true }) produto!: ProdutoResponse;
  @Input() badge?: string;
  @Output() comprado = new EventEmitter<ProdutoResponse>();

  cores: { nome: string; hex: string }[] = [];
  tamanhos: string[] = [];
  corSelecionada = '';
  tamanhoSelecionado = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['produto'] && this.produto) {
      const variacoes = this.produto.variacoes || [];
      const nomesCor = Array.from(
        new Set(variacoes.map((v) => v.cor).filter((c): c is string => !!c))
      );
      this.cores = nomesCor.map((nome) => ({
        nome,
        hex: this.resolverHexCor(nome)
      }));
      this.tamanhos = Array.from(
        new Set(
          variacoes
            .map((v) => v.tamanho || v.numeracao)
            .filter((t): t is string => !!t)
        )
      );
      this.corSelecionada = nomesCor[0] || '';
      this.tamanhoSelecionado = this.tamanhos[0] || '';
    }
  }

  selecionarCor(cor: string): void {
    this.corSelecionada = cor;
  }

  selecionarTamanho(tam: string): void {
    this.tamanhoSelecionado = tam;
  }

  comprar(): void {
    const variacoes = this.produto.variacoes || [];
    const variacao: VariacaoResponse | undefined =
      variacoes.find(
        (v) =>
          (!this.corSelecionada || v.cor === this.corSelecionada) &&
          (!this.tamanhoSelecionado || (v.tamanho || v.numeracao) === this.tamanhoSelecionado)
      ) || variacoes[0];

    if (!variacao) {
      this.router.navigate(['/produto', this.produto.slug]);
      return;
    }

    this.cartService.adicionarItem(variacao.id, 1);
    this.comprado.emit(this.produto);
  }

  private resolverHexCor(cor: string): string {
    const mapa: Record<string, string> = {
      ameixa: '#8A2256',
      vinho: '#4A112D',
      rose: '#C85A91',
      rosa: '#F2DCE4',
      preto: '#262224',
      'off-white': '#FAF7F8',
      offwhite: '#FAF7F8',
      branco: '#FFFFFF'
    };
    return mapa[cor.toLowerCase().trim()] || '#8A2256';
  }
}