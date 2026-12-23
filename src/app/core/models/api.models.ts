export interface VariacaoResponse {
  id: number;
  sku: string;
  cor?: string | null;
  tamanho?: string | null;
  modelo?: string | null;
  numeracao?: string | null;
  estoqueMinimo?: number | null;
  estoqueDisponivel?: number | null;
  precoFinal: number;
  ativo: boolean;
}

export interface ProdutoResponse {
  id: number;
  categoriaId?: number;
  categoriaNome: string;
  categoriaSlug?: string;
  nome: string;
  slug: string;
  descricao: string;
  marca: string;
  skuBase: string;
  codigoReferencia: string;
  precoVenda: number;
  precoPromocional?: number;
  ativo: boolean;
  destaqueHome: boolean;
  imagens: string[];
  variacoes: VariacaoResponse[];
}

export interface OpcaoFreteResponse {
  transportadora: string;
  servico: string;
  prazoDias: number;
  valor: number;
}

export interface EnderecoResponse {
  id: number;
  identificacao: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  principal: boolean;
}

export interface ItemPedidoResponse {
  variacaoId: number;
  nomeProduto: string;
  skuVariacao: string;
  descricaoVariacao: string;
  precoUnitario: number;
  quantidade: number;
  valorTotalItem: number;
}

export interface PedidoResponse {
  id: number;
  numeroPedido: string;
  criadoEm?: string;
  dataCriacao?: string;
  clienteNome?: string;
  statusPedido: string;
  statusPagamento: string;
  subtotal: number;
  valorDesconto: number;
  valorFrete: number;
  valorTotal: number;
  enderecoResumo: string;
  metodoPagamento?: string;
  codigoRastreio?: string;
  itens: ItemPedidoResponse[];
}

export interface DashboardResumoResponse {
  faturamentoDia: number;
  variacaoDiaPct: number;
  pedidosAprovadosHoje: number;
  faturamentoMes: number;
  variacaoMesPct: number;
  metaMensal: number;
  quantidadePedidosMes: number;
  ticketMedio: number;
  statusPedidos: {
    pendentes: number;
    pagos: number;
    emSeparacao: number;
    enviados: number;
    entregues: number;
  };
  evolucao7Dias: { dia: string; valor: number }[];
  maisVendidos: { posicao: number; nome: string; quantidade: number; receita: number }[];
}