import { Component, OnInit, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, concatMap, map } from 'rxjs/operators';
import { API_BASE_URL } from '../../../core/services/api-config';
import { CartService } from '../../../core/services/cart.service';
import { OrderService, PagamentoResponse } from '../../../core/services/order.service';
import { AuthService } from '../../../core/services/auth.service';
import { EnderecoResponse, OpcaoFreteResponse, PedidoResponse } from '../../../core/models/api.models';

const CEP_LOJA_BELEM = '66615080';
const LAST_ORDER_STORAGE_KEY = 'pf_last_order_confirmado';

interface CupomValidadoResponse {
  codigo: string;
  descricao?: string | null;
  tipoDesconto?: 'PERCENTUAL' | 'VALOR_FIXO' | string;
  valorDesconto?: number | null;
  valorCalculadoDesconto?: number | null;
}

@Component({
  selector: 'app-checkout-stepper',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CurrencyPipe],
  templateUrl: './checkout-stepper.component.html',
  styleUrl: './checkout-stepper.component.scss'
})
export class CheckoutStepperComponent implements OnInit {
  readonly cartService = inject(CartService);
  private readonly orderService = inject(OrderService);
  readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly route = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);

  confirmandoRetorno = signal(false);
  etapaAtual = signal<1 | 2 | 3 | 4>(1);
  enderecos = signal<EnderecoResponse[]>([]);
  enderecoSelecionadoId = signal<number | null>(null);
  mostrarFormEndereco = signal(false);
  salvandoEndereco = signal(false);
  erroEndereco = signal<string | null>(null);
  erroCheckout = signal<string | null>(null);
  enviandoPedido = signal(false);

  cepDigitado = signal('');
  opcoesFrete = signal<OpcaoFreteResponse[]>([]);
  freteSelecionado = signal<OpcaoFreteResponse | null>(null);
  calculandoFrete = signal(false);
  erroFrete = signal<string | null>(null);

  metodoPagamento = signal<'PIX' | 'CARTAO_CREDITO'>('PIX');
  parcelas = signal(1);

  codigoCupom = signal('');
  cupomAplicado = signal<CupomValidadoResponse | null>(null);
  validandoCupom = signal(false);
  erroCupom = signal<string | null>(null);
  pedidoConfirmado = signal<PedidoResponse | null>(null);

  private ultimoCepCotado = '';
  private ultimaQtdItensCotada = 0;

  novoEndereco = {
    identificacao: 'Casa',
    cep: '',
    logradouro: '',
    numero: '',
    bairro: '',
    complemento: '',
    cidade: 'Belém',
    estado: 'PA',
    principal: true
  };

  readonly etapas = [
    { num: 1, titulo: 'Sacola & Cupom' },
    { num: 2, titulo: 'Endereço & Frete' },
    { num: 3, titulo: 'Finalizar' },
    { num: 4, titulo: 'Confirmação' }
  ];

  subtotal = computed(() =>
    this.cartService.itens().reduce((acc, i) => acc + i.precoUnitario * i.quantidade, 0)
  );

  descontoCupom = computed(() => {
    const cupom = this.cupomAplicado();
    const sub = this.subtotal();
    if (!cupom || sub <= 0) return 0;

    if (cupom.tipoDesconto === 'PERCENTUAL' && cupom.valorDesconto != null) {
      return Number(((sub * Number(cupom.valorDesconto)) / 100).toFixed(2));
    }
    if (cupom.tipoDesconto === 'VALOR_FIXO' && cupom.valorDesconto != null) {
      return Math.min(sub, Number(cupom.valorDesconto));
    }
    if (cupom.valorCalculadoDesconto != null) {
      return Math.min(sub, Number(cupom.valorCalculadoDesconto));
    }
    return 0;
  });

  totalFinal = computed(() => {
    const frete = this.freteSelecionado()?.valor ?? 0;
    return Math.max(0, this.subtotal() - this.descontoCupom() + frete);
  });

  opcoesParcelamento = computed(() => {
    const total = this.totalFinal();
    return [1, 2, 3].map((qtd) => ({
      qtd,
      valorParcela: Number((total / qtd).toFixed(2))
    }));
  });

  constructor() {
    effect(() => {
      const etapa = this.etapaAtual();
      const qtdItens = this.cartService.totalItens();
      const cepAtual = this.cepDigitado().replace(/\D+/g, '');

      if (
        etapa === 2 &&
        cepAtual.length === 8 &&
        qtdItens > 0 &&
        (cepAtual !== this.ultimoCepCotado || qtdItens !== this.ultimaQtdItensCotada)
      ) {
        this.ultimoCepCotado = cepAtual;
        this.ultimaQtdItensCotada = qtdItens;
        this.cotarFreteCep(cepAtual);
      }
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      const temRetorno = this.verificarRetornoInfinitePay();
      if (temRetorno) {
        return;
      }

      // Se der F5 no /checkout/retorno após replaceState, restaura o último pedido da sessão
      const salvo = this.lerUltimoPedidoSessao();
      if (salvo && window.location.pathname.includes('/checkout/retorno')) {
        this.pedidoConfirmado.set(salvo);
        this.etapaAtual.set(4);
        return;
      }
    }

    if (this.authService.isAuthenticated()) {
      this.carregarEnderecos();
    } else {
      this.mostrarFormEndereco.set(true);
    }
  }

  private verificarRetornoInfinitePay(): boolean {
    const params = new URLSearchParams(window.location.search);
    const qp = this.route.snapshot.queryParamMap;

    const orderNsu = (qp.get('order_nsu') ?? params.get('order_nsu') ?? '').trim();
    if (!orderNsu) {
      return false;
    }

    const transactionNsu = (qp.get('transaction_nsu') ?? params.get('transaction_nsu') ?? '').trim();
    const slug = (qp.get('slug') ?? params.get('slug') ?? '').trim();
    const receiptUrl = qp.get('receipt_url') ?? params.get('receipt_url');
    const captureMethod = qp.get('capture_method') ?? params.get('capture_method');

    this.confirmandoRetorno.set(true);
    this.erroCheckout.set(null);

    this.orderService
      .confirmarRetornoInfinitePay({
        orderNsu,
        transactionNsu,
        slug,
        receiptUrl,
        captureMethod
      })
      .subscribe({
        next: (pagamento: PagamentoResponse) => {
          this.confirmandoRetorno.set(false);
          this.erroCheckout.set(null);
          this.cartService.limparLocal();

          const confirmado = {
            ...(this.pedidoConfirmado() ?? ({} as PedidoResponse)),
            numeroPedido: pagamento.numeroPedido,
            valorTotal: pagamento.valor,
            statusPagamento: pagamento.status
          } as PedidoResponse;

          this.pedidoConfirmado.set(confirmado);
          this.salvarUltimoPedidoSessao(confirmado);
          this.etapaAtual.set(4);

          // Mantém na tela de checkout no passo 4 sem query params antigos
          window.history.replaceState({}, '', window.location.pathname);
        },
        error: (err) => {
          this.confirmandoRetorno.set(false);
          if (err?.status === 401 || err?.status === 403) {
            this.erroCheckout.set(
              'Sua sessão expirou ao voltar do pagamento. Entre novamente para atualizar o status do pedido.'
            );
            return;
          }

          const pendente = {
            ...(this.pedidoConfirmado() ?? ({} as PedidoResponse)),
            numeroPedido: orderNsu,
            statusPagamento: 'PENDENTE'
          } as PedidoResponse;

          this.erroCheckout.set(null);
          this.pedidoConfirmado.set(pendente);
          this.salvarUltimoPedidoSessao(pendente);
          this.etapaAtual.set(4);
          window.history.replaceState({}, '', window.location.pathname);
        }
      });

    return true;
  }

  private carregarEnderecos(): void {
    this.orderService.listarEnderecos().subscribe({
      next: (lista) => {
        const enderecos = lista ?? [];
        this.enderecos.set(enderecos);
        if (enderecos.length === 0) {
          this.mostrarFormEndereco.set(true);
          return;
        }
        const principal = enderecos.find(e => e.principal) || enderecos[0];
        this.enderecoSelecionadoId.set(principal.id);
        this.cepDigitado.set(this.formatarCep(principal.cep));
        this.ultimoCepCotado = principal.cep.replace(/\D+/g, '');
        this.ultimaQtdItensCotada = this.cartService.totalItens();
        this.cotarFreteCep(principal.cep);
      },
      error: () => {
        this.enderecos.set([]);
        this.mostrarFormEndereco.set(true);
      }
    });
  }

  alternarFormNovoEndereco(): void {
    this.erroEndereco.set(null);
    this.mostrarFormEndereco.update(v => !v);
  }

  onCepFreteInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D+/g, '').slice(0, 8);
    const masked = this.formatarCep(digits);
    this.cepDigitado.set(masked);
    input.value = masked;
  }

  onNovoEnderecoCepInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D+/g, '').slice(0, 8);
    const masked = this.formatarCep(digits);
    this.novoEndereco.cep = masked;
    input.value = masked;
    if (digits.length === 8) {
      this.cepDigitado.set(masked);
      this.ultimoCepCotado = digits;
      this.ultimaQtdItensCotada = this.cartService.totalItens();
      this.cotarFreteCep(digits);
    }
  }

  calcularFretePorCepDigitado(): void {
    const digits = this.cepDigitado().replace(/\D+/g, '');
    this.ultimoCepCotado = digits;
    this.ultimaQtdItensCotada = this.cartService.totalItens();
    this.cotarFreteCep(digits);
  }

  salvarNovoEndereco(): void {
    const cepDigits = this.novoEndereco.cep.replace(/\D+/g, '');
    if (
      !this.novoEndereco.identificacao.trim() ||
      cepDigits.length !== 8 ||
      !this.novoEndereco.logradouro.trim() ||
      !this.novoEndereco.numero.trim() ||
      !this.novoEndereco.bairro.trim()
    ) {
      this.erroEndereco.set('Preencha todos os campos obrigatórios do endereço.');
      return;
    }

    if (!this.isCepBelemRegiao(cepDigits)) {
      this.erroEndereco.set('Por enquanto entregamos apenas em Belém e região (CEP 66000-000 a 67999-999).');
      return;
    }

    this.salvandoEndereco.set(true);
    this.erroEndereco.set(null);

    const payload = {
      identificacao: this.novoEndereco.identificacao.trim(),
      cep: this.formatarCep(cepDigits),
      logradouro: this.novoEndereco.logradouro.trim(),
      numero: this.novoEndereco.numero.trim(),
      bairro: this.novoEndereco.bairro.trim(),
      complemento: this.novoEndereco.complemento.trim() || undefined,
      cidade: this.novoEndereco.cidade.trim() || 'Belém',
      estado: (this.novoEndereco.estado.trim() || 'PA').toUpperCase(),
      principal: this.novoEndereco.principal
    };

    this.orderService.criarEndereco(payload).subscribe({
      next: (salvo) => {
        this.salvandoEndereco.set(false);
        this.mostrarFormEndereco.set(false);
        this.enderecos.update(lista => [...lista, salvo]);
        this.enderecoSelecionadoId.set(salvo.id);
        this.cepDigitado.set(salvo.cep);
        this.ultimoCepCotado = salvo.cep.replace(/\D+/g, '');
        this.ultimaQtdItensCotada = this.cartService.totalItens();
        this.cotarFreteCep(salvo.cep);
      },
      error: (err) => {
        this.salvandoEndereco.set(false);
        this.erroEndereco.set(
          err?.error?.message || 'Não foi possível salvar o endereço no servidor. Tente novamente.'
        );
      }
    });
  }

  avancarParaEntrega(): void {
    this.etapaAtual.set(2);
    const cepDigits = this.cepDigitado().replace(/\D+/g, '');
    if (cepDigits.length === 8) {
      this.ultimoCepCotado = cepDigits;
      this.ultimaQtdItensCotada = this.cartService.totalItens();
      this.cotarFreteCep(cepDigits);
    }
  }

  selecionarEndereco(end: EnderecoResponse): void {
    this.enderecoSelecionadoId.set(end.id);
    this.cepDigitado.set(this.formatarCep(end.cep));
    this.ultimoCepCotado = end.cep.replace(/\D+/g, '');
    this.ultimaQtdItensCotada = this.cartService.totalItens();
    this.cotarFreteCep(end.cep);
  }

  cotarFreteCep(cepDestino: string): void {
    const cepLimpo = (cepDestino || '').replace(/\D+/g, '');
    const itens = this.cartService.itens().map(i => ({ variacaoId: i.variacaoId, quantidade: i.quantidade }));

    if (!cepLimpo || cepLimpo.length !== 8) {
      this.erroFrete.set('Informe um CEP válido de Belém ou região para calcular o frete.');
      this.opcoesFrete.set([]);
      this.freteSelecionado.set(null);
      return;
    }

    if (!this.isCepBelemRegiao(cepLimpo)) {
      this.erroFrete.set('Entrega gratuita para Marambaia e entrega em até 4h para Belém e região (origem CEP 66615-080).');
      this.opcoesFrete.set([]);
      this.freteSelecionado.set(null);
      return;
    }

    if (!itens.length) {
      this.opcoesFrete.set([]);
      this.freteSelecionado.set(null);
      return;
    }

    this.erroFrete.set(null);
    this.calculandoFrete.set(true);

    this.orderService.cotarFrete(cepLimpo, itens).subscribe({
      next: (res) => {
        this.calculandoFrete.set(false);
        const opcoes = res?.length ? res : this.calcularFreteLocalBelem(cepLimpo);
        this.opcoesFrete.set(opcoes);
        this.freteSelecionado.set(opcoes[0] ?? null);
      },
      error: () => {
        this.calculandoFrete.set(false);
        const opcoes = this.calcularFreteLocalBelem(cepLimpo);
        this.opcoesFrete.set(opcoes);
        this.freteSelecionado.set(opcoes[0] ?? null);
      }
    });
  }

  private isCepBelemRegiao(cep: string): boolean {
    const prefixo = Number(cep.slice(0, 5));
    return prefixo >= 66000 && prefixo <= 67999;
  }

  private isRegiaoProximaMarambaia(cepDestino: string): boolean {
    const origem = Number(CEP_LOJA_BELEM.slice(0, 5));
    const destino = Number(cepDestino.slice(0, 5));
    return Math.abs(destino - origem) <= 25;
  }

  private calcularFreteLocalBelem(cepDestino: string): OpcaoFreteResponse[] {
    if (this.isRegiaoProximaMarambaia(cepDestino)) {
      return [
        { transportadora: 'PowerFit Local', servico: 'Marambaia e região próxima', prazoDias: 0, valor: 0 }
      ];
    }

    const origem = Number(CEP_LOJA_BELEM.slice(0, 5));
    const destino = Number(cepDestino.slice(0, 5));
    const distanciaFaixa = Math.min(9, Math.max(1, Math.round(Math.abs(destino - origem) / 100)));
    const totalItens = Math.max(1, this.cartService.totalItens());
    const valor = Number((7.9 + distanciaFaixa * 1.15 + (totalItens - 1) * 1.2).toFixed(2));

    return [
      { transportadora: 'Motoboy PowerFit', servico: 'Belém e região (até 4h)', prazoDias: 0, valor }
    ];
  }

  aplicarCupom(): void {
    const cod = this.codigoCupom().trim().toUpperCase();
    if (!cod) {
      this.erroCupom.set('Digite um código de cupom.');
      return;
    }

    this.validandoCupom.set(true);
    this.erroCupom.set(null);

    this.http
      .post<CupomValidadoResponse>(`${this.baseUrl}/coupons/validate`, {
        codigo: cod,
        subtotal: this.subtotal()
      })
      .subscribe({
        next: (res) => {
          this.validandoCupom.set(false);
          if (!res?.codigo) {
            this.cupomAplicado.set(null);
            this.erroCupom.set('Cupom inválido ou expirado.');
            return;
          }
          this.cupomAplicado.set(res);
        },
        error: (err) => {
          this.validandoCupom.set(false);
          this.cupomAplicado.set(null);
          this.erroCupom.set(err?.error?.message || 'Cupom inválido ou expirado.');
        }
      });
  }

  removerCupom(): void {
    this.codigoCupom.set('');
    this.cupomAplicado.set(null);
    this.erroCupom.set(null);
  }

  confirmarPedido(): void {
    const endId = this.enderecoSelecionadoId();
    const frete = this.freteSelecionado();
    if (!endId || !frete || this.erroFrete()) {
      this.erroCheckout.set('Selecione um endereço válido e um método de frete antes de confirmar.');
      return;
    }

    if (this.cartService.itens().length === 0) {
      this.erroCheckout.set('Sua sacola está vazia.');
      return;
    }

    this.erroCheckout.set(null);
    this.enviandoPedido.set(true);

    const metodo = this.metodoPagamento();
    const parcelas = this.parcelas();

    this.sincronizarSacolaComApi()
      .pipe(
        concatMap((): Observable<PedidoResponse> =>
          this.orderService.finalizarCheckout(endId, frete.valor)
        ),
        concatMap((pedido: PedidoResponse) =>
          this.orderService.iniciarPagamento(pedido.id, metodo, parcelas).pipe(
            map((pagamento) => ({ pedido, pagamento }))
          )
        )
      )
      .subscribe({
        next: ({ pagamento }) => {
          this.enviandoPedido.set(false);
          const checkoutUrl = pagamento?.checkoutUrl ?? pagamento?.checkout_url;
          if (checkoutUrl && isPlatformBrowser(this.platformId)) {
            this.cartService.limparLocal();
            window.location.assign(checkoutUrl);
            return;
          }
          this.erroCheckout.set('O servidor não retornou o link de checkout da InfinitePay.');
        },
        error: (err) => {
          this.enviandoPedido.set(false);
          this.erroCheckout.set(
            err?.error?.message ||
              err?.message ||
              'Não foi possível iniciar o pagamento. Tente novamente.'
          );
        }
      });
  }

  private sincronizarSacolaComApi(): Observable<unknown> {
    const itens = this.cartService.itens();
    if (!itens.length) {
      return of(null);
    }

    const cupomCodigo = this.cupomAplicado()?.codigo;
    const syncCupom$: Observable<unknown> = cupomCodigo
      ? this.http.post(`${this.baseUrl}/cart/coupon`, { codigo: cupomCodigo }).pipe(catchError(() => of(null)))
      : of(null);

    const chamadas: Observable<unknown>[] = itens.map((item) =>
      this.http.post(`${this.baseUrl}/cart/items`, {
        variacaoId: item.variacaoId,
        quantidade: item.quantidade
      })
    );

    return forkJoin([syncCupom$, ...chamadas]);
  }

  private salvarUltimoPedidoSessao(pedido: PedidoResponse): void {
    try {
      sessionStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(pedido));
    } catch {
      // Ignora indisponibilidade de storage
    }
  }

  private lerUltimoPedidoSessao(): PedidoResponse | null {
    try {
      const raw = sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as PedidoResponse;
      }
    } catch {
      // Ignora indisponibilidade de storage
    }
    return null;
  }

  private formatarCep(cep: string): string {
    const digits = (cep || '').replace(/\D+/g, '').slice(0, 8);
    if (digits.length <= 5) return digits;
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
}