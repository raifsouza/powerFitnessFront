import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, FormsModule],
  template: `
    <div
      class="pf-admin-shell"
      [class.is-collapsed]="colapsada()"
      [class.is-drawer-open]="drawerAberto()"
    >
      @if (drawerAberto()) {
        <button
          type="button"
          class="pf-sidebar-backdrop"
          aria-label="Fechar menu lateral"
          (click)="drawerAberto.set(false)"
        ></button>
      }

      <aside class="pf-sidebar" aria-label="Navegação administrativa">
        <div class="pf-sidebar__top">
          <button
            type="button"
            class="pf-burger-btn pf-burger-btn--sidebar"
            [attr.aria-label]="colapsada() ? 'Expandir menu lateral' : 'Recolher menu lateral'"
            [title]="colapsada() ? 'Expandir menu' : 'Recolher menu'"
            (click)="toggleSidebar()"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>

          <a routerLink="/admin/dashboard" class="pf-admin-brand" (click)="drawerAberto.set(false)">
            <span class="pf-admin-brand__circle font-editorial">{{ iniciaisUsuario() }}</span>
            <div class="pf-admin-brand__text">
              <strong>PF <span class="rose">✦</span> POWERFITNESS</strong>
              <small>GESTÃO DA LOJA</small>
            </div>
          </a>
        </div>

        <nav class="pf-sidebar__nav">
          @for (tab of tabs; track tab.route) {
            <a
              [routerLink]="tab.route"
              routerLinkActive="active"
              class="pf-sidebar-link"
              [title]="tab.label"
              (click)="drawerAberto.set(false)"
            >
              <span class="pf-sidebar-link__icon" aria-hidden="true">{{ tab.icon }}</span>
              <span class="pf-sidebar-link__label">{{ tab.label }}</span>
            </a>
          }
        </nav>

        <div class="pf-sidebar__footer">
          <div class="pf-sidebar-user">
            <span class="pf-admin-avatar">{{ iniciaisUsuario() }}</span>
            <div class="pf-sidebar-user__meta">
              <strong>{{ authService.userName() || 'Mariana' }}</strong>
              <small>{{ permissaoAtiva() }}</small>
            </div>
          </div>

          <button type="button" class="pf-sidebar-exit" (click)="sairAdmin()">
            <span aria-hidden="true">⎋</span>
            <span class="pf-sidebar-exit__label">Sair / Login Admin</span>
          </button>
        </div>
      </aside>

      <div class="pf-admin-main">
        <header class="pf-admin-topbar">
          <div class="pf-admin-topbar__left">
            <button
              type="button"
              class="pf-burger-btn pf-burger-btn--mobile"
              aria-label="Abrir menu lateral"
              (click)="drawerAberto.set(true)"
            >
              <span></span>
              <span></span>
              <span></span>
            </button>

            <div class="pf-global-search">
              <span aria-hidden="true">🔍</span>
              <input
                type="text"
                [ngModel]="buscaGlobal()"
                (ngModelChange)="buscaGlobal.set($event)"
                placeholder="Busca global (pedido, SKU, cliente)..."
              />
            </div>
          </div>

          <div class="pf-admin-session">
            <div class="pf-role-box">
              <label for="permissaoSelect">PERMISSÃO:</label>
              <select
                id="permissaoSelect"
                [ngModel]="permissaoAtiva()"
                (ngModelChange)="permissaoAtiva.set($event)"
              >
                <option value="Admin Master">Admin Master</option>
                <option value="Operador Logístico">Operador Logístico</option>
                <option value="Atendimento / Financeiro">Atendimento / Financeiro</option>
              </select>
            </div>

            <button type="button" class="pf-admin-exit" (click)="sairAdmin()">
              Sair / Login Admin
            </button>
          </div>
        </header>

        <main class="pf-admin-body">
          <div class="pf-admin-container fade-in">
            <router-outlet />
          </div>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .pf-admin-shell {
      --sidebar-w: 272px;
      --sidebar-collapsed-w: 84px;
      --topbar-h: 72px;
      min-height: 100vh;
      background: var(--pf-offwhite);
      display: flex;
    }

    .pf-sidebar {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
     
      z-index: 1050;
      background: linear-gradient(180deg, #4A112D 0%, #380B21 100%);
      color: #fff;
      display: flex;
      flex-direction: column;
      padding: 18px 14px;
      box-shadow: 10px 0 30px rgba(74, 17, 45, 0.14);
      transition: width 0.22s ease, transform 0.25s ease;
    }

    .pf-admin-shell.is-collapsed .pf-sidebar {
      width: var(--sidebar-collapsed-w);
    }

    .pf-sidebar__top {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 6px 18px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }

    .pf-admin-shell.is-collapsed .pf-sidebar__top {
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 4px 0 16px;
    }

    .pf-admin-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: #fff;
      min-width: 0;
      &__circle {
        width: 42px;
        height: 42px;
        border-radius: 9999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.1);
        display: grid;
        place-items: center;
        font-weight: 700;
        font-size: 13px;
        color: #F2DCE4;
        flex-shrink: 0;
      }
      strong {
        display: block;
        font-size: 12.5px;
        letter-spacing: 0.1em;
        white-space: nowrap;
      }
      small {
        display: block;
        font-size: 9.5px;
        letter-spacing: 0.14em;
        color: rgba(250, 247, 248, 0.65);
        white-space: nowrap;
      }
      .rose { color: var(--pf-rose); }
    }

    .pf-admin-shell.is-collapsed .pf-admin-brand__text,
    .pf-admin-shell.is-collapsed .pf-sidebar-link__label,
    .pf-admin-shell.is-collapsed .pf-sidebar-user__meta,
    .pf-admin-shell.is-collapsed .pf-sidebar-exit__label {
      display: none;
    }

    .pf-burger-btn {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-content: center;
      gap: 4px;
      cursor: pointer;
      flex-shrink: 0;
      span {
        display: block;
        width: 18px;
        height: 2px;
        border-radius: 2px;
      }
    }

    .pf-burger-btn--sidebar {
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.08);
      span { background: #fff; }
      &:hover { background: rgba(255, 255, 255, 0.16); }
    }

    .pf-burger-btn--mobile {
      display: none;
      border: 1px solid var(--pf-border);
      background: #fff;
      span { background: var(--pf-wine); }
      &:hover { background: #FDF2F7; }
    }

    .pf-sidebar__nav {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 16px 0;
    }

    .pf-sidebar-link {
      display: flex;
      align-items: center;
      gap: 12px;
      text-decoration: none;
      color: rgba(250, 247, 248, 0.85);
      font-size: 13px;
      font-weight: 600;
      padding: 11px 13px;
      border-radius: 12px;
      white-space: nowrap;
      transition: background 0.2s, color 0.2s;
      &__icon {
        width: 20px;
        text-align: center;
        flex-shrink: 0;
        font-size: 14px;
      }
      &:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #fff;
      }
      &.active {
        background: var(--pf-rose);
        color: #fff;
      }
    }

    .pf-admin-shell.is-collapsed .pf-sidebar-link {
      justify-content: center;
      padding: 11px;
    }

    .pf-sidebar__footer {
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      padding-top: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .pf-sidebar-user {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 4px 6px;
      &__meta {
        flex: 1;
        min-width: 0;
        strong {
          display: block;
          font-size: 12.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        small {
          display: block;
          font-size: 10.5px;
          color: rgba(250, 247, 248, 0.7);
        }
      }
    }

    .pf-sidebar-exit {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      border-radius: 12px;
      padding: 9px 12px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      &:hover { background: rgba(255, 255, 255, 0.16); }
    }

    .pf-admin-main {
      flex: 1;
      margin-left: var(--sidebar-w);
      min-width: 0;
      transition: margin-left 0.22s ease;
    }

    .pf-admin-shell.is-collapsed .pf-admin-main {
      margin-left: var(--sidebar-collapsed-w);
    }

    .pf-admin-topbar {
      position: sticky;
      top: 0;
      z-index: 900;
      min-height: var(--topbar-h);
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--pf-border);
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      &__left {
        display: flex;
        align-items: center;
        gap: 12px;
        flex: 1;
        min-width: 240px;
      }
    }

    .pf-global-search {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #fff;
      border: 1px solid var(--pf-border);
      border-radius: 9999px;
      padding: 8px 16px;
      width: 100%;
      max-width: 420px;
      input {
        border: none;
        outline: none;
        background: transparent;
        font-size: 12.5px;
        width: 100%;
        color: var(--pf-wine);
      }
    }

    .pf-admin-session {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .pf-role-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #fff;
      border: 1px solid var(--pf-border);
      border-radius: 9999px;
      padding: 6px 14px;
      font-size: 11px;
      label {
        font-weight: 700;
        color: var(--pf-rose);
        letter-spacing: 0.06em;
      }
      select {
        border: none;
        background: transparent;
        font-size: 12px;
        font-weight: 700;
        color: var(--pf-wine);
        outline: none;
      }
    }

    .pf-admin-avatar {
      width: 32px;
      height: 32px;
      border-radius: 9999px;
      background: var(--pf-rose);
      color: #fff;
      display: grid;
      place-items: center;
      font-size: 11px;
      font-weight: 700;
      flex-shrink: 0;
    }

    .pf-admin-exit {
      background: var(--pf-wine);
      color: #fff;
      border: none;
      border-radius: 9999px;
      padding: 9px 18px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .pf-admin-body {
      padding: 24px 0 64px;
    }

    .pf-admin-container {
      max-width: 1320px;
      margin: 0 auto;
      padding: 0 24px;
    }

    .pf-sidebar-backdrop {
      display: none;
    }

    @media (max-width: 960px) {
      .pf-sidebar {
        transform: translateX(-100%);
        width: var(--sidebar-w) !important;
      }
      .pf-admin-shell.is-drawer-open .pf-sidebar {
        transform: translateX(0);
      }
      .pf-admin-shell.is-drawer-open .pf-sidebar__top {
        flex-direction: row;
        align-items: center;
      }
      .pf-admin-main,
      .pf-admin-shell.is-collapsed .pf-admin-main {
        margin-left: 0;
      }
      .pf-burger-btn--mobile {
        display: grid;
      }
      .pf-sidebar-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 1000;
        border: none;
        background: rgba(26, 7, 16, 0.48);
        cursor: pointer;
      }
    }
  `]
})
export class AdminLayoutComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  buscaGlobal = signal('');
  permissaoAtiva = signal('Admin Master');
  colapsada = signal(false);
  drawerAberto = signal(false);

  readonly iniciaisUsuario = computed(() => {
    const nome = (this.authService.userName() || 'PF').trim();
    const partes = nome.split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
    }
    return nome.slice(0, 2).toUpperCase();
  });

  readonly tabs = [
    { label: 'Dashboard', route: '/admin/dashboard', icon: '📊' },
    { label: 'Produtos & Variações', route: '/admin/produtos', icon: '🛍️' },
    { label: 'Controle de Estoque', route: '/admin/estoque', icon: '📦' },
    { label: 'Pedidos & Entregas', route: '/admin/pedidos', icon: '🚚' },
    { label: 'Clientes (LGPD)', route: '/admin/clientes', icon: '👥' },
    { label: 'Cupons & Promoções', route: '/admin/cupons', icon: '🏷️' },
    { label: 'Relatórios Gerenciais', route: '/admin/relatorios', icon: '📈' },
    { label: 'Permissões & Auditoria', route: '/admin/permissoes', icon: '🛡️' }
  ];

  toggleSidebar(): void {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      this.drawerAberto.update((v) => !v);
      return;
    }
    this.colapsada.update((v) => !v);
  }

  sairAdmin(): void {
    this.drawerAberto.set(false);
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}