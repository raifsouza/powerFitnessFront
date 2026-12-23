import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../../../core/services/api-config';

interface CupomApiResponse {
  id: number;
  codigo: string;
  tipo?: 'PERCENTUAL' | 'FIXO' | 'VALOR_FIXO' | string;
  tipoDesconto?: 'PERCENTUAL' | 'FIXO' | 'VALOR_FIXO' | string;
  valorDesconto: number;
  valorMinimoPedido?: number;
  pedidoMinimo?: number;
  usos?: number;
  quantidadeUtilizada?: number;
  limiteUsos?: number;
  usoMaximo?: number;
  validoAte: string | null;
  ativo: boolean;
}

interface CupomAdminCard {
  id: number;
  codigo: string;
  ativo: boolean;
  descontoLabel: string;
  tipoLabel: string;
  pedidoMinimo: number;
  usos: number;
  limiteUsos: number;
  validade: string;
}

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">CAMPANHAS COMERCIAIS</span>
        <h1>Cupons e Promoções</h1>
      </div>
      <button type="button" class="btn-adm-solid" (click)="formAberto.set(!formAberto())">
        + CRIAR CUPOM PROMOCIONAL
      </button>
    </div>

    @if (erro()) {
      <div class="pf-alert-card">
        <p class="danger-txt">{{ erro() }}</p>
      </div>
    }

    @if (formAberto()) {
      <form class="pf-coupon-form" (submit)="criarCupom($event)">
        <input type="text" [(ngModel)]="novoCodigo" name="novoCodigo" placeholder="CÓDIGO (ex.: VERAO20)" required />
        <select [(ngModel)]="novoTipo" name="novoTipo">
          <option value="PERCENTUAL">Percentual (%)</option>
          <option value="VALOR_FIXO">Valor fixo (R$)</option>
        </select>
        <input
          type="number"
          [(ngModel)]="novoValor"
          name="novoValor"
          step="0.01"
          min="0.01"
          [placeholder]="novoTipo === 'PERCENTUAL' ? '% desconto' : 'Desconto (R$)'"
          required
        />
        <input type="number" [(ngModel)]="novoMinimo" name="novoMinimo" step="0.01" min="0" placeholder="Pedido mínimo (R$)" required />
        <input type="number" [(ngModel)]="novoLimiteUsos" name="novoLimiteUsos" min="1" placeholder="Limite de usos" required />
        <input type="date" [(ngModel)]="novaValidade" name="novaValidade" required />
        <div class="pf-coupon-actions">
          <button type="submit" class="btn-adm-solid" [disabled]="salvando()">
            {{ salvando() ? 'Salvando...' : 'Salvar Cupom' }}
          </button>
          <button type="button" class="btn-adm-outline" [disabled]="salvando()" (click)="cancelarForm()">
            Cancelar
          </button>
        </div>
      </form>
    }

    @if (carregando()) {
      <div class="pf-alert-card">
        <p>Carregando cupons do banco...</p>
      </div>
    } @else {
      <div class="pf-coupons-grid">
        @for (cp of cupons(); track cp.id) {
          <article class="pf-coupon-card">
            <div class="pf-coupon-card__top">
              <div class="pf-coupon-title">
                <span class="cp-code">{{ cp.codigo }}</span>
                <span class="cp-status" [class.off]="!cp.ativo">{{ cp.ativo ? 'Ativo' : 'Inativo' }}</span>
              </div>
              <button type="button" class="btn-toggle-cp" (click)="alternarCupom(cp)">
                {{ cp.ativo ? 'Desativar' : 'Ativar' }}
              </button>
            </div>

            <div class="pf-coupon-discount">
              <strong>{{ cp.descontoLabel }}</strong>
              <span>({{ cp.tipoLabel }})</span>
            </div>

            <div class="pf-coupon-meta">
              <div>
                <small>Pedido Mínimo</small>
                <strong>{{ cp.pedidoMinimo | currency:'BRL' }}</strong>
              </div>
              <div>
                <small>Utilizações</small>
                <strong>{{ cp.usos }} / {{ cp.limiteUsos }}</strong>
              </div>
              <div>
                <small>Validade</small>
                <strong>{{ cp.validade }}</strong>
              </div>
            </div>
          </article>
        } @empty {
          <div class="pf-alert-card">
            <p>Nenhum cupom cadastrado no banco ainda.</p>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; h1 { font-size: 28px; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .btn-adm-solid { background: var(--pf-wine); color: #fff; border: none; border-radius: 9999px; padding: 12px 22px; font-size: 12px; font-weight: 700; cursor: pointer; &:disabled { opacity: 0.6; cursor: not-allowed; } }
    .btn-adm-outline { background: #fff; color: var(--pf-wine); border: 1px solid var(--pf-border); border-radius: 9999px; padding: 11px 18px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .pf-alert-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 18px; padding: 16px 20px; margin-bottom: 20px; }
    .danger-txt { color: #BE123C; font-size: 13px; font-weight: 600; }
    .pf-coupon-form { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #fff; border: 1px solid var(--pf-border); border-radius: 18px; padding: 18px; margin-bottom: 22px; input, select { height: 40px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 12px; background: #fff; color: var(--pf-wine); } }
    .pf-coupon-actions { grid-column: 1 / -1; display: flex; gap: 10px; flex-wrap: wrap; }
    .pf-coupons-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 22px; }
    .pf-coupon-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 24px; }
    .pf-coupon-card__top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .pf-coupon-title { display: flex; align-items: center; gap: 10px; }
    .cp-code { background: var(--pf-wine); color: #fff; font-weight: 700; font-size: 12.5px; letter-spacing: 0.08em; padding: 6px 14px; border-radius: 10px; }
    .cp-status { background: #DCFCE7; color: #15803d; font-size: 11.5px; font-weight: 700; padding: 4px 12px; border-radius: 9999px; &.off { background: #F3F4F6; color: #6B7280; } }
    .btn-toggle-cp { background: #fff; border: 1px solid var(--pf-border); border-radius: 9999px; padding: 7px 16px; font-size: 12px; font-weight: 600; color: var(--pf-wine); cursor: pointer; }
    .pf-coupon-discount { margin-bottom: 20px; strong { font-size: 22px; color: var(--pf-plum); } span { margin-left: 6px; font-size: 12.5px; color: rgba(74,17,45,0.6); } }
    .pf-coupon-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding-top: 16px; border-top: 1px solid var(--pf-border); small { display: block; font-size: 11px; color: rgba(74,17,45,0.55); margin-bottom: 4px; } strong { font-size: 13.5px; } }
    @media (max-width: 860px) { .pf-coupons-grid, .pf-coupon-form { grid-template-columns: 1fr; } }
  `]
})
export class AdminCouponsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  formAberto = signal(false);
  carregando = signal(true);
  salvando = signal(false);
  erro = signal<string | null>(null);

  novoCodigo = '';
  novoTipo: 'PERCENTUAL' | 'VALOR_FIXO' = 'PERCENTUAL';
  novoValor = 20;
  novoMinimo = 180;
  novoLimiteUsos = 300;
  novaValidade = '2026-12-31';

  cupons = signal<CupomAdminCard[]>([]);

  ngOnInit(): void {
    this.carregarCupons();
  }

  carregarCupons(): void {
    this.carregando.set(true);
    this.erro.set(null);

    this.http.get<CupomApiResponse[]>(`${this.baseUrl}/admin/coupons`).subscribe({
      next: (lista) => {
        this.cupons.set((lista ?? []).map(c => this.mapearCard(c)));
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar os cupons da API.');
        this.carregando.set(false);
      }
    });
  }

  criarCupom(e: Event): void {
    e.preventDefault();
    const cod = this.novoCodigo.trim().toUpperCase();
    const validoDeIso = new Date().toISOString();
    const validoAteIso = this.novaValidade
      ? `${this.novaValidade}T23:59:59-03:00`
      : '2026-12-31T23:59:59-03:00';
    const tipoNormalizado =
      this.novoTipo === 'VALOR_FIXO' || (this.novoTipo as string) === 'FIXO'
        ? 'VALOR_FIXO'
        : 'PERCENTUAL';

    if (!cod) return;

    this.salvando.set(true);
    this.erro.set(null);

    this.http
      .post<CupomApiResponse>(`${this.baseUrl}/admin/coupons`, {
        codigo: cod,
        tipoDesconto: tipoNormalizado,
        valorDesconto: Number(this.novoValor),
        valorMinimoPedido: Number(this.novoMinimo) || 0,
        usoMaximo: Number(this.novoLimiteUsos) || 300,
        validoDe: validoDeIso,
        validoAte: validoAteIso,
        ativo: true
      })
      .subscribe({
        next: (criado) => {
          this.cupons.update(lista => [this.mapearCard(criado), ...lista]);
          this.salvando.set(false);
          this.cancelarForm();
        },
        error: (err) => {
          this.salvando.set(false);
          this.erro.set(err?.error?.message || 'Falha ao salvar cupom na API.');
        }
      });
  }

  alternarCupom(cp: CupomAdminCard): void {
    this.erro.set(null);
    this.http.patch<CupomApiResponse>(`${this.baseUrl}/admin/coupons/${cp.id}/toggle`, {}).subscribe({
      next: (atualizado) => {
        this.cupons.update(lista =>
          lista.map(item => (item.id === cp.id ? this.mapearCard(atualizado) : item))
        );
      },
      error: () => {
        this.erro.set('Não foi possível alterar o status do cupom.');
      }
    });
  }

 cancelarForm(): void {
  this.novoCodigo = '';
  this.novoTipo = 'PERCENTUAL';
  this.novoValor = 20;
  this.novoMinimo = 180;
  this.novoLimiteUsos = 300;
  this.novaValidade = '2026-12-31';
  this.formAberto.set(false);
}

  private mapearCard(c: CupomApiResponse): CupomAdminCard {
    const tipo = (c.tipoDesconto ?? c.tipo ?? 'PERCENTUAL').toUpperCase();
    const isFixo = tipo === 'VALOR_FIXO' || tipo === 'FIXO';
    const descontoLabel = isFixo
      ? `R$ ${Number(c.valorDesconto).toFixed(2).replace('.', ',')} de desconto`
      : `${Number(c.valorDesconto)}% de desconto`;

    const pedidoMinimoRaw = c.valorMinimoPedido ?? c.pedidoMinimo ?? 0;
    const usosRaw = c.quantidadeUtilizada ?? c.usos ?? 0;
    const limiteRaw = c.usoMaximo ?? c.limiteUsos ?? 300;

    return {
      id: c.id,
      codigo: c.codigo,
      ativo: Boolean(c.ativo),
      descontoLabel,
      tipoLabel: isFixo ? 'Valor fixo' : 'Percentual',
      pedidoMinimo: Number(pedidoMinimoRaw),
      usos: Number(usosRaw),
      limiteUsos: Number(limiteRaw),
      validade: c.validoAte ? this.formatarDataBr(c.validoAte) : 'Sem validade'
    };
  }

 private formatarDataBr(isoDate: string): string {
    // Se vier exatamente YYYY-MM-DD (sem hora/offset), formata direto sem conversão de fuso
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      const [ano, mes, dia] = isoDate.split('-');
      return `${dia}/${mes}/${ano}`;
    }

    const data = new Date(isoDate);
    if (Number.isNaN(data.getTime())) {
      const [ano, mes, dia] = isoDate.slice(0, 10).split('-');
      return dia && mes && ano ? `${dia}-${mes}-${ano}` : isoDate;
    }

    const partes = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Belem',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).formatToParts(data);

    const dia = partes.find(p => p.type === 'day')?.value ?? '';
    const mes = partes.find(p => p.type === 'month')?.value ?? '';
    const ano = partes.find(p => p.type === 'year')?.value ?? '';
    return `${dia}/${mes}/${ano}`;
  }
}