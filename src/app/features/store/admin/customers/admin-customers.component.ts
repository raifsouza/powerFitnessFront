import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { AdminService } from '../../../../core/services/admin.service';
import { PedidoResponse } from '../../../../core/models/api.models';

interface ClienteApiDto {
  id: number;
  nome?: string;
  nomeCompleto?: string;
  email: string;
  cpf?: string;
  telefone?: string;
  tipoUsuario?: string;
  role?: string;
  ativo?: boolean;
  bloqueado?: boolean;
  ultimoAcesso?: string | null;
  ultimoAcessoEm?: string | null;
  criadoEm?: string | null;
  pedidos?: number;
  quantidadePedidos?: number;
  totalPedidos?: number;
  ltv?: number;
  totalGasto?: number;
}

interface ClienteAdminRow {
  id: number;
  nome: string;
  email: string;
  cpfRaw: string;
  cpfMascarado: string;
  telefoneFormatado: string;
  tipoUsuario: string;
  ativo: boolean;
  bloqueado: boolean;
  ultimoAcesso: string | null;
  criadoEm: string | null;
  pedidos: number;
  ltv: number;
}

@Component({
  selector: 'app-admin-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe, DatePipe],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">BASE DE CONSUMIDORAS &amp; LGPD</span>
        <h1>Gestão de Clientes</h1>
      </div>
      <span class="pf-lgpd-badge">Política LGPD ativa • Perfil: <strong>Administrador Geral</strong></span>
    </div>

    <div class="pf-search-card">
      <div class="pf-input-pill">
        <span>🔍</span>
        <input
          type="text"
          [ngModel]="busca()"
          (ngModelChange)="busca.set($event)"
          placeholder="Buscar cliente por nome, CPF ou e-mail..."
        />
      </div>
      <span class="pf-found-txt"><strong>{{ clientesFiltrados().length }}</strong> clientes encontrados</span>
    </div>

    @if (erro()) {
      <div class="pf-box-msg">
        <p class="danger-txt">{{ erro() }}</p>
        <button type="button" class="btn-retry" (click)="carregarClientes()">Tentar novamente</button>
      </div>
    }

    @if (carregando()) {
      <div class="pf-box-msg">
        <p>Carregando clientes do banco...</p>
      </div>
    } @else {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>CLIENTE</th>
              <th>TAG / STATUS</th>
              <th>CPF (LGPD)</th>
              <th>TELEFONE</th>
              <th>FREQUÊNCIA</th>
              <th>TOTAL GASTO (LTV)</th>
              <th>FICHA</th>
            </tr>
          </thead>
          <tbody>
            @for (c of clientesFiltrados(); track c.id) {
              <tr>
                <td>
                  <strong>{{ c.nome }}</strong>
                  <small>{{ c.email }}</small>
                </td>
                <td>
                  <span class="role-pill">{{ c.tipoUsuario }}</span>
                  <small class="status-txt" [class.off]="!c.ativo || c.bloqueado">
                    {{ c.bloqueado ? 'Bloqueado' : (c.ativo ? 'Ativo' : 'Inativo') }}
                  </small>
                </td>
                <td>{{ c.cpfMascarado }}</td>
                <td>{{ c.telefoneFormatado }}</td>
                <td><span class="freq-pill">{{ c.pedidos }} pedidos</span></td>
                <td><strong>{{ c.ltv | currency:'BRL' }}</strong></td>
                <td>
                  <button type="button" class="btn-ficha" (click)="selecionado.set(c)">
                    Ver Perfil &amp; Histórico
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7">Nenhum cliente com tag CLIENTE encontrado no banco.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (selecionado(); as cli) {
      <div class="pf-detail-drawer">
        <div class="pf-detail-drawer__top">
          <h3>Ficha da Cliente — {{ cli.nome }} <span class="role-pill">{{ cli.tipoUsuario }}</span></h3>
          <button type="button" (click)="selecionado.set(null)">Fechar</button>
        </div>
        <p>E-mail: {{ cli.email }} • CPF: {{ cli.cpfMascarado }} • Telefone: {{ cli.telefoneFormatado }}</p>
        <p>
          Status: {{ cli.bloqueado ? 'Bloqueado' : (cli.ativo ? 'Ativo' : 'Inativo') }}
          • Frequência: {{ cli.pedidos }} pedidos • LTV acumulado: {{ cli.ltv | currency:'BRL' }}
        </p>
        <p>
          Cadastro: {{ cli.criadoEm ? (cli.criadoEm | date:'dd/MM/yyyy HH:mm') : '—' }}
          • Último acesso: {{ cli.ultimoAcesso ? (cli.ultimoAcesso | date:'dd/MM/yyyy HH:mm') : '—' }}
        </p>
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; h1 { font-size: 28px; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .pf-lgpd-badge { background: #FDF2F8; border: 1px solid #F2DCE4; border-radius: 9999px; padding: 8px 16px; font-size: 12px; color: var(--pf-plum); }
    .pf-search-card {
      background: #fff; border: 1px solid var(--pf-border); border-radius: 20px; padding: 16px 22px;
      display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 20px; flex-wrap: wrap;
    }
    .pf-input-pill {
      display: flex; align-items: center; gap: 10px; border: 1px solid var(--pf-border); border-radius: 9999px;
      padding: 8px 16px; min-width: 320px; background: #fff;
      input { border: none; outline: none; width: 100%; font-size: 13px; color: var(--pf-wine); }
    }
    .pf-found-txt { font-size: 12.5px; color: rgba(74,17,45,0.65); }
    .pf-box-msg { background: #fff; border: 1px solid var(--pf-border); border-radius: 18px; padding: 18px 20px; margin-bottom: 18px; }
    .danger-txt { color: #BE123C; font-weight: 600; font-size: 13px; margin-bottom: 10px; }
    .btn-retry { background: #fff; border: 1px solid var(--pf-border); color: var(--pf-wine); border-radius: 9999px; padding: 7px 14px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .pf-table-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 8px 20px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 16px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 18px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; vertical-align: middle; strong { display: block; } small { font-size: 11.5px; color: rgba(74,17,45,0.58); } }
    .role-pill { background: #F3E8FF; color: #6B21A8; font-size: 10.5px; font-weight: 700; padding: 3px 9px; border-radius: 9999px; display: inline-block; }
    .status-txt { display: block; margin-top: 4px; color: #15803D; font-weight: 600; &.off { color: #BE123C; } }
    .freq-pill { background: #FDF2F8; color: var(--pf-plum); font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; }
    .btn-ficha { background: #fff; border: 1px solid var(--pf-border); color: var(--pf-wine); border-radius: 14px; padding: 8px 16px; font-size: 12px; font-weight: 600; cursor: pointer; line-height: 1.25; }
    .pf-detail-drawer { margin-top: 18px; background: #fff; border: 1px solid var(--pf-border); border-radius: 20px; padding: 20px; p { font-size: 13px; margin-top: 6px; } }
    .pf-detail-drawer__top { display: flex; justify-content: space-between; align-items: center; h3 { display: flex; align-items: center; gap: 10px; } button { background: none; border: none; color: var(--pf-rose); font-weight: 700; cursor: pointer; } }
  `]
})
export class AdminCustomersComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly adminService = inject(AdminService);
  private readonly baseUrl = inject(API_BASE_URL);

  busca = signal('');
  carregando = signal<boolean>(true);
  erro = signal<string | null>(null);
  selecionado = signal<ClienteAdminRow | null>(null);
  clientes = signal<ClienteAdminRow[]>([]);

  clientesFiltrados = computed(() => {
    const q = this.busca().trim().toLowerCase();
    const qDigitos = q.replace(/\D/g, '');
    if (!q) return this.clientes();

    return this.clientes().filter(c =>
      c.nome.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.cpfMascarado.toLowerCase().includes(q) ||
      (qDigitos.length > 0 && c.cpfRaw.includes(qDigitos)) ||
      c.tipoUsuario.toLowerCase().includes(q)
    );
  });

  ngOnInit(): void {
    this.carregarClientes();
  }

  carregarClientes(): void {
    this.carregando.set(true);
    this.erro.set(null);

    const clientes$ = this.http.get<ClienteApiDto[]>(`${this.baseUrl}/admin/customers`).pipe(
      switchMap((lista) => {
        if (lista && lista.length > 0) {
          return of(lista);
        }
        return this.http.get<ClienteApiDto[]>(`${this.baseUrl}/admin/users`).pipe(
          catchError(() => of(lista ?? []))
        );
      }),
      catchError(() => {
        this.erro.set('Não foi possível carregar a lista de clientes na API.');
        return of([] as ClienteApiDto[]);
      })
    );

    const pedidos$ = this.adminService.listarPedidosAdmin('Todos', '').pipe(
      catchError(() => of([] as PedidoResponse[]))
    );

    forkJoin({ clientes: clientes$, pedidos: pedidos$ }).subscribe({
      next: ({ clientes, pedidos }) => {
        const metricasPorNome = this.agregarPedidosPorCliente(pedidos ?? []);

        const normalizados = (clientes ?? [])
          .map(item => this.mapearCliente(item, metricasPorNome))
          .filter(item => item.tipoUsuario === 'CLIENTE');

        this.clientes.set(normalizados);
        this.carregando.set(false);
      }
    });
  }

  private agregarPedidosPorCliente(
    pedidos: Array<PedidoResponse & { clienteNome?: string; clienteId?: number }>
  ): Map<string, { pedidos: number; ltv: number }> {
    const mapa = new Map<string, { pedidos: number; ltv: number }>();

    for (const p of pedidos) {
      const statusOrd = (p.statusPedido || '').toUpperCase();
      const statusPay = (p.statusPagamento || '').toUpperCase();
      const cancelado = statusOrd === 'CANCELADO' || statusPay === 'ESTORNADO' || statusPay === 'RECUSADO';
      if (cancelado) continue;

      const chave = (p.clienteNome || '').trim().toLowerCase();
      if (!chave) continue;

      const atual = mapa.get(chave) ?? { pedidos: 0, ltv: 0 };
      atual.pedidos += 1;

      const aprovado = statusPay === 'APROVADO' || statusPay === 'PAGO' || statusOrd === 'PAGO' || statusOrd === 'ENTREGUE';
      if (aprovado) {
        atual.ltv += Number(p.valorTotal ?? 0);
      }
      mapa.set(chave, atual);
    }

    return mapa;
  }

  private mapearCliente(
    dto: ClienteApiDto,
    metricasPorNome: Map<string, { pedidos: number; ltv: number }>
  ): ClienteAdminRow {
    const tagBruta = (dto.tipoUsuario || dto.role || 'CLIENTE').toUpperCase().replace(/^ROLE_/, '');
    const nomeBase =
      dto.nomeCompleto?.trim() ||
      dto.nome?.trim() ||
      (dto.email ? dto.email.split('@')[0] : 'Cliente');

    const metricasApiQtd = dto.pedidos ?? dto.quantidadePedidos ?? dto.totalPedidos;
    const metricasApiLtv = dto.ltv ?? dto.totalGasto;
    const agregado = metricasPorNome.get(nomeBase.toLowerCase());

    const pedidos = metricasApiQtd != null ? Number(metricasApiQtd) : (agregado?.pedidos ?? 0);
    const ltv = metricasApiLtv != null ? Number(metricasApiLtv) : (agregado?.ltv ?? 0);

    const cpfRaw = (dto.cpf ?? '').replace(/\D/g, '');

    return {
      id: dto.id,
      nome: nomeBase,
      email: dto.email,
      cpfRaw,
      cpfMascarado: this.mascararCpfLgpd(cpfRaw),
      telefoneFormatado: this.formatarTelefone(dto.telefone ?? ''),
      tipoUsuario: tagBruta,
      ativo: dto.ativo ?? true,
      bloqueado: dto.bloqueado ?? false,
      ultimoAcesso: dto.ultimoAcessoEm ?? dto.ultimoAcesso ?? null,
      criadoEm: dto.criadoEm ?? null,
      pedidos,
      ltv
    };
  }

  private mascararCpfLgpd(cpfDigitos: string): string {
    if (cpfDigitos.length !== 11) {
      return cpfDigitos ? cpfDigitos : '—';
    }
    return `***.${cpfDigitos.slice(3, 6)}.${cpfDigitos.slice(6, 9)}-**`;
  }

  private formatarTelefone(valor: string): string {
    const d = valor.replace(/\D/g, '');
    if (d.length === 11) {
      return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    }
    if (d.length === 10) {
      return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    }
    return valor.trim() || '—';
  }
}