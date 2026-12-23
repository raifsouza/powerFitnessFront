import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../../../core/services/admin.service';
import { PedidoResponse } from '../../../../core/models/api.models';

interface PedidoAdminRow {
  id: number;
  numero: string;
  dataHora: string;
  cliente: string;
  qtdItens: number;
  total: number;
  metodo: string;
  statusPagamento: string;
  statusPedido: string;
  rastreio?: string;
}

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">OPERAÇÃO &amp; LOGÍSTICA</span>
        <h1>Gerenciamento de Pedidos</h1>
      </div>
      <div class="pf-period-box">
        <span>Período:</span>
        <select [ngModel]="periodo()" (ngModelChange)="periodo.set($event)">
          <option value="7d">Últimos 7 dias</option>
          <option value="30d">Últimos 30 dias</option>
          <option value="mes">Mês atual</option>
        </select>
      </div>
    </div>

    <div class="pf-chips-bar">
      @for (st of filtrosStatus; track st.label) {
        <button
          type="button"
          class="pf-chip"
          [class.active]="filtroAtivo() === st.valor"
          (click)="filtroAtivo.set(st.valor)">
          {{ st.label }}
        </button>
      }
    </div>

    @if (erro()) {
      <div class="pf-box-msg">
        <p class="danger-txt">{{ erro() }}</p>
      </div>
    }

    @if (feedback()) {
      <div class="pf-box-msg ok-box">
        <p class="ok-txt">{{ feedback() }}</p>
      </div>
    }

    @if (carregando()) {
      <div class="pf-box-msg">
        <p>Carregando pedidos do banco...</p>
      </div>
    } @else {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>PEDIDO / DATA</th>
              <th>CLIENTE</th>
              <th>TOTAL / MÉTODO</th>
              <th>STATUS PAGAMENTO</th>
              <th>STATUS PEDIDO</th>
              <th>RASTREAMENTO</th>
              <th>GERENCIAR</th>
            </tr>
          </thead>
          <tbody>
            @for (p of pedidos(); track p.id) {
              <tr>
                <td>
                  <strong>#{{ p.numero }}</strong>
                  <small>{{ p.dataHora }}</small>
                </td>
                <td>
                  <strong>{{ p.cliente }}</strong>
                  <small>{{ p.qtdItens }} item(ns)</small>
                </td>
                <td>
                  <strong>{{ p.total | currency:'BRL' }}</strong>
                  <small>{{ p.metodo }}</small>
                </td>
                <td>
                  <span class="st-pay" [class.ok]="isPagamentoAprovado(p.statusPagamento)">
                    {{ formatarStatusPagamento(p.statusPagamento) }}
                  </span>
                </td>
                <td>
                  <span class="st-ord">{{ formatarStatusPedido(p.statusPedido) }}</span>
                </td>
                <td>
                  @if (p.rastreio) {
                    <span class="track-code">{{ p.rastreio }}</span>
                  } @else {
                    <span>—</span>
                  }
                </td>
                <td>
                  <div class="pf-actions-cell">
                    @if (podeAprovarConcluir(p)) {
                      <button
                        type="button"
                        class="btn-approve"
                        [disabled]="acaoEmAndamentoId() !== null"
                        (click)="aprovarEConcluir(p)">
                        @if (atualizandoId() === p.id) {
                          Processando...
                        } @else {
                          {{ rotuloAprovarConcluir(p) }}
                        }
                      </button>
                    }
                    <button
                      type="button"
                      class="btn-manage"
                      [disabled]="acaoEmAndamentoId() !== null"
                      (click)="despachar(p)">
                      {{ despachandoId() === p.id ? 'Despachando...' : 'Detalhes / Despachar' }}
                    </button>
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7">Nenhum pedido encontrado para o filtro selecionado.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; h1 { font-size: 28px; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .pf-period-box {
      display: flex; align-items: center; gap: 8px; background: #fff; border: 1px solid var(--pf-border);
      border-radius: 12px; padding: 8px 14px; font-size: 12.5px;
      select { border: none; background: transparent; font-weight: 600; color: var(--pf-wine); outline: none; }
    }
    .pf-chips-bar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
    .pf-chip {
      padding: 9px 18px; border-radius: 9999px; border: 1px solid var(--pf-border); background: #fff;
      color: var(--pf-wine); font-size: 12.5px; font-weight: 600; cursor: pointer;
      &.active { background: var(--pf-plum); color: #fff; border-color: var(--pf-plum); }
    }
    .pf-box-msg { background: #fff; border: 1px solid var(--pf-border); border-radius: 18px; padding: 18px 20px; margin-bottom: 18px; }
    .ok-box { border-color: #BBF7D0; background: #F0FDF4; }
    .ok-txt { color: #15803D; font-weight: 600; font-size: 13px; }
    .danger-txt { color: #BE123C; font-weight: 600; font-size: 13px; }
    .pf-table-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 8px 20px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 16px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 18px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; vertical-align: middle; strong { display: block; } small { display: block; font-size: 11.5px; color: rgba(74,17,45,0.58); } }
    .st-pay { background: #FEF3C7; color: #B45309; font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; &.ok { background: #DCFCE7; color: #15803d; } }
    .st-ord { background: #FCE7F3; color: var(--pf-plum); font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; }
    .track-code { background: #F4EFF1; padding: 5px 10px; border-radius: 8px; font-size: 11.5px; font-weight: 600; }
    .pf-actions-cell { display: flex; flex-direction: column; gap: 6px; }
    .btn-approve {
      background: #15803D; color: #fff; border: none; border-radius: 12px; padding: 8px 12px;
      font-size: 11.5px; font-weight: 700; cursor: pointer; line-height: 1.25;
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }
    .btn-manage {
      background: var(--pf-plum); color: #fff; border: none; border-radius: 12px; padding: 9px 14px;
      font-size: 11.5px; font-weight: 700; cursor: pointer; line-height: 1.25;
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }
  `]
})
export class AdminOrdersComponent implements OnInit {
  private readonly adminService = inject(AdminService);

  periodo = signal('7d');
  filtroAtivo = signal<string>('Todos');
  carregando = signal<boolean>(true);
  erro = signal<string | null>(null);
  feedback = signal<string | null>(null);
  atualizandoId = signal<number | null>(null);
  despachandoId = signal<number | null>(null);
  pedidos = signal<PedidoAdminRow[]>([]);

  readonly filtrosStatus = [
    { label: 'Todos', valor: 'Todos' },
    { label: 'Aguardando Pagamento', valor: 'AGUARDANDO_PAGAMENTO' },
    { label: 'Em Separação', valor: 'EM_SEPARACAO' },
    { label: 'Enviado', valor: 'ENVIADO' },
    { label: 'Entregue', valor: 'ENTREGUE' },
    { label: 'Cancelado', valor: 'CANCELADO' }
  ];

  constructor() {
    effect(() => {
      const status = this.filtroAtivo();
      const per = this.periodo();
      this.buscarPedidos(status, per);
    });
  }

  ngOnInit(): void {}

  acaoEmAndamentoId(): number | null {
    return this.atualizandoId() ?? this.despachandoId();
  }

  private buscarPedidos(status: string, periodo: string): void {
    this.carregando.set(true);
    this.erro.set(null);

    this.adminService.listarPedidosAdmin(status, periodo).subscribe({
      next: (lista) => {
        const filtradosPorPeriodo = this.filtrarPorPeriodo(lista ?? [], periodo);
        this.pedidos.set(filtradosPorPeriodo.map((p) => this.mapearPedido(p)));
        this.carregando.set(false);
      },
      error: (err) => {
        this.erro.set(err?.error?.message || 'Não foi possível carregar os pedidos da API.');
        this.carregando.set(false);
      }
    });
  }

  private filtrarPorPeriodo(
    lista: Array<PedidoResponse & { criadoEm?: string; dataCriacao?: string }>,
    periodo: string
  ) {
    const agora = Date.now();
    const limiteMs =
      periodo === '7d'
        ? 7 * 24 * 60 * 60 * 1000
        : periodo === '30d'
          ? 30 * 24 * 60 * 60 * 1000
          : null;

    return lista.filter((p) => {
      const rawData = p.criadoEm || p.dataCriacao;
      if (!rawData) return true;
      const ts = new Date(rawData).getTime();
      if (Number.isNaN(ts)) return true;

      if (periodo === 'mes') {
        const d = new Date(ts);
        const hoje = new Date();
        return d.getMonth() === hoje.getMonth() && d.getFullYear() === hoje.getFullYear();
      }
      if (limiteMs !== null) {
        return agora - ts <= limiteMs;
      }
      return true;
    });
  }

  private mapearPedido(
    p: PedidoResponse & {
      clienteNome?: string;
      cliente?: { nomeCompleto?: string; nome?: string };
      criadoEm?: string;
      dataCriacao?: string;
      codigoRastreio?: string;
      metodoPagamento?: string;
    }
  ): PedidoAdminRow {
    const qtdItens = (p.itens ?? []).reduce((acc, item) => acc + (item.quantidade ?? 0), 0);
    const dataRaw = p.criadoEm || p.dataCriacao;
    const nomeCliente =
      p.clienteNome ||
      p.cliente?.nomeCompleto ||
      p.cliente?.nome ||
      `Cliente #${p.id}`;

    return {
      id: p.id,
      numero: p.numeroPedido,
      dataHora: dataRaw ? new Date(dataRaw).toLocaleString('pt-BR').slice(0, 16) : '—',
      cliente: nomeCliente,
      qtdItens,
      total: p.valorTotal,
      metodo: p.metodoPagamento || 'PIX',
      statusPagamento: p.statusPagamento,
      statusPedido: p.statusPedido,
      rastreio: p.codigoRastreio || undefined
    };
  }

  podeAprovarConcluir(pedido: PedidoAdminRow): boolean {
    const s = (pedido.statusPedido || '').toUpperCase();
    return s === 'AGUARDANDO_PAGAMENTO' || s === 'PAGO' || s === 'EM_SEPARACAO' || s === 'ENVIADO';
  }

  rotuloAprovarConcluir(pedido: PedidoAdminRow): string {
    const s = (pedido.statusPedido || '').toUpperCase();
    return s === 'AGUARDANDO_PAGAMENTO' ? 'Aprovar / Baixar' : 'Aprovar / Concluir';
  }

  aprovarEConcluir(pedido: PedidoAdminRow): void {
    const atual = (pedido.statusPedido || '').toUpperCase();
    const proximoStatus = atual === 'AGUARDANDO_PAGAMENTO' ? 'PAGO' : 'ENTREGUE';
    const acaoDescricao =
      proximoStatus === 'PAGO'
        ? `aprovar o pedido #${pedido.numero} (PAGO) e baixar o estoque reservado`
        : `concluir o pedido #${pedido.numero} (ENTREGUE) e confirmar a baixa de estoque`;

    if (!window.confirm(`Deseja ${acaoDescricao}?`)) {
      return;
    }

    this.atualizandoId.set(pedido.id);
    this.erro.set(null);
    this.feedback.set(null);

    this.adminService.atualizarStatusPedido(pedido.id, proximoStatus).subscribe({
      next: () => {
        this.atualizandoId.set(null);
        this.feedback.set(
          proximoStatus === 'PAGO'
            ? `Pedido #${pedido.numero} aprovado (PAGO) e estoque baixado.`
            : `Pedido #${pedido.numero} concluído (ENTREGUE) e estoque confirmado.`
        );
        this.buscarPedidos(this.filtroAtivo(), this.periodo());
      },
      error: (err) => {
        this.atualizandoId.set(null);
        this.erro.set(
          err?.error?.message || `Falha ao atualizar o status do pedido #${pedido.numero}.`
        );
      }
    });
  }

  isPagamentoAprovado(status: string): boolean {
    const s = (status || '').toUpperCase();
    return s === 'APROVADO' || s === 'PAGO';
  }

  formatarStatusPagamento(status: string): string {
    const mapa: Record<string, string> = {
      PENDENTE: 'Pendente',
      AUTORIZADO: 'Autorizado',
      APROVADO: 'Aprovado',
      PAGO: 'Pago',
      RECUSADO: 'Recusado',
      CANCELADO: 'Cancelado',
      ESTORNADO: 'Estornado',
      EXPIRADO: 'Expirado'
    };
    return mapa[(status || '').toUpperCase()] || status;
  }

  formatarStatusPedido(status: string): string {
    const mapa: Record<string, string> = {
      AGUARDANDO_PAGAMENTO: 'Aguardando Pagamento',
      PAGO: 'Pago',
      EM_SEPARACAO: 'Em Separação',
      ENVIADO: 'Enviado',
      ENTREGUE: 'Entregue',
      CANCELADO: 'Cancelado',
      DEVOLVIDO: 'Devolvido'
    };
    return mapa[(status || '').toUpperCase()] || status;
  }

  despachar(pedido: PedidoAdminRow): void {
    const rastreioInformado = window.prompt(
      `Informe o código de rastreio para o pedido #${pedido.numero}:`,
      pedido.rastreio || ''
    );
    if (rastreioInformado === null) return;

    const codigoRastreio = rastreioInformado.trim();
    if (!codigoRastreio) {
      this.erro.set('Informe um código de rastreio válido para despachar o pedido.');
      return;
    }

    this.despachandoId.set(pedido.id);
    this.erro.set(null);
    this.feedback.set(null);

    this.adminService.despacharPedido(pedido.id, codigoRastreio).subscribe({
      next: () => {
        this.despachandoId.set(null);
        this.feedback.set(`Pedido #${pedido.numero} despachado com rastreio ${codigoRastreio}.`);
        this.buscarPedidos(this.filtroAtivo(), this.periodo());
      },
      error: () => {
        this.despachandoId.set(null);
        this.erro.set(`Falha ao despachar o pedido #${pedido.numero} na API.`);
      }
    });
  }
}