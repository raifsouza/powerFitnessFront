import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { AdminService } from '../../../../core/services/admin.service';
import { DashboardResumoResponse, PedidoResponse } from '../../../../core/models/api.models';

interface VendaCanalResumo {
  metodo?: string;
  metodoPagamento?: string;
  canal?: string;
  quantidadePedidos?: number;
  pedidos?: number;
  receitaBruta?: number;
  descontos?: number;
  receitaLiquida?: number;
}

interface RelatorioVendasResponse {
  receitaBruta?: number;
  descontos?: number;
  receitaLiquida?: number;
  ticketMedio?: number;
  totalPedidos?: number;
  taxaAprovacaoPixPct?: number;
  taxaAprovacaoCartaoPct?: number;
  porCanal?: VendaCanalResumo[];
  canais?: VendaCanalResumo[];
}

interface ProdutoSaidaItem {
  produtoId?: number;
  sku?: string;
  nome?: string;
  nomeProduto?: string;
  quantidade?: number;
  quantidadeVendida?: number;
  receita?: number;
  receitaTotal?: number;
}

interface RelatorioProdutosSaidaResponse {
  maisVendidos?: ProdutoSaidaItem[];
  menosVendidos?: ProdutoSaidaItem[];
  maiorGiro?: string;
  menorSaida?: string;
}

interface EstoqueRelatorioItem {
  sku?: string;
  produto?: string;
  variacao?: string;
  saldoDisponivel?: number;
  saldoReservado?: number;
  estoqueMinimo?: number;
  entradas?: number;
  saidas?: number;
}

interface RelatorioCancelamentosEstornosResponse {
  totalCancelados?: number;
  totalEstornados?: number;
  valorCancelado?: number;
  valorEstornado?: number;
  motivos?: Array<{ motivo?: string; quantidade?: number; valor?: number }>;
}

type PedidoEstendido = PedidoResponse & {
  metodoPagamento?: string;
  formaPagamento?: string;
  meioPagamento?: string;
  valorDesconto?: number;
  desconto?: number;
  valorDescontoCupom?: number;
  subtotal?: number;
  valorTotal?: number;
};

type AbaRelatorio = 'vendas' | 'ranking' | 'estoque' | 'cancelamentos';

