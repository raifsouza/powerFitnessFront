import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { AuthService } from '../../../../core/services/auth.service';

type RoleUsuario = 'ADMIN' | 'LOGISTICA' | 'ATENDIMENTO_FINANCEIRO' | 'CLIENTE';

interface UsuarioAdminDto {
  id: number;
  nome: string;
  email: string;
  role: RoleUsuario;
  ativo: boolean;
  ultimoAcesso: string | null;
}

interface AuditoriaLogDto {
  id: number;
  dataHora: string;
  atorEmail: string;
  acao: string;
  alvo: string;
  detalhes: string;
}

@Component({
  selector: 'app-admin-permissions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">GOVERNANÇA, SEGURANÇA &amp; LGPD</span>
        <h1>Usuários Administrativos, Permissões e Auditoria</h1>
      </div>
      @if (!isAdmin()) {
        <span class="warn-pill">Somente leitura — apenas ADMIN altera funções</span>
      }
    </div>

    @if (erro()) {
      <div class="pf-panel danger-box">
        <p>{{ erro() }}</p>
      </div>
    }

    @if (mensagem()) {
      <div class="pf-panel ok-box">
        <p>{{ mensagem() }}</p>
      </div>
    }

    <div class="pf-subtabs">
      <button type="button" class="pf-subtab" [class.active]="aba() === 'equipe'" (click)="aba.set('equipe')">
        Usuários e Equipe ({{ usuarios().length }})
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'matriz'" (click)="aba.set('matriz')">
        Matriz de Permissões
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'auditoria'" (click)="selecionarAuditoria()">
        Trilha de Auditoria ({{ auditoria().length }})
      </button>
    </div>

    @if (carregando()) {
      <div class="pf-panel">
        <p>Carregando dados do servidor...</p>
      </div>
    } @else if (aba() === 'equipe') {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>USUÁRIO</th>
              <th>PERFIL DE ACESSO</th>
              <th>ÚLTIMO ACESSO</th>
              <th>STATUS</th>
              <th>AÇÕES</th>
            </tr>
          </thead>
          <tbody>
            @for (u of usuarios(); track u.id) {
              <tr>
                <td>
                  <strong>{{ u.nome }}</strong>
                  <small>{{ u.email }}</small>
                </td>
                <td>
                  <select
                    class="role-select"
                    [ngModel]="u.role"
                    [disabled]="!isAdmin() || salvandoId() === u.id"
                    (ngModelChange)="alterarRole(u, $event)"
                  >
                    <option value="ADMIN">Administrador Geral (ADMIN)</option>
                    <option value="LOGISTICA">Operador Logístico (LOGISTICA)</option>
                    <option value="ATENDIMENTO_FINANCEIRO">Atendimento / Financeiro</option>
                    <option value="CLIENTE">Cliente (CLIENTE)</option>
                  </select>
                </td>
                <td>{{ formatarDataHora(u.ultimoAcesso) }}</td>
                <td>
                  <span class="status-pill" [class.off]="!u.ativo">
                    {{ u.ativo ? 'Ativo' : 'Inativo' }}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    class="btn-toggle"
                    [disabled]="!isAdmin() || salvandoId() === u.id"
                    (click)="alternarStatus(u)"
                  >
                    {{ u.ativo ? 'Desativar' : 'Ativar' }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5">Nenhum usuário encontrado.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else if (aba() === 'matriz') {
      <div class="pf-panel">
        <h2>Matriz de Permissões por Perfil</h2>
        <p><strong>Administrador Geral (ADMIN):</strong> acesso total a catálogo, estoque, pedidos, clientes LGPD, cupons, relatórios, auditoria e alteração de funções.</p>
        <p><strong>Operador Logístico (LOGISTICA):</strong> controle de estoque, movimentações por SKU e despacho/rastreamento de pedidos.</p>
        <p><strong>Atendimento / Financeiro (ATENDIMENTO_FINANCEIRO):</strong> consulta de pedidos, pagamentos e suporte a clientes.</p>
        <p><strong>Cliente (CLIENTE):</strong> acesso apenas à vitrine, carrinho, checkout e histórico próprio.</p>
      </div>
    } @else {
      <div class="pf-panel">
        <h2>Trilha de Auditoria</h2>
        @for (log of auditoria(); track log.id) {
          <p>
            <strong>{{ formatarDataHora(log.dataHora) }}</strong> —
            {{ log.atorEmail }} executou <code>{{ log.acao }}</code> em <strong>{{ log.alvo }}</strong>:
            {{ log.detalhes }}
          </p>
        } @empty {
          <p>Nenhum registro de auditoria encontrado.</p>
        }
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; h1 { font-size: 28px; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .warn-pill { background: #FEF3C7; color: #92400E; font-size: 12px; font-weight: 700; padding: 6px 14px; border-radius: 9999px; }
    .pf-subtabs { display: flex; gap: 10px; margin-bottom: 22px; flex-wrap: wrap; }
    .pf-subtab { padding: 10px 20px; border-radius: 9999px; border: 1px solid var(--pf-border); background: #fff; color: var(--pf-wine); font-size: 12.5px; font-weight: 700; cursor: pointer; &.active { background: var(--pf-plum); color: #fff; border-color: var(--pf-plum); } }
    .pf-table-card, .pf-panel { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 20px 24px; overflow-x: auto; h2 { font-size: 18px; margin-bottom: 14px; } p { font-size: 13.5px; margin-bottom: 10px; } }
    .danger-box { border-color: #FECDD3; color: #BE123C; margin-bottom: 16px; }
    .ok-box { border-color: #BBF7D0; color: #15803D; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 14px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 16px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; vertical-align: middle; strong { display: block; } small { font-size: 11.5px; color: rgba(74,17,45,0.58); } }
    .role-select { height: 36px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 10px; background: #FDF2F8; color: var(--pf-plum); font-weight: 600; }
    .status-pill { background: #DCFCE7; color: #15803d; font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; &.off { background: #F3F4F6; color: #6B7280; } }
    .btn-toggle { background: #fff; border: 1px solid var(--pf-border); border-radius: 9999px; padding: 7px 16px; font-size: 12px; font-weight: 600; color: var(--pf-wine); cursor: pointer; &:disabled { opacity: 0.5; cursor: not-allowed; } }
  `]
})
export class AdminPermissionsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly auth = inject(AuthService);
  isAdmin = this.auth.isAdmin;
  aba = signal<'equipe' | 'matriz' | 'auditoria'>('equipe');
  usuarios = signal<UsuarioAdminDto[]>([]);
  auditoria = signal<AuditoriaLogDto[]>([]);
  carregando = signal(true);
  salvandoId = signal<number | null>(null);
  erro = signal<string | null>(null);
  mensagem = signal<string | null>(null);


  ngOnInit(): void {
    this.carregarUsuarios();
    this.carregarAuditoria();
  }

  carregarUsuarios(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.http.get<UsuarioAdminDto[]>(`${this.baseUrl}/admin/users`).subscribe({
      next: (lista) => {
        this.usuarios.set(lista ?? []);
        this.carregando.set(false);
      },
      error: (err) => {
        this.carregando.set(false);
        this.erro.set(err?.status === 403
          ? 'Acesso negado: apenas administradores podem gerenciar usuários.'
          : 'Não foi possível carregar os usuários do servidor.');
      }
    });
  }

  carregarAuditoria(): void {
    this.http.get<AuditoriaLogDto[]>(`${this.baseUrl}/admin/audit-logs`).subscribe({
      next: (lista) => this.auditoria.set(lista ?? []),
      error: () => {}
    });
  }

  selecionarAuditoria(): void {
    this.aba.set('auditoria');
    this.carregarAuditoria();
  }

  alterarRole(usuario: UsuarioAdminDto, novaRole: RoleUsuario): void {
    if (!this.isAdmin() || usuario.role === novaRole) return;
    this.salvandoId.set(usuario.id);
    this.erro.set(null);
    this.mensagem.set(null);

    this.http
      .patch<UsuarioAdminDto>(`${this.baseUrl}/admin/users/${usuario.id}/role`, { role: novaRole })
      .subscribe({
        next: (atualizado) => {
          this.usuarios.update(lista => lista.map(u => u.id === atualizado.id ? atualizado : u));
          this.salvandoId.set(null);
          this.mensagem.set(`Perfil de ${atualizado.email} atualizado para ${atualizado.role}.`);
          this.carregarAuditoria();
        },
        error: (err) => {
          this.salvandoId.set(null);
          this.erro.set(err?.error?.message || 'Falha ao alterar permissão do usuário.');
          this.carregarUsuarios();
        }
      });
  }

  alternarStatus(usuario: UsuarioAdminDto): void {
    if (!this.isAdmin()) return;
    this.salvandoId.set(usuario.id);
    this.erro.set(null);
    this.mensagem.set(null);

    this.http
      .patch<UsuarioAdminDto>(`${this.baseUrl}/admin/users/${usuario.id}/status`, {})
      .subscribe({
        next: (atualizado) => {
          this.usuarios.update(lista => lista.map(u => u.id === atualizado.id ? atualizado : u));
          this.salvandoId.set(null);
          this.mensagem.set(`Status de ${atualizado.email} atualizado.`);
          this.carregarAuditoria();
        },
        error: (err) => {
          this.salvandoId.set(null);
          this.erro.set(err?.error?.message || 'Falha ao alterar status do usuário.');
        }
      });
  }

  formatarDataHora(iso: string | null): string {
    if (!iso) return 'Nunca acessou';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR');
  }

  private lerRoleDoToken(): string | null {
    const token = localStorage.getItem('pf_token') || localStorage.getItem('token');
    if (!token) return null;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      const role = payload?.role || payload?.roles?.[0] || payload?.authorities?.[0] || null;
      return typeof role === 'string' ? role.replace(/^ROLE_/, '').toUpperCase() : null;
    } catch {
      return null;
    }
  }
}