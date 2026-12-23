import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../../core/services/api-config';
import { AuthService } from '../../../core/services/auth.service';
import { OrderService } from '../../../core/services/order.service';
import { EnderecoResponse, PedidoResponse } from '../../../core/models/api.models';

@Component({
  selector: 'app-account-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, CurrencyPipe],
  template: `
    <section class="pf-account-page fade-in">
      <div class="pf-container pf-account-layout">
        <!-- Menu Lateral -->
        <aside class="pf-account-sidebar">
          <div class="pf-profile-head">
            <span class="pf-avatar">{{ iniciais() }}</span>
            <div>
              <strong>{{ authService.userName() || 'Usuário' }}</strong>
              <small>{{ authService.userEmail() || '' }}</small>
            </div>
          </div>

          <nav class="pf-side-nav">
            <button type="button" [class.active]="aba() === 'pedidos'" (click)="aba.set('pedidos')">
              Meus Pedidos
            </button>
            <button type="button" [class.active]="aba() === 'enderecos'" (click)="aba.set('enderecos')">
              Meus Endereços
            </button>
            <button type="button" [class.active]="aba() === 'dados'" (click)="aba.set('dados')">
              Meus Dados
            </button>
            <button type="button" class="pf-logout" (click)="sair()">
              Sair da Conta
            </button>
          </nav>
        </aside>

        <!-- Conteúdo Principal -->
        <div class="pf-account-content">
          @if (erro()) {
            <div class="pf-error-banner">
              <span>{{ erro() }}</span>
            </div>
          }

          @if (aba() === 'pedidos') {
            <div class="pf-box-header">
              <div>
                <h1>Meus Pedidos</h1>
                <p>Acompanhe separadamente o status financeiro e o envio logístico de cada pedido.</p>
              </div>
              <span class="pf-count-pill">{{ pedidos().length }} pedidos</span>
            </div>

            @if (carregandoPedidos()) {
              <p>Carregando pedidos...</p>
            } @else {
              @for (ped of pedidos(); track ped.id) {
                <article class="pf-order-card">
                  <div class="pf-order-card__top">
                    <div>
                      <strong>Pedido #{{ ped.numeroPedido }}</strong>
                      <small>Pagamento via {{ ped.metodoPagamento || 'PIX' }}</small>
                    </div>
                    <div class="pf-order-badges">
                      <span class="b-fin">Financeiro: {{ ped.statusPagamento }}</span>
                      <span class="b-op">Entrega: {{ ped.statusPedido }}</span>
                    </div>
                  </div>

                  <div class="pf-order-items">
                    @for (it of ped.itens; track it.skuVariacao) {
                      <div class="pf-order-item-line">
                        <span>{{ it.quantidade }}x {{ it.nomeProduto }} ({{ it.descricaoVariacao }})</span>
                        <strong>{{ it.valorTotalItem | currency:'BRL' }}</strong>
                      </div>
                    }
                  </div>

                  <div class="pf-order-card__bottom">
                    <div class="pf-tracking-line">
                      <span>Rastreamento:</span>
                      <span class="pf-track-pill">{{ ped.codigoRastreio || 'Aguardando postagem' }}</span>
                    </div>
                    <strong class="pf-order-total">Total: {{ ped.valorTotal | currency:'BRL' }}</strong>
                  </div>
                </article>
              } @empty {
                <p>Você ainda não possui pedidos realizados.</p>
              }
            }
          }

          @if (aba() === 'enderecos') {
            <div class="pf-box-header">
              <div>
                <h1>Meus Endereços</h1>
                <p>Gerencie seus endereços de entrega cadastrados.</p>
              </div>
              <button type="button" class="pf-btn-new" (click)="abrirNovoEndereco()">
                + Novo Endereço
              </button>
            </div>

            @if (mostrarFormEndereco()) {
              <form class="pf-addr-form" [formGroup]="enderecoForm" (ngSubmit)="salvarEndereco()">
                <div class="pf-form-grid">
                  <input type="text" formControlName="identificacao" placeholder="Identificação (ex.: Casa, Studio)" />
                  <input type="text" formControlName="cep" placeholder="CEP (00000-000)" />
                  <input type="text" formControlName="logradouro" placeholder="Logradouro" />
                  <input type="text" formControlName="numero" placeholder="Número" />
                  <input type="text" formControlName="complemento" placeholder="Complemento (opcional)" />
                  <input type="text" formControlName="bairro" placeholder="Bairro" />
                  <input type="text" formControlName="cidade" placeholder="Cidade" />
                  <input type="text" formControlName="estado" maxlength="2" placeholder="UF" />
                </div>
                <div class="pf-form-actions">
                  <button type="submit" class="pf-btn-new" [disabled]="salvandoEndereco()">
                    {{ salvandoEndereco() ? 'Salvando...' : (enderecoEmEdicaoId() ? 'Atualizar Endereço' : 'Salvar Endereço') }}
                  </button>
                  <button type="button" class="pf-btn-cancel" (click)="fecharFormEndereco()">Cancelar</button>
                </div>
              </form>
            }

            @if (carregandoEnderecos()) {
              <p>Carregando endereços...</p>
            } @else {
              <div class="pf-addr-cards">
                @for (end of enderecos(); track end.id) {
                  <div class="pf-addr-item" [class.principal]="end.principal">
                    <div class="pf-addr-item__head">
                      <strong>{{ end.identificacao }}</strong>
                      @if (end.principal) {
                        <span class="pf-badge-main">ENDEREÇO PRINCIPAL</span>
                      } @else {
                        <button type="button" class="pf-link-action" (click)="tornarPrincipal(end.id)">Tornar principal</button>
                      }
                    </div>
                    <p>{{ end.logradouro }}, {{ end.numero }}</p>
                    @if (end.complemento) { <p>{{ end.complemento }}</p> }
                    <p>{{ end.bairro }} — {{ end.cidade }}/{{ end.estado }}</p>
                    <strong class="pf-cep">CEP: {{ end.cep }}</strong>

                    <div class="pf-addr-actions">
                      <button type="button" (click)="editarEndereco(end)">Editar</button>
                      <button type="button" class="del" (click)="excluirEndereco(end.id)">Excluir</button>
                    </div>
                  </div>
                } @empty {
                  <p>Nenhum endereço cadastrado.</p>
                }
              </div>
            }
          }

          @if (aba() === 'dados') {
            <div class="pf-box-header">
              <div>
                <h1>Meus Dados</h1>
                <p>Informações da sua conta e preferências de privacidade (LGPD).</p>
              </div>
            </div>
            <div class="pf-data-box">
              <p><strong>Nome:</strong> {{ authService.userName() || 'Não informado' }}</p>
              <p><strong>E-mail:</strong> {{ authService.userEmail() || 'Não informado' }}</p>
            </div>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .pf-account-page { padding: 32px 0 72px; }
    .pf-account-layout { display: grid; grid-template-columns: 270px 1fr; gap: 26px; align-items: start; }
    .pf-account-sidebar, .pf-account-content {
      background: var(--pf-white); border: 1px solid var(--pf-border); border-radius: 22px; padding: 24px;
    }
    .pf-error-banner {
      background: #FFF1F2; border: 1px solid #FECDD3; color: #BE123C; border-radius: 12px;
      padding: 12px 16px; margin-bottom: 18px; font-size: 13px; font-weight: 600;
    }
    .pf-profile-head {
      display: flex; align-items: center; gap: 12px; padding-bottom: 18px; border-bottom: 1px solid var(--pf-border); margin-bottom: 16px;
      strong { display: block; font-size: 14px; }
      small { font-size: 11.5px; color: rgba(74,17,45,0.6); }
    }
    .pf-avatar {
      width: 42px; height: 42px; border-radius: 9999px; background: var(--pf-plum); color: #fff;
      display: grid; place-items: center; font-weight: 700; font-size: 13px; flex-shrink: 0;
    }
    .pf-side-nav {
      display: flex; flex-direction: column; gap: 8px;
      button {
        text-align: left; padding: 12px 16px; border-radius: 14px; border: none; background: transparent;
        color: var(--pf-wine); font-size: 13px; font-weight: 600; cursor: pointer;
        &.active { background: var(--pf-plum); color: #fff; }
        &.pf-logout { color: rgba(74,17,45,0.75); margin-top: 8px; }
      }
    }
    .pf-box-header {
      display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 18px;
      border-bottom: 1px solid var(--pf-border); margin-bottom: 22px;
      h1 { font-size: 24px; }
      p { font-size: 13px; color: rgba(74,17,45,0.65); margin-top: 4px; }
    }
    .pf-count-pill { background: #FCE7F3; color: var(--pf-plum); font-size: 12px; font-weight: 700; padding: 6px 14px; border-radius: 9999px; }
    .pf-order-card {
      border: 1px solid var(--pf-border); border-radius: 18px; padding: 20px; margin-bottom: 16px;
      &__top { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 14px; border-bottom: 1px solid var(--pf-border); small { display: block; color: rgba(74,17,45,0.6); margin-top: 4px; } }
      &__bottom { display: flex; justify-content: space-between; align-items: center; padding-top: 14px; border-top: 1px solid var(--pf-border); margin-top: 14px; }
    }
    .pf-order-badges { display: flex; gap: 8px; flex-wrap: wrap; }
    .b-fin { background: #DCFCE7; color: #166534; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; }
    .b-op { background: #FCE7F3; color: var(--pf-plum); font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; }
    .pf-order-items { padding-top: 14px; display: flex; flex-direction: column; gap: 8px; }
    .pf-order-item-line { display: flex; justify-content: space-between; font-size: 13px; }
    .pf-tracking-line { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
    .pf-track-pill { background: #F4EFF1; padding: 4px 12px; border-radius: 8px; font-size: 12px; }
    .pf-order-total { font-size: 16px; }
    .pf-btn-new {
      padding: 10px 18px; border-radius: 9999px; border: none; background: var(--pf-plum); color: #fff;
      font-size: 12.5px; font-weight: 600; cursor: pointer;
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }
    .pf-btn-cancel {
      padding: 10px 18px; border-radius: 9999px; border: 1px solid var(--pf-border); background: #fff;
      color: var(--pf-wine); font-size: 12.5px; font-weight: 600; cursor: pointer;
    }
    .pf-form-actions { display: flex; gap: 10px; }
    .pf-addr-form { background: #FAF5F7; border-radius: 16px; padding: 18px; margin-bottom: 20px; }
    .pf-form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 14px; input { height: 40px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 12px; background: #fff; } }
    .pf-addr-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .pf-addr-item {
      border: 1.5px solid var(--pf-border); border-radius: 18px; padding: 20px;
      &.principal { border-color: var(--pf-plum); }
      &__head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
      p { font-size: 13px; color: rgba(74,17,45,0.75); line-height: 1.5; }
    }
    .pf-badge-main { background: var(--pf-rose); color: #fff; font-size: 10px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; }
    .pf-link-action { background: none; border: none; color: var(--pf-plum); font-size: 12px; font-weight: 600; cursor: pointer; }
    .pf-cep { display: block; margin-top: 10px; font-size: 12.5px; color: var(--pf-plum); }
    .pf-addr-actions { display: flex; gap: 14px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--pf-border); button { background: none; border: none; font-size: 12.5px; font-weight: 600; color: var(--pf-wine); cursor: pointer; &.del { color: #DC2626; } } }
    .pf-data-box { display: flex; flex-direction: column; gap: 10px; font-size: 13.5px; }
    @media (max-width: 900px) { .pf-account-layout, .pf-addr-cards { grid-template-columns: 1fr; } }
  `]
})
export class AccountPageComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly orderService = inject(OrderService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  aba = signal<'pedidos' | 'enderecos' | 'dados'>('pedidos');
  pedidos = signal<PedidoResponse[]>([]);
  enderecos = signal<EnderecoResponse[]>([]);
  carregandoPedidos = signal<boolean>(true);
  carregandoEnderecos = signal<boolean>(true);
  salvandoEndereco = signal<boolean>(false);
  mostrarFormEndereco = signal<boolean>(false);
  enderecoEmEdicaoId = signal<number | null>(null);
  erro = signal<string | null>(null);

  enderecoForm = this.fb.nonNullable.group({
    identificacao: ['', Validators.required],
    cep: ['', Validators.required],
    logradouro: ['', Validators.required],
    numero: ['', Validators.required],
    complemento: [''],
    bairro: ['', Validators.required],
    cidade: ['', Validators.required],
    estado: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(2)]],
    principal: [false]
  });

  iniciais(): string {
    const nome = (this.authService.userName() || '').trim();
    if (!nome) {
      const email = (this.authService.userEmail() || 'U').trim();
      return email.slice(0, 2).toUpperCase();
    }
    return nome
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();
  }

  ngOnInit(): void {
    this.carregarPedidos();
    this.carregarEnderecos();
  }

  private carregarPedidos(): void {
    this.carregandoPedidos.set(true);
    this.erro.set(null);

    this.orderService.listarPedidos().subscribe({
      next: (lista) => {
        this.pedidos.set(lista ?? []);
        this.carregandoPedidos.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar seus pedidos.');
        this.carregandoPedidos.set(false);
      }
    });
  }

  private carregarEnderecos(): void {
    this.carregandoEnderecos.set(true);

    this.orderService.listarEnderecos().subscribe({
      next: (lista) => {
        this.enderecos.set(lista ?? []);
        this.carregandoEnderecos.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar seus endereços.');
        this.carregandoEnderecos.set(false);
      }
    });
  }

  abrirNovoEndereco(): void {
    this.enderecoEmEdicaoId.set(null);
    this.enderecoForm.reset({
      identificacao: '',
      cep: '',
      logradouro: '',
      numero: '',
      complemento: '',
      bairro: '',
      cidade: '',
      estado: '',
      principal: this.enderecos().length === 0
    });
    this.mostrarFormEndereco.set(true);
  }

  fecharFormEndereco(): void {
    this.mostrarFormEndereco.set(false);
    this.enderecoEmEdicaoId.set(null);
    this.enderecoForm.reset();
  }

  salvarEndereco(): void {
    if (this.enderecoForm.invalid) return;

    this.salvandoEndereco.set(true);
    this.erro.set(null);

    const raw = this.enderecoForm.getRawValue();
    const payload = {
      ...raw,
      estado: raw.estado.trim().toUpperCase()
    };

    const editId = this.enderecoEmEdicaoId();

    if (editId !== null) {
      this.http.put<EnderecoResponse>(`${this.baseUrl}/customer/addresses/${editId}`, payload).subscribe({
        next: () => {
          this.salvandoEndereco.set(false);
          this.fecharFormEndereco();
          this.carregarEnderecos();
        },
        error: () => {
          this.salvandoEndereco.set(false);
          this.erro.set('Não foi possível atualizar o endereço.');
        }
      });
      return;
    }

    this.orderService.criarEndereco(payload).subscribe({
      next: () => {
        this.salvandoEndereco.set(false);
        this.fecharFormEndereco();
        this.carregarEnderecos();
      },
      error: () => {
        this.salvandoEndereco.set(false);
        this.erro.set('Não foi possível cadastrar o endereço.');
      }
    });
  }

  tornarPrincipal(id: number): void {
    this.erro.set(null);
    this.orderService.definirEnderecoPrincipal(id).subscribe({
      next: () => this.carregarEnderecos(),
      error: () => this.erro.set('Não foi possível definir o endereço principal.')
    });
  }

  editarEndereco(end: EnderecoResponse): void {
    this.enderecoEmEdicaoId.set(end.id);
    this.mostrarFormEndereco.set(true);
    this.enderecoForm.patchValue({
      identificacao: end.identificacao,
      cep: end.cep,
      logradouro: end.logradouro,
      numero: end.numero,
      complemento: end.complemento ?? '',
      bairro: end.bairro,
      cidade: end.cidade,
      estado: end.estado,
      principal: end.principal
    });
  }

  excluirEndereco(id: number): void {
    this.erro.set(null);
    this.http.delete(`${this.baseUrl}/customer/addresses/${id}`).subscribe({
      next: () => this.carregarEnderecos(),
      error: () => this.erro.set('Não foi possível excluir o endereço.')
    });
  }

  sair(): void {
    this.authService.logout();
    this.router.navigate(['/']);
  }
}