@Component({
  selector: 'app-admin-reports',
  standalone: true,
  imports: [ CommonModule, FormsModule, CurrencyPipe ],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">INTELIGÊNCIA COMERCIAL</span>
        <h1>Relatórios Gerenciais</h1>
      </div>
      <div class="pf-adm-head__btns">
        <select class="pf-date-input" [ngModel]="dataInicio()" (ngModelChange)="dataInicio.set($event)">
          <option value="">Início padrão</option>
          <option [value]="ultimos7Dias()">Últimos 7 dias</option>
          <option [value]="ultimos30Dias()">Últimos 30 dias</option>
        </select>
        <input type="date" class="pf-date-input" [ngModel]="dataFim()" (ngModelChange)="dataFim.set($event)" />
        <button type="button" class="btn-adm-outline" (click)="carregarRelatorios()">Atualizar</button>
        <button type="button" class="btn-adm-outline" (click)="exportarCsvBackend()">↓ CSV Oficial</button>
        <button type="button" class="btn-adm-solid" (click)="exportarPdf()">↓ Exportar PDF</button>
      </div>
    </div>

    <div class="pf-subtabs">
      <button type="button" class="pf-subtab" [class.active]="aba() === 'vendas'" (click)="aba.set('vendas')">
        Vendas &amp; Faturamento
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'ranking'" (click)="aba.set('ranking')">
        Mais Vendidos vs. Menor Saída
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'estoque'" (click)="aba.set('estoque')">
        Estoque &amp; Movimentação
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'cancelamentos'" (click)="aba.set('cancelamentos')">
        Cancelamentos &amp; Estornos
      </button>
    </div>

    @if (carregando()) {
      <div class="pf-panel">
        <p>Carregando dados gerenciais...</p>
      </div>
    } @else if (erro()) {
      <div class="pf-panel">
        <p class="danger-text">{{ erro() }}</p>
        <button type="button" class="btn-adm-outline" (click)="carregarRelatorios()">Tentar novamente</button>
      </div>
    } @else if (aba() === 'vendas') {
      <div class="pf-panel">
        <h2>Faturamento Consolidado</h2>
        <div class="pf-metrics-3">
          <div class="metric-box">
            <small>Receita Bruta</small>
            <strong>{{ receitaBruta() | currency:'BRL' }}</strong>
          </div>
          <div class="metric-box">
            <small>Descontos (Cupons)</small>
            <strong class="rose-val">- {{ descontos() | currency:'BRL' }}</strong>
          </div>
          <div class="metric-box">
            <small>Receita Líquida Aprovada</small>
            <strong class="green-val">{{ receitaLiquida() | currency:'BRL' }}</strong>
          </div>
        </div>

        <!-- <p class="pf-mt">
          Aprovação PIX: <strong>{{ taxaPixEfetiva() | number:'1.1-1' }}%</strong> •
          Cartão: <strong>{{ taxaCartaoEfetiva() | number:'1.1-1' }}%</strong> •
          Pedidos: <strong>{{ totalPedidosEfetivo() }}</strong>
        </p> -->

        @if (canaisEfetivos().length) {
          <h3 class="pf-sub-title">Detalhamento por Canal</h3>
          <div class="pf-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>CANAL</th>
                  <th>PEDIDOS</th>
                  <th>BRUTO</th>
                  <th>DESCONTOS</th>
                  <th>LÍQUIDO</th>
                </tr>
              </thead>
              <tbody>
                @for (c of canaisEfetivos(); track (c.metodo || c.metodoPagamento || c.canal || $index)) {
                  <tr>
                    <td><strong>{{ c.metodo || c.metodoPagamento || c.canal || '—' }}</strong></td>
                    <td>{{ c.quantidadePedidos ?? c.pedidos ?? 0 }}</td>
                    <td>{{ (c.receitaBruta ?? 0) | currency:'BRL' }}</td>
                    <td class="rose-val">- {{ (c.descontos ?? 0) | currency:'BRL' }}</td>
                    <td><strong>{{ (c.receitaLiquida ?? 0) | currency:'BRL' }}</strong></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    } @else if (aba() === 'ranking') {
      <div class="pf-panel">
        <h2>Mais Vendidos vs. Menor Saída</h2>
        <div class="pf-metrics-2">
          <div>
            <h3 class="pf-sub-title">Mais Vendidos</h3>
            <div class="pf-top-list">
              @for (item of maisVendidosLista(); track (item.sku || item.nome || $index)) {
                <div class="pf-top-row">
                  <strong>{{ $index + 1 }}. {{ item.nome || item.nomeProduto || item.sku }}</strong>
                  <span>{{ item.quantidadeVendida ?? item.quantidade ?? 0 }} un. • <strong>{{ (item.receitaTotal ?? item.receita ?? 0) | currency:'BRL' }}</strong></span>
                </div>
              } @empty {
                <p>Sem dados de vendas no período.</p>
              }
            </div>
          </div>

          <div>
            <h3 class="pf-sub-title">Menor Saída</h3>
            <div class="pf-top-list">
              @for (item of produtosMov()?.menosVendidos ?? []; track (item.sku || item.nome || $index)) {
                <div class="pf-top-row">
                  <strong>{{ $index + 1 }}. {{ item.nome || item.nomeProduto || item.sku }}</strong>
                  <span>{{ item.quantidadeVendida ?? item.quantidade ?? 0 }} un.</span>
                </div>
              } @empty {
                <p>{{ produtosMov()?.menorSaida || 'Sem produtos de baixa saída registrados.' }}</p>
              }
            </div>
          </div>
        </div>
      </div>
    } @else if (aba() === 'estoque') {
      <div class="pf-panel">
        <h2>Posição e Movimentação de Estoque</h2>
        <div class="pf-table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>PRODUTO / VARIAÇÃO</th>
                <th>DISPONÍVEL</th>
                <th>RESERVADO</th>
                <th>MÍNIMO</th>
                <th>ENTRADAS / SAÍDAS</th>
              </tr>
            </thead>
            <tbody>
              @for (it of estoqueRelatorio(); track (it.sku || $index)) {
                <tr>
                  <td><strong>{{ it.sku || '—' }}</strong></td>
                  <td>{{ it.produto || '—' }} <small>{{ it.variacao || '' }}</small></td>
                  <td>{{ it.saldoDisponivel ?? 0 }}</td>
                  <td>{{ it.saldoReservado ?? 0 }}</td>
                  <td>{{ it.estoqueMinimo ?? 0 }}</td>
                  <td>+{{ it.entradas ?? 0 }} / -{{ it.saidas ?? 0 }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">Nenhuma movimentação encontrada no período.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else {
      <div class="pf-panel">
        <h2>Cancelamentos e Estornos</h2>
        <div class="pf-metrics-4">
          <div class="metric-box">
            <small>Pedidos Cancelados</small>
            <strong class="rose-val">{{ cancelamentos()?.totalCancelados ?? 0 }}</strong>
          </div>
          <div class="metric-box">
            <small>Valor Cancelado</small>
            <strong>{{ (cancelamentos()?.valorCancelado ?? 0) | currency:'BRL' }}</strong>
          </div>
          <div class="metric-box">
            <small>Pagamentos Estornados</small>
            <strong class="rose-val">{{ cancelamentos()?.totalEstornados ?? 0 }}</strong>
          </div>
          <div class="metric-box">
            <small>Valor Estornado</small>
            <strong>{{ (cancelamentos()?.valorEstornado ?? 0) | currency:'BRL' }}</strong>
          </div>
        </div>

        @if (cancelamentos()?.motivos?.length) {
          <h3 class="pf-sub-title">Motivos Registrados</h3>
          <div class="pf-top-list">
            @for (m of cancelamentos()!.motivos!; track (m.motivo || $index)) {
              <div class="pf-top-row">
                <strong>{{ m.motivo || 'Não informado' }}</strong>
                <span>{{ m.quantidade ?? 0 }} caso(s) • <strong>{{ (m.valor ?? 0) | currency:'BRL' }}</strong></span>
              </div>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; h1 { font-size: 28px; } &__btns { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .pf-date-input { background: #fff; border: 1px solid var(--pf-border); border-radius: 12px; padding: 9px 12px; font-size: 12.5px; color: var(--pf-wine); }
    .btn-adm-outline { background: #fff; color: var(--pf-wine); border: 1px solid var(--pf-border); border-radius: 14px; padding: 10px 16px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .btn-adm-solid { background: var(--pf-plum); color: #fff; border: none; border-radius: 14px; padding: 10px 18px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
    .danger-text { color: #BE123C; font-weight: 600; margin-bottom: 12px; }
    .pf-subtabs { display: flex; gap: 10px; margin-bottom: 22px; flex-wrap: wrap; }
    .pf-subtab { padding: 10px 20px; border-radius: 9999px; border: 1px solid var(--pf-border); background: #fff; color: var(--pf-wine); font-size: 12.5px; font-weight: 700; cursor: pointer; &.active { background: var(--pf-plum); color: #fff; border-color: var(--pf-plum); } }
    .pf-panel { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 24px; h2 { font-size: 18px; margin-bottom: 18px; } p { font-size: 13.5px; } }
    .pf-sub-title { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(74,17,45,0.65); margin: 20px 0 12px; }
    .pf-metrics-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .pf-metrics-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
    .pf-metrics-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
    .metric-box { border: 1px solid var(--pf-border); border-radius: 16px; padding: 18px 20px; small { display: block; font-size: 12px; color: rgba(74,17,45,0.6); margin-bottom: 6px; } strong { font-size: 22px; } .rose-val { color: var(--pf-rose); } .green-val { color: #15803d; } }
    .pf-table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 12px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 14px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; small { display: block; color: rgba(74,17,45,0.6); } }
    .pf-top-list { display: flex; flex-direction: column; gap: 8px; }
    .pf-top-row { background: #FAF5F7; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; font-size: 13px; gap: 12px; }
    .pf-mt { margin-top: 16px; }
    @media (max-width: 960px) { .pf-metrics-4 { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 860px) { .pf-metrics-3, .pf-metrics-2 { grid-template-columns: 1fr; } }
  `]
})
export class AdminReportsComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  aba = signal<AbaRelatorio>('vendas');
  dataInicio = signal<string>('');
  dataFim = signal<string>('');
  carregando = signal<boolean>(true);
  erro = signal<string | null>(null);

  dashboard = signal<DashboardResumoResponse | null>(null);
  vendas = signal<RelatorioVendasResponse | null>(null);
  produtosMov = signal<RelatorioProdutosSaidaResponse | null>(null);
  estoqueRelatorio = signal<EstoqueRelatorioItem[]>([]);
  cancelamentos = signal<RelatorioCancelamentosEstornosResponse | null>(null);
  pedidos = signal<PedidoEstendido[]>([]);

  

  readonly canaisEfetivos = computed<VendaCanalResumo[]>(() => {
    const apiCanais = this.vendas()?.porCanal ?? this.vendas()?.canais ?? [];
    if (apiCanais.length > 0) return apiCanais;

    const mapa = new Map<string, VendaCanalResumo>();
    for (const p of this.pedidos()) {
      const metodo = (p.metodoPagamento || 'PIX').toUpperCase();
      const atual = mapa.get(metodo) ?? {
        metodo,
        quantidadePedidos: 0,
        receitaBruta: 0,
        descontos: 0,
        receitaLiquida: 0
      };
      const total = Number(p.valorTotal) || 0;
      const desc = Number(p.valorDesconto) || 0;
      atual.quantidadePedidos = (atual.quantidadePedidos ?? 0) + 1;
      atual.receitaBruta = (atual.receitaBruta ?? 0) + total + desc;
      atual.descontos = (atual.descontos ?? 0) + desc;
      if (this.isPedidoAprovado(p)) {
        atual.receitaLiquida = (atual.receitaLiquida ?? 0) + total;
      }
      mapa.set(metodo, atual);
    }

    return Array.from(mapa.values());
  });

  readonly descontos = computed<number>(() => {
  const apiDesc = Number(this.vendas()?.descontos ?? 0);
  if (apiDesc > 0) return apiDesc;
  return this.pedidos().reduce((acc, p) => acc + this.obterDescontoPedido(p), 0);
});

readonly taxaPixEfetiva = computed<number>(() => {
  const apiVal = this.vendas()?.taxaAprovacaoPixPct;
  if (typeof apiVal === 'number' && apiVal > 0) return apiVal;
  return this.calcularTaxaPorMetodo('PIX');
});

readonly taxaCartaoEfetiva = computed<number>(() => {
  const apiVal = this.vendas()?.taxaAprovacaoCartaoPct;
  if (typeof apiVal === 'number' && apiVal > 0) return apiVal;
  return this.calcularTaxaPorMetodo('CARTAO');
});

  readonly totalPedidosEfetivo = computed<number>(() => {
    const apiTotal = this.vendas()?.totalPedidos;
    if (typeof apiTotal === 'number' && apiTotal > 0) return apiTotal;
    return this.pedidos().length;
  });


  readonly receitaLiquida = computed<number>(
    () => Number(this.vendas()?.receitaLiquida ?? this.dashboard()?.faturamentoMes ?? 0)
  );

  readonly receitaBruta = computed<number>(
    () => Number(this.vendas()?.receitaBruta ?? this.receitaLiquida() + this.descontos())
  );

  readonly maisVendidosLista = computed<ProdutoSaidaItem[]>(() => {
    const apiLista = this.produtosMov()?.maisVendidos;
    if (apiLista && apiLista.length > 0) return apiLista;
    return (this.dashboard()?.maisVendidos ?? []).map((m) => ({
      nome: m.nome,
      quantidade: m.quantidade,
      receita: m.receita
    }));
  });

  ngOnInit(): void {
    this.carregarRelatorios();
  }

  ultimos7Dias(): string {
    return this.isoDiasAtras(7);
  }

  ultimos30Dias(): string {
    return this.isoDiasAtras(30);
  }

  private isoDiasAtras(dias: number): string {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return d.toISOString().slice(0, 10);
  }

  private buildParams(): HttpParams {
    let params = new HttpParams();
    if (this.dataInicio()) params = params.set('dataInicio', this.dataInicio());
    if (this.dataFim()) params = params.set('dataFim', this.dataFim());
    return params;
  }

  private isPedidoAprovado(p: PedidoEstendido): boolean {
    const pay = (p.statusPagamento || '').toUpperCase();
    const ord = (p.statusPedido || '').toUpperCase();
    return pay === 'APROVADO' || pay === 'PAGO' || ord === 'PAGO' || ord === 'ENTREGUE';
  }

  private calcularTaxaPorMetodo(alvo: 'PIX' | 'CARTAO'): number {
    const lista = this.pedidos().filter((p) => {
      const m = (p.metodoPagamento || '').toUpperCase();
      return alvo === 'PIX'
        ? m.includes('PIX')
        : m.includes('CART') || m.includes('CRED') || m.includes('DEB');
    });
    if (lista.length === 0) return 0;

    const aprovados = lista.filter((p) => this.isPedidoAprovado(p)).length;
    return (aprovados / lista.length) * 100;
  }

  private obterMetodoPedido(p: PedidoEstendido): string {
  const bruto = (p.metodoPagamento || p.formaPagamento || p.meioPagamento || '').toUpperCase().trim();
  if (!bruto) return 'NAO_INFORMADO';
  if (bruto.includes('PIX')) return 'PIX';
  if (bruto.includes('CART') || bruto.includes('CRED') || bruto.includes('DEB') || bruto.includes('CARD')) {
    return 'CARTAO';
  }
  return bruto;
}

private obterDescontoPedido(p: PedidoEstendido): number {
  const direto = Number(p.valorDesconto ?? p.desconto ?? p.valorDescontoCupom ?? 0);
  if (direto > 0) return direto;

  const subtotal = Number(p.subtotal ?? 0);
  const total = Number(p.valorTotal ?? 0);
  return subtotal > total ? subtotal - total : 0;
}

  carregarRelatorios(): void {
    this.carregando.set(true);
    this.erro.set(null);

    const params = this.buildParams();
    const movParams = params.set('limite', '10');

    forkJoin({
      dashboard: this.adminService.obterDashboard().pipe(catchError(() => of(null))),
      vendas: this.http
        .get<RelatorioVendasResponse>(`${this.baseUrl}/admin/reports/sales`, { params })
        .pipe(catchError(() => of(null))),
      produtosMov: this.http
        .get<RelatorioProdutosSaidaResponse>(`${this.baseUrl}/admin/reports/products-movement`, { params: movParams })
        .pipe(catchError(() => of(null))),
      estoque: this.http
        .get<EstoqueRelatorioItem[]>(`${this.baseUrl}/admin/reports/inventory`, { params })
        .pipe(catchError(() => of([] as EstoqueRelatorioItem[]))),
      cancelamentos: this.http
        .get<RelatorioCancelamentosEstornosResponse>(`${this.baseUrl}/admin/reports/cancellations-refunds`, { params })
        .pipe(catchError(() => of(null))),
      pedidos: this.adminService
        .listarPedidosAdmin('Todos', '')
        .pipe(catchError(() => of([] as PedidoEstendido[])))
    }).subscribe({
      next: ({ dashboard, vendas, produtosMov, estoque, cancelamentos, pedidos }) => {
        if (
          !dashboard &&
          !vendas &&
          !produtosMov &&
          !cancelamentos &&
          (!estoque || estoque.length === 0) &&
          (!pedidos || pedidos.length === 0)
        ) {
          this.erro.set('Não foi possível carregar os relatórios gerenciais da API.');
        } else {
          this.dashboard.set(dashboard);
          this.vendas.set(vendas);
          this.produtosMov.set(produtosMov);
          this.estoqueRelatorio.set(estoque ?? []);
          this.cancelamentos.set(cancelamentos);
          this.pedidos.set((pedidos ?? []) as PedidoEstendido[]);
        }
        this.carregando.set(false);
      }
    });
  }

  exportarCsvBackend(): void {
    const tipoMap: Record<AbaRelatorio, string> = {
      vendas: 'sales',
      ranking: 'products-movement',
      estoque: 'inventory',
      cancelamentos: 'cancellations-refunds'
    };
    const params = this.buildParams().set('tipo', tipoMap[this.aba()]);

    this.http
      .get(`${this.baseUrl}/admin/reports/export/csv`, { params, responseType: 'blob' })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `powerfitness-${tipoMap[this.aba()]}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: () => {
          this.erro.set('Falha ao baixar o CSV oficial do servidor.');
        }
      });
  }

  exportarPdf(): void {
    window.print();
  }
}