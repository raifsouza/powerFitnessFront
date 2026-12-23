import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { CatalogService } from '../../../../core/services/catalog.service';
import { AdminService } from '../../../../core/services/admin.service';
import { ProdutoResponse } from '../../../../core/models/api.models';

interface EstoqueSkuRow {
  variacaoId?: number;
  sku: string;
  produto: string;
  variacao: string;
  minimo: number;
  saldo: number;
  reservado: number;
}

interface MovimentacaoRow {
  dataHora: string;
  sku: string;
  tipo: string;
  quantidade: number;
  motivo: string;
}

interface EstoqueApiResponse {
  variacaoId?: number;
  saldoDisponivel?: number;
  saldoReservado?: number;
  estoqueMinimo?: number;
}

interface MovimentacaoApiItem {
  dataHora?: string;
  criadoEm?: string;
  sku?: string;
  variacaoSku?: string;
  tipo?: string;
  tipoMovimentacao?: string;
  quantidade?: number;
  motivo?: string;
}

interface MovimentacaoPageResponse {
  content?: MovimentacaoApiItem[];
}

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">CONTROLE TRANSACIONAL</span>
        <h1>Estoque e Movimentações por SKU</h1>
      </div>
      <button type="button" class="btn-adm-solid" (click)="abrirMovimentacao()">
        + REGISTRAR MOVIMENTAÇÃO
      </button>
    </div>

    @if (erro()) {
      <div class="pf-mov-box">
        <p class="danger-txt">{{ erro() }}</p>
      </div>
    }

    <div class="pf-subtabs">
      <button type="button" class="pf-subtab" [class.active]="aba() === 'posicao'" (click)="aba.set('posicao')">
        Posição de Estoque por Variação ({{ itens().length }} SKUs • {{ totalPecas() }} un.)
      </button>
      <button type="button" class="pf-subtab" [class.active]="aba() === 'historico'" (click)="selecionarHistorico()">
        Histórico de Movimentações ({{ historico().length }})
      </button>
    </div>

    @if (formAberto()) {
      <form class="pf-mov-box" (submit)="confirmarMovimentacao($event)">
        <h3>Registrar Entrada / Ajuste de Estoque</h3>
        <div class="pf-mov-grid">
          <select [(ngModel)]="skuSelecionado" name="skuSelecionado">
            @for (it of itens(); track it.sku) {
              <option [value]="it.sku">{{ it.sku }} — {{ it.produto }} ({{ it.variacao }})</option>
            }
          </select>
          <input type="number" [(ngModel)]="qtdMovimentar" name="qtdMovimentar" placeholder="Qtd (ex.: 10 ou -2)" required />
          <input type="text" [(ngModel)]="motivoMov" name="motivoMov" placeholder="Motivo (ex.: Reposição de fábrica)" required />
          <div class="pf-mov-actions">
            <button type="submit" class="btn-adm-solid" [disabled]="enviando()">
              {{ enviando() ? 'Salvando...' : 'Aplicar' }}
            </button>
            <button type="button" class="btn-adm-outline" [disabled]="enviando()" (click)="cancelarMovimentacao()">
              Cancelar
            </button>
          </div>
        </div>
      </form>
    }

    @if (carregando()) {
      <div class="pf-mov-box">
        <p>Carregando estoque do banco...</p>
      </div>
    } @else if (aba() === 'posicao') {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>SKU</th>
              <th>PRODUTO &amp; VARIAÇÃO</th>
              <th>ESTOQUE MÍNIMO</th>
              <th>SALDO (DISP. / RES.)</th>
              <th>STATUS ALERTA</th>
              <th>MOVIMENTAR</th>
            </tr>
          </thead>
          <tbody>
            @for (it of itens(); track it.sku) {
              <tr>
                <td><strong class="sku-link">{{ it.sku }}</strong></td>
                <td>
                  <strong>{{ it.produto }}</strong>
                  <small>{{ it.variacao }}</small>
                </td>
                <td>{{ it.minimo }} un.</td>
                <td>
                  <strong [class.zero-txt]="it.saldo === 0">{{ it.saldo }} un.</strong>
                  <small>Reservado: {{ it.reservado }} un.</small>
                </td>
                <td>
                  @if (it.saldo === 0) {
                    <span class="st-badge esgotado">Esgotado</span>
                  } @else if (it.saldo <= it.minimo) {
                    <span class="st-badge baixo">Estoque Baixo</span>
                  } @else {
                    <span class="st-badge normal">Normal</span>
                  }
                </td>
                <td>
                  <button type="button" class="btn-entry" (click)="prepararEntrada(it.sku)">
                    Entrada / Ajuste
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6">Nenhum SKU encontrado no banco.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>DATA / HORA</th>
              <th>SKU</th>
              <th>TIPO</th>
              <th>QUANTIDADE</th>
              <th>MOTIVO</th>
            </tr>
          </thead>
          <tbody>
            @for (m of historico(); track m.dataHora + m.sku + m.motivo) {
              <tr>
                <td>{{ m.dataHora }}</td>
                <td><strong>{{ m.sku }}</strong></td>
                <td>{{ m.tipo }}</td>
                <td><strong>{{ m.quantidade > 0 ? '+' + m.quantidade : m.quantidade }}</strong></td>
                <td>{{ m.motivo }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5">Nenhuma movimentação registrada.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: [`
    .pf-adm-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; h1 { font-size: 28px; } }
    .pf-adm-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: var(--pf-rose); }
    .btn-adm-solid { background: var(--pf-wine); color: #fff; border: none; border-radius: 9999px; padding: 12px 22px; font-size: 12px; font-weight: 700; cursor: pointer; &:disabled { opacity: 0.6; cursor: not-allowed; } }
    .btn-adm-outline { background: #fff; color: var(--pf-wine); border: 1px solid var(--pf-border); border-radius: 9999px; padding: 11px 18px; font-size: 12px; font-weight: 700; cursor: pointer; &:disabled { opacity: 0.6; cursor: not-allowed; } }
    .danger-txt { color: #BE123C; font-size: 13px; font-weight: 600; }
    .pf-subtabs { display: flex; gap: 10px; margin-bottom: 20px; flex-wrap: wrap; }
    .pf-subtab {
      padding: 10px 20px; border-radius: 9999px; border: 1px solid var(--pf-border); background: #fff;
      color: var(--pf-wine); font-size: 12.5px; font-weight: 700; cursor: pointer;
      &.active { background: var(--pf-plum); color: #fff; border-color: var(--pf-plum); }
    }
    .pf-mov-box { background: #fff; border: 1px solid var(--pf-border); border-radius: 20px; padding: 20px; margin-bottom: 20px; h3 { font-size: 15px; margin-bottom: 12px; } }
    .pf-mov-grid { display: grid; grid-template-columns: 1.5fr 0.7fr 1.3fr auto; gap: 10px; align-items: center; select, input { height: 40px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 12px; } }
    .pf-mov-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .pf-table-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 8px 20px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 16px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 18px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; vertical-align: middle; strong { display: block; } small { display: block; font-size: 11.5px; color: rgba(74,17,45,0.6); } }
    .sku-link { color: var(--pf-plum); font-size: 12.5px; }
    .zero-txt { color: #BE123C; }
    .st-badge { font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 9999px; display: inline-block; }
    .normal { background: #DCFCE7; color: #15803d; }
    .baixo { background: #FEF3C7; color: #B45309; }
    .esgotado { background: #FFE4E6; color: #BE123C; }
    .btn-entry { background: #FDF2F8; border: 1px solid #F2DCE4; color: var(--pf-plum); border-radius: 14px; padding: 8px 16px; font-size: 12px; font-weight: 700; cursor: pointer; line-height: 1.25; }
  `]
})
export class AdminInventoryComponent implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly adminService = inject(AdminService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  aba = signal<'posicao' | 'historico'>('posicao');
  formAberto = signal(false);
  carregando = signal(true);
  enviando = signal(false);
  erro = signal<string | null>(null);

  skuSelecionado = '';
  qtdMovimentar = 10;
  motivoMov = 'Reposição de estoque';

  itens = signal<EstoqueSkuRow[]>([]);
  historico = signal<MovimentacaoRow[]>([]);

  totalPecas = computed(() =>
    this.itens().reduce((acc, it) => acc + (Number(it.saldo) || 0), 0)
  );

  ngOnInit(): void {
    this.carregarEstoque();
    this.carregarHistorico();
  }

  carregarEstoque(): void {
    this.carregando.set(true);
    this.erro.set(null);

    this.catalogService.listarProdutos().subscribe({
      next: (produtos: ProdutoResponse[]) => {
        const linhas: EstoqueSkuRow[] = [];
        for (const p of produtos ?? []) {
          for (const v of p.variacoes ?? []) {
            const partes = [
              v.cor ? `Cor: ${v.cor}` : null,
              v.tamanho ? `Tam: ${v.tamanho}` : null,
              v.numeracao ? `Num: ${v.numeracao}` : null
            ].filter(Boolean);

            linhas.push({
              variacaoId: v.id,
              sku: v.sku,
              produto: p.nome,
              variacao: partes.length > 0 ? partes.join(' • ') : 'Variação padrão',
              minimo: 5,
              saldo: v.estoqueDisponivel ?? 0,
              reservado: 0
            });
          }
        }

        if (linhas.length === 0) {
          this.aplicarLinhasEstoque(linhas);
          return;
        }

        const consultas = linhas.map(l => {
          if (!l.variacaoId) {
            return of<EstoqueApiResponse | null>(null);
          }
          return this.http
            .get<EstoqueApiResponse>(`${this.baseUrl}/admin/inventory/variations/${l.variacaoId}`)
            .pipe(catchError(() => of(null)));
        });

        forkJoin(consultas)
          .pipe(
            map(respostas =>
              linhas.map((linha, idx) => {
                const resp = respostas[idx];
                if (!resp) return linha;
                return {
                  ...linha,
                  saldo: typeof resp.saldoDisponivel === 'number' ? resp.saldoDisponivel : linha.saldo,
                  reservado: typeof resp.saldoReservado === 'number' ? resp.saldoReservado : linha.reservado,
                  minimo: typeof resp.estoqueMinimo === 'number' ? resp.estoqueMinimo : linha.minimo
                };
              })
            )
          )
          .subscribe({
            next: (atualizadas) => this.aplicarLinhasEstoque(atualizadas),
            error: () => this.aplicarLinhasEstoque(linhas)
          });
      },
      error: () => {
        this.erro.set('Não foi possível carregar a posição de estoque da API.');
        this.carregando.set(false);
      }
    });
  }

  private aplicarLinhasEstoque(linhas: EstoqueSkuRow[]): void {
    this.itens.set(linhas);
    if (!this.skuSelecionado && linhas.length > 0) {
      this.skuSelecionado = linhas[0].sku;
    }
    this.carregando.set(false);
  }

  carregarHistorico(): void {
    this.http
      .get<MovimentacaoApiItem[] | MovimentacaoPageResponse>(
        `${this.baseUrl}/admin/inventory/movements`
      )
      .subscribe({
        next: (resp) => {
          const bruta = Array.isArray(resp) ? resp : (resp?.content ?? []);
          const normalizada: MovimentacaoRow[] = bruta.map((m) => ({
            dataHora: m.dataHora ?? m.criadoEm ?? new Date().toLocaleString('pt-BR'),
            sku: m.sku ?? m.variacaoSku ?? '-',
            tipo: m.tipo ?? m.tipoMovimentacao ?? 'AJUSTE',
            quantidade: Number(m.quantidade ?? 0),
            motivo: m.motivo ?? ''
          }));
          this.historico.set(normalizada);
        },
        error: () => {
          this.erro.set('Não foi possível carregar o histórico de movimentações da API.');
        }
      });
  }

  selecionarHistorico(): void {
    this.aba.set('historico');
    this.carregarHistorico();
  }

  abrirMovimentacao(): void {
    this.formAberto.update(v => !v);
  }

  cancelarMovimentacao(): void {
    this.formAberto.set(false);
    this.qtdMovimentar = 10;
    this.motivoMov = 'Reposição de estoque';
  }

  prepararEntrada(sku: string): void {
    this.skuSelecionado = sku;
    this.qtdMovimentar = 10;
    this.formAberto.set(true);
  }

  confirmarMovimentacao(e: Event): void {
    e.preventDefault();
    const delta = Number(this.qtdMovimentar);
    if (!this.skuSelecionado || !delta) return;

    const itemAtual = this.itens().find(i => i.sku === this.skuSelecionado);
    if (!itemAtual?.variacaoId) {
      this.erro.set('Variação não identificada para o SKU selecionado.');
      return;
    }

    this.enviando.set(true);
    this.erro.set(null);

    const tipo = delta > 0 ? 'ENTRADA' : 'AJUSTE';
    const quantidadeAbsoluta = Math.abs(delta);
    const motivoLimpo = this.motivoMov.trim() || 'Ajuste de estoque';

    this.http
      .post(`${this.baseUrl}/admin/inventory/movements`, {
        variacaoId: itemAtual.variacaoId,
        tipo,
        quantidade: quantidadeAbsoluta,
        motivo: motivoLimpo
      })
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.cancelarMovimentacao();
          this.carregarEstoque();
          this.carregarHistorico();
        },
        error: (err) => {
          this.enviando.set(false);
          this.erro.set(
            err?.error?.message || 'Falha ao registrar movimentação de estoque na API.'
          );
        }
      });
  }
}