import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AdminService } from '../../../../core/services/admin.service';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { DashboardResumoResponse } from '../../../../core/models/api.models';

interface StatusTileView {
  label: string;
  qtd: number;
  bg: string;
  border: string;
  color: string;
}

interface AlertaReposicaoView {
  variacaoId?: number;
  sku: string;
  produto: string;
  variacao: string;
  statusTexto: string;
  semEstoque: boolean;
}

type DashboardApiExtendido = DashboardResumoResponse & {
  alertas?: AlertaReposicaoView[];
};

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, CurrencyPipe],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">VISÃO GERAL DA OPERAÇÃO</span>
        <h1>Dashboard Comercial e Operacional</h1>
      </div>
      <div class="pf-adm-head__btns">
        <a routerLink="/admin/pedidos" class="btn-adm-outline">Gerenciar Pedidos</a>
        <a routerLink="/admin/produtos" class="btn-adm-solid">+ Novo Produto</a>
      </div>
    </div>

    @if (carregando()) {
      <section class="pf-panel">
        <p>Carregando indicadores do dashboard...</p>
      </section>
    } @else if (erro()) {
      <section class="pf-panel">
        <p class="danger-text">{{ erro() }}</p>
        <button type="button" class="btn-adm-outline" (click)="carregarDashboard()">Tentar novamente</button>
      </section>
    } @else if (resumo(); as data) {
      <div class="pf-kpi-grid">
        <div class="pf-kpi-card">
          <div class="pf-kpi-card__top">
            <span>Faturamento do Dia</span>
            <span class="pill-green">{{ formatarVariacao(data.variacaoDiaPct) }}</span>
          </div>
          <strong>{{ data.faturamentoDia | currency:'BRL' }}</strong>
          <small>{{ data.pedidosAprovadosHoje }} pedidos aprovados hoje</small>
        </div>

        <div class="pf-kpi-card">
          <div class="pf-kpi-card__top">
            <span>Faturamento do Mês</span>
            <span class="pill-green">{{ formatarVariacao(data.variacaoMesPct) }}</span>
          </div>
          <strong class="plum">{{ data.faturamentoMes | currency:'BRL' }}</strong>
          <small>Meta mensal: {{ data.metaMensal | currency:'BRL' }} ({{ percentualMeta(data) }}%)</small>
        </div>

        <div class="pf-kpi-card">
          <div class="pf-kpi-card__top">
            <span>Quantidade de Pedidos</span>
            <span class="pill-blush">Mês Atual</span>
          </div>
          <strong>{{ data.quantidadePedidosMes }} pedidos</strong>
          <small>Dados consolidados do período</small>
        </div>

        <div class="pf-kpi-card">
          <div class="pf-kpi-card__top">
            <span>Ticket Médio</span>
            <span class="pill-blush">Mês Atual</span>
          </div>
          <strong>{{ data.ticketMedio | currency:'BRL' }}</strong>
          <small>Valor médio por pedido aprovado</small>
        </div>
      </div>

      <section class="pf-panel">
        <h2>STATUS OPERACIONAL E FINANCEIRO DOS PEDIDOS</h2>
        <div class="pf-status-grid">
          @for (st of statusCards(); track st.label) {
            <div class="pf-status-tile" [style.border-color]="st.border" [style.background]="st.bg">
              <span [style.color]="st.color">{{ st.label }}</span>
              <strong>{{ st.qtd }}</strong>
            </div>
          }
        </div>
      </section>

      <section class="pf-panel">
        <div class="pf-panel__header">
          <div>
            <h2>Evolução de Vendas (Últimos 7 dias)</h2>
            <p>Receita diária aprovada via PIX e Cartão</p>
          </div>
          <span class="pill-blush">Total 7d: {{ total7Dias() | currency:'BRL':'symbol':'1.0-0' }}</span>
        </div>

        <div class="pf-bars-chart">
          @for (d of vendas7Dias(); track d.dia) {
            <div class="pf-bar-col">
              <span class="pf-bar-val">{{ d.labelValor }}</span>
              <div class="pf-bar-track">
                <div class="pf-bar-fill" [style.height.%]="d.pct"></div>
              </div>
              <small>{{ d.dia }}</small>
            </div>
          }
        </div>

        <h3 class="pf-sub-label">PRODUTOS MAIS VENDIDOS NO MÊS</h3>
        <div class="pf-top-products">
          @for (item of data.maisVendidos; track item.posicao) {
            <div class="pf-top-row">
              <strong>{{ item.posicao }}. {{ item.nome }}</strong>
              <span>{{ item.quantidade }} un. • <strong>{{ item.receita | currency:'BRL' }}</strong></span>
            </div>
          } @empty {
            <div class="pf-top-row">
              <span>Nenhuma venda aprovada registrada no mês ainda.</span>
            </div>
          }
        </div>
      </section>
    }

    <section class="pf-panel">
      <div class="pf-panel__header">
        <div>
          <h2>Alertas de Reposição</h2>
          <p>Variações abaixo do estoque mínimo ou esgotadas</p>
        </div>
        <span class="pill-blush">{{ alertas().length }} alertas</span>
      </div>

      @if (alertas().length === 0) {
        <p>Nenhuma variação com alerta de reposição no momento.</p>
      } @else {
        <div class="pf-alerts-list">
          @for (al of alertas(); track al.sku) {
            <div class="pf-alert-card" [class.esgotado]="al.semEstoque">
              <div>
                <div class="pf-alert-meta">
                  <span class="sku-tag">{{ al.sku }}</span>
                  <strong [class.danger-text]="al.semEstoque">{{ al.statusTexto }}</strong>
                </div>
                <h3>{{ al.produto }}</h3>
                <p>{{ al.variacao }}</p>
              </div>
              <button
                type="button"
                class="btn-repor"
                [disabled]="!al.variacaoId || repondoSku() === al.sku"
                (click)="reporRapido(al)"
              >
                {{ repondoSku() === al.sku ? 'Repondo...' : '+ Repor' }}
              </button>
            </div>
          }
        </div>
      }

      <a routerLink="/admin/estoque" class="pf-full-link">Ver Controle Completo de Estoque →</a>
    </section>
  `,
  styles: [`
    .pf-adm-head {
      display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 24px; flex-wrap: wrap;
      h1 { font-size: 28px; }
      &__btns { display: flex; gap: 10px; }
    }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .btn-adm-outline {
      padding: 11px 20px; border-radius: 9999px; background: #fff; border: 1px solid var(--pf-border);
      color: var(--pf-wine); text-decoration: none; font-size: 12.5px; font-weight: 600; cursor: pointer;
    }
    .btn-adm-solid {
      padding: 11px 22px; border-radius: 9999px; background: var(--pf-plum); color: #fff;
      text-decoration: none; font-size: 12.5px; font-weight: 700; border: none; cursor: pointer;
    }
    .pf-kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin-bottom: 22px; }
    .pf-kpi-card {
      background: #fff; border: 1px solid var(--pf-border); border-radius: 20px; padding: 22px 24px;
      &__top { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: rgba(74,17,45,0.72); margin-bottom: 10px; }
      strong { display: block; font-size: 30px; font-weight: 700; margin-bottom: 8px; &.plum { color: var(--pf-plum); } }
      small { font-size: 12px; color: rgba(74,17,45,0.55); }
    }
    .pill-green { background: #DCFCE7; color: #15803d; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; }
    .pill-blush { background: #FCE7F3; color: var(--pf-plum); font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; }
    .pf-panel {
      background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 24px; margin-bottom: 22px;
      h2 { font-size: 18px; margin-bottom: 4px; }
      p { font-size: 12.5px; color: rgba(74,17,45,0.62); }
      &__header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    }
    .pf-status-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-top: 14px; }
    .pf-status-tile { border: 1px solid; border-radius: 14px; padding: 14px 16px; span { display: block; font-size: 11.5px; font-weight: 700; margin-bottom: 4px; } strong { font-size: 22px; } }
    .pf-bars-chart { display: grid; grid-template-columns: repeat(7, 1fr); gap: 14px; align-items: end; padding: 18px 0 12px; border-bottom: 1px solid var(--pf-border); }
    .pf-bar-col { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .pf-bar-val { font-size: 11.5px; font-weight: 700; }
    .pf-bar-track { width: 44px; height: 140px; display: flex; align-items: flex-end; }
    .pf-bar-fill { width: 100%; border-radius: 10px 10px 0 0; background: linear-gradient(180deg, #C85A91 0%, #4A112D 100%); }
    .pf-bar-col small { font-size: 11.5px; color: rgba(74,17,45,0.6); }
    .pf-sub-label { font-size: 11px; letter-spacing: 0.1em; color: rgba(74,17,45,0.6); margin: 18px 0 12px; }
    .pf-top-products { display: flex; flex-direction: column; gap: 8px; }
    .pf-top-row { background: #FAF5F7; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; font-size: 13px; }
    .pf-alerts-list { display: flex; flex-direction: column; gap: 12px; }
    .pf-alert-card {
      border: 1.5px solid #FDE68A; background: #FFFDF5; border-radius: 16px; padding: 16px 20px;
      display: flex; justify-content: space-between; align-items: center;
      &.esgotado { border-color: #FECACA; background: #FFF5F5; }
      h3 { font-size: 15px; margin: 6px 0 2px; }
      p { font-size: 12px; }
    }
    .pf-alert-meta { display: flex; align-items: center; gap: 10px; font-size: 11px; font-weight: 700; }
    .sku-tag { background: #F4EFF1; padding: 3px 8px; border-radius: 6px; }
    .danger-text { color: #BE123C; }
    .btn-repor {
      background: var(--pf-plum); color: #fff; border: none; border-radius: 10px; padding: 10px 18px;
      font-size: 12.5px; font-weight: 700; cursor: pointer;
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }
    .pf-full-link { display: block; text-align: center; margin-top: 16px; padding: 12px; border: 1px solid var(--pf-border); border-radius: 9999px; text-decoration: none; color: var(--pf-wine); font-size: 12.5px; font-weight: 600; }
    @media (max-width: 900px) { .pf-kpi-grid, .pf-status-grid { grid-template-columns: 1fr 1fr; } }
  `]
})
export class AdminDashboardComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  readonly resumo = signal<DashboardApiExtendido | null>(null);
  readonly carregando = signal<boolean>(true);
  readonly erro = signal<string | null>(null);
  readonly repondoSku = signal<string | null>(null);
  readonly alertas = signal<AlertaReposicaoView[]>([]);

  readonly statusCards = computed<StatusTileView[]>(() => {
    const st = this.resumo()?.statusPedidos;
    return [
      { label: 'Pendentes', qtd: st?.pendentes ?? 0, bg: '#FFFBEB', border: '#FDE68A', color: '#B45309' },
      { label: 'Pagos (Aprovados)', qtd: st?.pagos ?? 0, bg: '#ECFDF5', border: '#A7F3D0', color: '#047857' },
      { label: 'Em Separação', qtd: st?.emSeparacao ?? 0, bg: '#FDF2F8', border: '#FBCFE8', color: '#9D174D' },
      { label: 'Enviados', qtd: st?.enviados ?? 0, bg: '#F0F9FF', border: '#BAE6FD', color: '#0369A1' },
      { label: 'Entregues', qtd: st?.entregues ?? 0, bg: '#FAF5F7', border: '#E9D5FF', color: '#4A112D' }
    ];
  });

  readonly vendas7Dias = computed(() => {
    const lista = this.resumo()?.evolucao7Dias ?? [];
    const maiorValor = Math.max(...lista.map((i) => Number(i.valor) || 0), 1);
    return lista.map((item) => {
      const valor = Number(item.valor) || 0;
      return {
        dia: item.dia,
        labelValor:
          valor >= 1000
            ? `R$${(valor / 1000).toFixed(1)}k`
            : `R$${valor.toFixed(0)}`,
        pct: Math.round((valor / maiorValor) * 100)
      };
    });
  });

  readonly total7Dias = computed(() =>
    (this.resumo()?.evolucao7Dias ?? []).reduce((acc, item) => acc + (Number(item.valor) || 0), 0)
  );

  ngOnInit(): void {
    this.carregarDashboard();
  }

  carregarDashboard(): void {
    this.carregando.set(true);
    this.erro.set(null);

    this.adminService.obterDashboard().subscribe({
      next: (dados: DashboardApiExtendido) => {
        this.resumo.set(dados);
        this.alertas.set(dados?.alertas ?? []);
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar os dados do dashboard na API.');
        this.carregando.set(false);
      }
    });
  }

  percentualMeta(data: DashboardApiExtendido): number {
    const meta = Number(data.metaMensal) || 0;
    if (meta <= 0) return 0;
    return Math.round(((Number(data.faturamentoMes) || 0) / meta) * 100);
  }

  formatarVariacao(valor?: number): string {
    const num = Number(valor) || 0;
    return `${num >= 0 ? '+' : ''}${num.toFixed(1)}%`;
  }

  reporRapido(alerta: AlertaReposicaoView): void {
    if (!alerta.variacaoId) {
      this.erro.set(`Variação não identificada para o SKU ${alerta.sku}.`);
      return;
    }

    this.repondoSku.set(alerta.sku);
    this.erro.set(null);

    this.http
      .post(`${this.baseUrl}/admin/inventory/movements`, {
        variacaoId: alerta.variacaoId,
        tipo: 'ENTRADA',
        quantidade: 10,
        motivo: 'Reposição rápida via dashboard'
      })
      .subscribe({
        next: () => {
          this.repondoSku.set(null);
          this.carregarDashboard();
        },
        error: (err) => {
          this.repondoSku.set(null);
          this.erro.set(
            err?.error?.message || `Falha ao registrar reposição para o SKU ${alerta.sku}.`
          );
        }
      });
  }
}