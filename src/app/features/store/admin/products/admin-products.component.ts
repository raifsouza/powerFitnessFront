import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '../../../../core/services/api-config';
import { CatalogService, CategoriaResponse } from '../../../../core/services/catalog.service';
import { AdminService } from '../../../../core/services/admin.service';
import { ProdutoResponse } from '../../../../core/models/api.models';

const NUMERACAO_POR_TAMANHO: Record<string, string> = {
  PP: '34,36',
  P: '38,40',
  M: '42,44',
  G: '46,48',
  GG: '50,52'
};

interface VariacaoFormItem {
  sku: string;
  cor: string;
  tamanho: string;
  numeracao: string;
  quantidade: number;
  estoqueMinimo: number;
}

interface VariacaoAdmin {
  rotulo: string;
  saldo: number;
}

interface ProdutoAdminRow {
  id: number;
  nome: string;
  skuBase: string;
  referencia: string;
  imagem: string;
  categoria: string;
  marca: string;
  preco: number;
  precoPromo?: number;
  variacoes: VariacaoAdmin[];
  destaque: boolean;
  capa: boolean;
  ativo: boolean;
}

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [CommonModule, FormsModule, CurrencyPipe],
  template: `
    <div class="pf-adm-head">
      <div>
        <span class="pf-adm-eyebrow">CATÁLOGO &amp; SKUS</span>
        <h1>Produtos e Variações</h1>
      </div>
      <button type="button" class="btn-adm-solid" (click)="toggleFormNovo()">
        + CADASTRAR NOVO PRODUTO
      </button>
    </div>

    @if (erro()) {
      <div class="pf-box-card">
        <p class="danger-text">{{ erro() }}</p>
      </div>
    }

    @if (mostrarFormNovo()) {
      <form class="pf-box-card pf-new-form" (submit)="salvarNovoProduto($event)">
        <h3>Cadastro Completo de Produto</h3>

        <div class="pf-grid-3">
          <div class="pf-field">
            <label>Nome do Produto *</label>
            <input type="text" [(ngModel)]="form.nome" name="nome" placeholder="Ex.: Conjunto Seamless Sculpt Ameixa" required />
          </div>

          <div class="pf-field">
            <label>Categoria *</label>
            <select [(ngModel)]="form.categoriaId" name="categoriaId" required>
              @if (categorias().length === 0) {
                <option [ngValue]="null" disabled>Nenhuma categoria encontrada</option>
              } @else {
                @for (c of categorias(); track c.id) {
                  <option [ngValue]="c.id">{{ c.nome }}</option>
                }
              }
            </select>
          </div>

          <div class="pf-field">
            <label>Marca *</label>
            <input type="text" [(ngModel)]="form.marca" name="marca" placeholder="Ex.: PowerFit Signature" required />
          </div>

          <div class="pf-field">
            <label>SKU Base *</label>
            <input type="text" [(ngModel)]="form.skuBase" name="skuBase" placeholder="Ex.: PF-LG-PLUM" required />
          </div>

          <div class="pf-field">
            <label>Código de Referência</label>
            <input type="text" [(ngModel)]="form.codigoReferencia" name="codigoReferencia" placeholder="Ex.: REF-2026-001" />
          </div>

          <div class="pf-field">
            <label>Preço de Venda (R$) *</label>
            <input type="number" [(ngModel)]="form.precoVenda" name="precoVenda" step="0.01" min="0.01" required />
          </div>

          <div class="pf-field">
            <label>Preço Promocional (R$)</label>
            <input type="number" [(ngModel)]="form.precoPromocional" name="precoPromocional" step="0.01" min="0" placeholder="Opcional" />
          </div>

          <div class="pf-field pf-col-span-2">
            <label>Descrição</label>
            <input type="text" [(ngModel)]="form.descricao" name="descricao" placeholder="Detalhes do produto, tecido, compressão..." />
          </div>
        </div>

        <!-- Upload do Computador ou Celular + Barra de Progresso -->
        <div class="pf-subblock">
          <div class="pf-subblock__head">
            <h4>Imagens do Produto (Computador, Celular ou URL)</h4>
            <div class="pf-actions-inline">
              <label class="btn-adm-outline pf-file-btn">
                Escolher do Dispositivo
                <input type="file" accept="image/*" multiple (change)="onArquivosSelecionados($event)" hidden />
              </label>
              <button type="button" class="btn-adm-outline" (click)="adicionarImagem()">+ URL Manual</button>
            </div>
          </div>

          @if (carregandoImagens() || progressoImagem() > 0) {
            <div class="pf-upload-progress">
              <div class="pf-upload-progress__meta">
                <span>{{ statusUploadImagem() }}</span>
                <strong>{{ progressoImagem() }}%</strong>
              </div>
              <div class="pf-progress-track">
                <div class="pf-progress-fill" [style.width.%]="progressoImagem()"></div>
              </div>
            </div>
          }

          @for (img of form.imagens; track $index; let i = $index) {
            <div class="pf-img-row">
              <input
                type="text"
                [(ngModel)]="form.imagens[i]"
                [name]="'img_' + i"
                placeholder="Selecione uma foto no dispositivo ou informe uma URL válida"
              />
              @if (form.imagens[i].trim()) {
                <img class="pf-img-preview" [src]="form.imagens[i].trim()" alt="Prévia da imagem" />
              }
              @if (form.imagens.length > 1) {
                <button type="button" class="btn-remove" (click)="removerImagem(i)">Remover</button>
              }
            </div>
          }
        </div>

        <!-- Gerador Rápido de Grade Separada (Cor x Tamanho) -->
        <div class="pf-subblock">
          <div class="pf-subblock__head">
            <h4>Gerar Variações Separadas (Cor × Tamanho)</h4>
          </div>
          <div class="pf-grade-builder">
            <input
              type="text"
              [(ngModel)]="gradeCoresTexto"
              name="gradeCoresTexto"
              placeholder="Cores separadas por vírgula (ex.: Ameixa, Amarelo, Preto, Azul)"
            />
            <input
              type="text"
              [(ngModel)]="gradeTamanhosTexto"
              name="gradeTamanhosTexto"
              placeholder="Tamanhos (PP, P, M, G, GG)"
            />
            <input
              type="number"
              [(ngModel)]="gradeQuantidadePadrao"
              name="gradeQuantidadePadrao"
              min="0"
              placeholder="Qtd inicial"
            />
            <button type="button" class="btn-adm-outline" (click)="gerarGradeVariacoes()">
              Gerar Combinações
            </button>
          </div>
        </div>

        <!-- Variações Individuais -->
        <div class="pf-subblock">
          <div class="pf-subblock__head">
            <h4>Variações Cadastradas (Numeração automática por tamanho)</h4>
            <button type="button" class="btn-adm-outline" (click)="adicionarVariacao()">+ Adicionar Linha</button>
          </div>

          @for (v of form.variacoes; track $index; let i = $index) {
            <div class="pf-var-grid">
              <input type="text" [(ngModel)]="v.sku" [name]="'v_sku_' + i" placeholder="SKU (ex.: PF-LG-AMEIXA-P)" required />
              <input type="text" [(ngModel)]="v.cor" [name]="'v_cor_' + i" placeholder="Cor única (ex.: Ameixa)" required />
              <select
                [(ngModel)]="v.tamanho"
                [name]="'v_tam_' + i"
                (ngModelChange)="aoAlterarTamanho(v, $event)"
              >
                <option value="">Sem letra</option>
                <option value="PP">PP</option>
                <option value="P">P</option>
                <option value="M">M</option>
                <option value="G">G</option>
                <option value="GG">GG</option>
              </select>
              <input type="text" [(ngModel)]="v.numeracao" [name]="'v_num_' + i" placeholder="Numeração (ex.: 38,40)" />
              <input type="number" [(ngModel)]="v.quantidade" [name]="'v_qtd_' + i" min="0" placeholder="Qtd" required />
              @if (form.variacoes.length > 1) {
                <button type="button" class="btn-remove" (click)="removerVariacao(i)">✕</button>
              }
            </div>
          }
        </div>

        <div class="pf-form-actions">
          <button type="submit" class="btn-adm-solid" [disabled]="salvando() || carregandoImagens()">
            {{ salvando() ? 'Salvando...' : 'Salvar Produto' }}
          </button>
          <button type="button" class="btn-adm-outline" (click)="mostrarFormNovo.set(false)">Cancelar</button>
        </div>
      </form>
    }

    <div class="pf-toolbar-card">
      <div class="pf-filters-left">
        <select [ngModel]="categoriaFiltro()" (ngModelChange)="categoriaFiltro.set($event)">
          <option value="todas">Todas as Categorias</option>
          @for (cat of categoriasDisponiveis(); track cat) {
            <option [value]="cat">{{ cat }}</option>
          }
        </select>

        <select [ngModel]="situacaoFiltro()" (ngModelChange)="situacaoFiltro.set($event)">
          <option value="todos">Situação: Todos</option>
          <option value="ativo">Ativos</option>
          <option value="inativo">Inativos</option>
        </select>
      </div>

      <span class="pf-count-txt">Exibindo <strong>{{ produtosFiltrados().length }}</strong> produtos cadastrados</span>
    </div>

    @if (carregando()) {
      <div class="pf-box-card">
        <p>Carregando produtos do banco...</p>
      </div>
    } @else {
      <div class="pf-table-card">
        <table>
          <thead>
            <tr>
              <th>PRODUTO / REF.</th>
              <th>CATEGORIA &amp; MARCA</th>
              <th>PREÇO / PROMO</th>
              <th>VARIAÇÕES &amp; SALDO TOTAL</th>
              <th>HOME</th>
              <th>SITUAÇÃO</th>
              <th>AÇÕES</th>
            </tr>
          </thead>
          <tbody>
            @for (p of produtosFiltrados(); track p.id) {
              <tr>
                <td>
                  <div class="pf-prod-cell">
                    <img [src]="p.imagem" [alt]="p.nome" />
                    <div>
                      <strong>{{ p.nome }}</strong>
                      <small>{{ p.skuBase }} • {{ p.referencia }}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <strong>{{ p.categoria }}</strong>
                  <small>{{ p.marca }}</small>
                </td>
                <td>
                  <strong class="plum-val">{{ (p.precoPromo ?? p.preco) | currency:'BRL' }}</strong>
                  @if (p.precoPromo) {
                    <del class="old-val">{{ p.preco | currency:'BRL' }}</del>
                  }
                </td>
                <td>
                  <div class="pf-var-summary">
                    {{ p.variacoes.length }} variações ({{ totalSaldo(p) }} un.)
                  </div>
                  <div class="pf-var-badges">
                    @for (v of p.variacoes.slice(0, 3); track v.rotulo) {
                      <span class="var-chip">{{ v.rotulo }}: <strong>{{ v.saldo }}</strong></span>
                    }
                    @if (p.variacoes.length > 3) {
                      <span class="var-more">+{{ p.variacoes.length - 3 }}</span>
                    }
                  </div>
                </td>
                <td>
                  <div class="pf-home-actions">
                    <button
                      type="button"
                      class="btn-star"
                      [class.active]="p.destaque"
                      (click)="alternarDestaque(p)"
                    >
                      ★ Destaque
                    </button>
                    <button
                      type="button"
                      class="btn-cover"
                      [class.active]="p.capa"
                      (click)="definirCapa(p)"
                    >
                      🖼 Capa
                    </button>
                  </div>
                </td>
                <td>
                  <span class="badge-ativo" [class.off]="!p.ativo">{{ p.ativo ? 'Ativo' : 'Inativo' }}</span>
                </td>
                <td>
                  <button type="button" class="btn-edit-var" (click)="alternarAtivo(p)">
                    {{ p.ativo ? 'Desativar' : 'Ativar' }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7">Nenhum produto encontrado no banco.</td>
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
    .btn-adm-solid { background: var(--pf-wine); color: #fff; border: none; border-radius: 9999px; padding: 12px 22px; font-size: 12px; font-weight: 700; letter-spacing: 0.06em; cursor: pointer; &:disabled { opacity: 0.6; cursor: not-allowed; } }
    .btn-adm-outline { background: #fff; color: var(--pf-wine); border: 1px solid var(--pf-border); border-radius: 9999px; padding: 9px 16px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .pf-file-btn { display: inline-flex; align-items: center; }
    .pf-actions-inline { display: flex; gap: 8px; flex-wrap: wrap; }
    .pf-box-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 20px; padding: 20px; margin-bottom: 18px; h3 { font-size: 16px; margin-bottom: 14px; } }
    .danger-text { color: #BE123C; font-size: 13px; font-weight: 600; }
    .pf-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px; }
    .pf-col-span-2 { grid-column: span 2; }
    .pf-field { display: flex; flex-direction: column; gap: 4px; label { font-size: 11.5px; font-weight: 600; color: var(--pf-wine); } input, select { height: 40px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 12px; background: #fff; color: var(--pf-wine); } }
    .pf-subblock { border-top: 1px solid var(--pf-border); padding-top: 14px; margin-top: 14px; margin-bottom: 14px; }
    .pf-subblock__head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; h4 { font-size: 13.5px; color: var(--pf-plum); } }
    .pf-upload-progress { background: #FAF5F7; border: 1px solid var(--pf-border); border-radius: 12px; padding: 10px 14px; margin-bottom: 12px; }
    .pf-upload-progress__meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--pf-wine); margin-bottom: 6px; }
    .pf-progress-track { width: 100%; height: 8px; background: #EFE3E8; border-radius: 9999px; overflow: hidden; }
    .pf-progress-fill { height: 100%; background: var(--pf-wine); border-radius: 9999px; transition: width 0.2s ease; }
    .pf-grade-builder { display: grid; grid-template-columns: 1.4fr 1fr 0.7fr auto; gap: 8px; input { height: 38px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 10px; } }
    .pf-img-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; input { flex: 1; height: 38px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 12px; } }
    .pf-img-preview { width: 38px; height: 44px; border-radius: 8px; object-fit: cover; border: 1px solid var(--pf-border); }
    .pf-var-grid { display: grid; grid-template-columns: 1.2fr 1fr 0.75fr 0.85fr 0.7fr auto; gap: 8px; margin-bottom: 8px; input, select { height: 38px; border-radius: 10px; border: 1px solid var(--pf-border); padding: 0 10px; background: #fff; color: var(--pf-wine); } }
    .btn-remove { background: #FFF1F2; color: #BE123C; border: 1px solid #FECDD3; border-radius: 10px; padding: 0 12px; font-size: 12px; font-weight: 700; cursor: pointer; height: 38px; }
    .pf-form-actions { display: flex; gap: 10px; margin-top: 14px; }
    .pf-toolbar-card {
      background: #fff; border: 1px solid var(--pf-border); border-radius: 18px; padding: 14px 20px;
      display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap;
    }
    .pf-filters-left { display: flex; gap: 12px; flex-wrap: wrap; select { height: 38px; border-radius: 12px; border: 1px solid var(--pf-border); padding: 0 14px; background: #fff; color: var(--pf-wine); font-weight: 500; } }
    .pf-count-txt { font-size: 12.5px; color: rgba(74,17,45,0.65); }
    .pf-table-card { background: #fff; border: 1px solid var(--pf-border); border-radius: 22px; padding: 8px 20px; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th { font-size: 11px; letter-spacing: 0.08em; color: rgba(74,17,45,0.55); padding: 16px 10px; border-bottom: 1px solid var(--pf-border); }
    td { padding: 18px 10px; border-bottom: 1px solid var(--pf-border); font-size: 13px; vertical-align: middle; }
    .pf-prod-cell { display: flex; align-items: center; gap: 12px; img { width: 46px; height: 54px; border-radius: 10px; object-fit: cover; } strong { display: block; } small { font-size: 11px; color: rgba(74,17,45,0.55); } }
    .plum-val { display: block; color: var(--pf-plum); font-size: 14px; }
    .old-val { font-size: 11.5px; color: rgba(74,17,45,0.42); }
    .pf-var-summary { font-size: 12.5px; font-weight: 700; margin-bottom: 6px; }
    .pf-var-badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .pf-home-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .btn-cover { background: #FAF5F7; border: 1px solid var(--pf-border); color: var(--pf-wine); border-radius: 9999px; padding: 6px 12px; font-size: 11.5px; font-weight: 700; cursor: pointer;
    &.active { background: var(--pf-wine); color: #fff; border-color: var(--pf-wine); }
    }
    .var-chip { background: #FAF5F7; border: 1px solid var(--pf-border); border-radius: 8px; padding: 3px 8px; font-size: 11px; }
    .var-more { font-size: 11px; color: var(--pf-rose); font-weight: 700; }
    .btn-star { background: #FDF2F8; border: 1px solid #FBCFE8; color: var(--pf-plum); border-radius: 9999px; padding: 6px 14px; font-size: 11.5px; font-weight: 700; cursor: pointer; &.active { background: #F5D0FE; } }
    .badge-ativo { background: #DCFCE7; color: #15803d; font-size: 11.5px; font-weight: 700; padding: 4px 12px; border-radius: 9999px; &.off { background: #F3F4F6; color: #6B7280; } }
    .btn-edit-var { background: #fff; border: 1px solid var(--pf-border); color: var(--pf-wine); border-radius: 12px; padding: 8px 14px; font-size: 11.5px; font-weight: 600; cursor: pointer; line-height: 1.25; }
  `]
})
export class AdminProductsComponent implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly adminService = inject(AdminService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  mostrarFormNovo = signal(false);
  carregando = signal(true);
  salvando = signal(false);
  carregandoImagens = signal(false);
  progressoImagem = signal(0);
  statusUploadImagem = signal('');
  erro = signal<string | null>(null);
  categoriaFiltro = signal('todas');
  situacaoFiltro = signal('todos');
  categorias = signal<CategoriaResponse[]>([]);

  gradeCoresTexto = 'Ameixa, Amarelo, Preto, Azul';
  gradeTamanhosTexto = 'PP, P, M, G, GG';
  gradeQuantidadePadrao = 5;

  form = {
    nome: '',
    categoriaId: null as number | null,
    marca: 'PowerFit Signature',
    skuBase: '',
    codigoReferencia: '',
    descricao: '',
    precoVenda: 249.9,
    precoPromocional: null as number | null,
    imagens: [''],
    variacoes: [
      { sku: '', cor: 'Ameixa', tamanho: 'P', numeracao: '38,40', quantidade: 5, estoqueMinimo: 5 }
    ] as VariacaoFormItem[]
  };

  produtos = signal<ProdutoAdminRow[]>([]);

  categoriasDisponiveis = computed(() => {
    const set = new Set(this.produtos().map(p => p.categoria).filter(Boolean));
    return Array.from(set);
  });

  produtosFiltrados = computed(() => {
    const cat = this.categoriaFiltro();
    const sit = this.situacaoFiltro();
    return this.produtos().filter(p => {
      if (cat !== 'todas' && p.categoria !== cat) return false;
      if (sit === 'ativo' && !p.ativo) return false;
      if (sit === 'inativo' && p.ativo) return false;
      return true;
    });
  });

  ngOnInit(): void {
    this.carregarCategorias();
    this.carregarProdutos();
  }

  private carregarCategorias(): void {
    this.catalogService.listarCategorias().subscribe({
      next: (cats) => {
        const lista = cats ?? [];
        this.categorias.set(lista);
        if (lista.length > 0 && this.form.categoriaId === null) {
          this.form.categoriaId = lista[0].id;
        }
      },
      error: () => {
        this.categorias.set([]);
      }
    });
  }

  carregarProdutos(): void {
    this.carregando.set(true);
    this.erro.set(null);

    this.catalogService.listarProdutos().subscribe({
      next: (lista) => {
        this.produtos.set((lista ?? []).map(item => this.mapearProduto(item)));
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set('Não foi possível carregar os produtos da API.');
        this.carregando.set(false);
      }
    });
  }

 private mapearProduto(p: ProdutoResponse): ProdutoAdminRow {
  const raw = p as unknown as Record<string, unknown>;
  const variacoes = (p.variacoes ?? []).map(v => {
    const vRaw = v as unknown as Record<string, unknown>;
    const saldo =
      Number(
        vRaw['estoqueDisponivel'] ??
        vRaw['estoqueAtual'] ??
        vRaw['quantidade'] ??
        vRaw['saldo'] ??
        0
      ) || 0;

    const partes = [v.cor, v.tamanho || v.numeracao].filter(Boolean);
    return {
      rotulo: partes.length > 0 ? partes.join(' ') : v.sku,
      saldo
    };
  });

  let capaLocalId: number | null = null;
  try {
    const salvo = localStorage.getItem('pf_hero_cover_product');
    if (salvo) {
      const parsed = JSON.parse(salvo) as { id?: number };
      capaLocalId = typeof parsed?.id === 'number' ? parsed.id : null;
    }
  } catch {
    capaLocalId = null;
  }

  return {
    id: p.id,
    nome: p.nome,
    skuBase: p.skuBase,
    referencia: p.codigoReferencia || `PROD-${p.id}`,
    imagem: p.imagens?.[0] || '/assets/images/placeholder-fitness.jpg',
    categoria: p.categoriaNome || 'Geral',
    marca: p.marca || 'PowerFit',
    preco: p.precoVenda,
    precoPromo: p.precoPromocional,
    variacoes,
    destaque: Boolean(p.destaqueHome),
    capa: Boolean(raw['capaHome']) || capaLocalId === p.id,
    ativo: Boolean(p.ativo)
  };
}

  totalSaldo(p: ProdutoAdminRow): number {
    return p.variacoes.reduce((acc, v) => acc + v.saldo, 0);
  }

  toggleFormNovo(): void {
    this.mostrarFormNovo.update(v => !v);
  }

  onArquivosSelecionados(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;

    this.carregandoImagens.set(true);
    this.progressoImagem.set(10);
    this.statusUploadImagem.set(`Carregando ${files.length} imagem(ns)...`);

    const novasImagens: string[] = [];
    let processados = 0;

    for (const file of files) {
      const reader = new FileReader();
      reader.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pctArquivo = ev.loaded / ev.total;
          const pctTotal = Math.min(95, Math.round(((processados + pctArquivo) / files.length) * 95));
          this.progressoImagem.set(pctTotal);
        }
      };
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          novasImagens.push(reader.result);
        }
        processados++;
        const pct = Math.round((processados / files.length) * 100);
        this.progressoImagem.set(pct);
        this.statusUploadImagem.set(`Processadas ${processados} de ${files.length} imagem(ns)`);

        if (processados === files.length) {
          const existentes = this.form.imagens.map(u => u.trim()).filter(Boolean);
          this.form.imagens = [...existentes, ...novasImagens];
          this.carregandoImagens.set(false);
          this.statusUploadImagem.set(`${novasImagens.length} imagem(ns) pronta(s) para salvar`);
        }
      };
      reader.onerror = () => {
        processados++;
        if (processados === files.length) {
          this.carregandoImagens.set(false);
          this.erro.set('Falha ao ler uma das imagens selecionadas.');
        }
      };
      reader.readAsDataURL(file);
    }

    input.value = '';
  }

  adicionarImagem(): void {
    this.form.imagens.push('');
  }

  removerImagem(index: number): void {
    this.form.imagens.splice(index, 1);
    if (this.form.imagens.length === 0) {
      this.form.imagens = [''];
    }
  }

  aoAlterarTamanho(variacao: VariacaoFormItem, novoTamanho: string): void {
    const tamLimpo = (novoTamanho || '').trim().toUpperCase();
    variacao.tamanho = tamLimpo;
    if (NUMERACAO_POR_TAMANHO[tamLimpo]) {
      variacao.numeracao = NUMERACAO_POR_TAMANHO[tamLimpo];
    }
  }

  gerarGradeVariacoes(): void {
    const cores = this.gradeCoresTexto
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);
    const tamanhos = this.gradeTamanhosTexto
      .split(',')
      .map(t => t.trim().toUpperCase())
      .filter(Boolean);

    const listaCores = cores.length > 0 ? cores : ['Única'];
    const listaTamanhos = tamanhos.length > 0 ? tamanhos : [''];
    const baseSku = (this.form.skuBase || 'PF-SKU')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]+/g, '-');
    const qtd = Math.max(0, Number(this.gradeQuantidadePadrao) || 0);

    const geradas: VariacaoFormItem[] = [];
    for (const cor of listaCores) {
      const corTag = cor
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '');

      for (const tam of listaTamanhos) {
        const partesSku = [baseSku, corTag, tam].filter(Boolean);
        geradas.push({
          sku: partesSku.join('-'),
          cor,
          tamanho: tam,
          numeracao: NUMERACAO_POR_TAMANHO[tam] ?? '',
          quantidade: qtd,
          estoqueMinimo: 5
        });
      }
    }

    if (geradas.length > 0) {
      this.form.variacoes = geradas;
    }
  }

  adicionarVariacao(): void {
    this.form.variacoes.push({
      sku: '',
      cor: '',
      tamanho: 'M',
      numeracao: NUMERACAO_POR_TAMANHO['M'],
      quantidade: 5,
      estoqueMinimo: 5
    });
  }

  removerVariacao(index: number): void {
    this.form.variacoes.splice(index, 1);
  }

  salvarNovoProduto(e: Event): void {
    e.preventDefault();
    if (!this.form.nome.trim() || !this.form.skuBase.trim() || this.carregandoImagens()) return;

    if (this.form.categoriaId === null) {
      this.erro.set('Selecione uma categoria válida antes de salvar o produto.');
      return;
    }

    this.salvando.set(true);
    this.erro.set(null);

    const nomeLimpo = this.form.nome.trim();
    const slug = nomeLimpo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const categoriaSelecionada = this.categorias().find(c => c.id === Number(this.form.categoriaId));
    const imagensLimpa = this.form.imagens.map(u => u.trim()).filter(Boolean);
    const variacoesLimpa = this.form.variacoes.map(v => {
      const tam = v.tamanho.trim().toUpperCase() || undefined;
      const num = v.numeracao.trim() || (tam ? NUMERACAO_POR_TAMANHO[tam] : undefined);
      return {
        sku: v.sku.trim().toUpperCase(),
        cor: v.cor.trim(),
        tamanho: tam,
        numeracao: num,
        estoqueInicial: Number(v.quantidade) || 0,
        estoqueMinimo: Number(v.estoqueMinimo) || 5,
        ativo: true
      };
    });

    const payload = {
      nome: nomeLimpo,
      slug,
      categoriaId: Number(this.form.categoriaId),
      categoriaNome: categoriaSelecionada?.nome,
      marca: this.form.marca.trim(),
      skuBase: this.form.skuBase.trim().toUpperCase(),
      codigoReferencia: this.form.codigoReferencia.trim() || undefined,
      descricao: this.form.descricao.trim() || undefined,
      precoVenda: Number(this.form.precoVenda) || 0,
      precoPromocional:
        this.form.precoPromocional !== null && this.form.precoPromocional !== undefined
          ? Number(this.form.precoPromocional)
          : undefined,
      imagens: imagensLimpa,
      variacoes: variacoesLimpa,
      ativo: true,
      destaqueHome: false
    };

    this.adminService.criarProduto(payload as unknown as Partial<ProdutoResponse>).subscribe({
      next: () => {
        this.salvando.set(false);
        this.mostrarFormNovo.set(false);
        this.resetarForm();
        this.carregarProdutos();
      },
      error: (err) => {
        this.salvando.set(false);
        const msg =
          err?.error?.message ||
          err?.error?.detail ||
          'Falha ao cadastrar produto na API. Verifique os campos obrigatórios ou permissões do backend.';
        this.erro.set(msg);
      }
    });
  }

  private resetarForm(): void {
    const primeiraCategoriaId = this.categorias()[0]?.id ?? null;
    this.progressoImagem.set(0);
    this.statusUploadImagem.set('');
    this.form = {
      nome: '',
      categoriaId: primeiraCategoriaId,
      marca: 'PowerFit Signature',
      skuBase: '',
      codigoReferencia: '',
      descricao: '',
      precoVenda: 249.9,
      precoPromocional: null,
      imagens: [''],
      variacoes: [
        { sku: '', cor: 'Ameixa', tamanho: 'P', numeracao: NUMERACAO_POR_TAMANHO['P'], quantidade: 5, estoqueMinimo: 5 }
      ]
    };
  }

  definirCapa(p: ProdutoAdminRow): void {
  this.http
    .patch<ProdutoResponse>(`${this.baseUrl}/admin/products/${p.id}`, {
      capaHome: true,
      destaqueHome: true
    })
    .subscribe({
      next: (atualizado) => {
        const payloadCapa = {
          id: atualizado?.id ?? p.id,
          slug: atualizado?.slug ?? (p as unknown as { slug?: string }).slug,
          nome: atualizado?.nome ?? p.nome,
          imagem: atualizado?.imagens?.[0] ?? p.imagem,
          preco: atualizado?.precoVenda ?? p.preco,
          precoPromo: atualizado?.precoPromocional ?? p.precoPromo ?? null
        };
        try {
          localStorage.setItem('pf_hero_cover_product', JSON.stringify(payloadCapa));
          window.dispatchEvent(new CustomEvent('pf:hero-cover-updated', { detail: payloadCapa }));
        } catch {
          // ignora erro de storage
        }
        this.carregarProdutos();
      },
      error: () => {
        // Exiba feedback de erro (toast/alerta) em vez de mascarar falha de produção
      }
    });
}
  alternarDestaque(p: ProdutoAdminRow): void {
    const novoDestaque = !p.destaque;
    this.http
      .patch(`${this.baseUrl}/admin/products/${p.id}`, { destaqueHome: novoDestaque })
      .subscribe({
        next: () => this.carregarProdutos(),
        error: () => this.erro.set('Não foi possível atualizar o destaque do produto.')
      });
  }

  alternarAtivo(p: ProdutoAdminRow): void {
    const novoAtivo = !p.ativo;
    this.http
      .patch(`${this.baseUrl}/admin/products/${p.id}`, { ativo: novoAtivo })
      .subscribe({
        next: () => this.carregarProdutos(),
        error: () => this.erro.set('Não foi possível atualizar a situação do produto.')
      });
  }
}