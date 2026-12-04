// Fixtures dos testes do painel (Fase 3). Não é arquivo de teste: só dados.
export const HOJE = '2026-12-07';

export const cartao = (campos) => ({
  ativo: true,
  legadoMigrado: true,
  gasto: 0,
  gastoComprasNovasMes: 0,
  diaFechamento: 1,
  diaVencimento: 10,
  titular: 'Márcio',
  modelo: 'Nubank',
  limiteTotal: 1000,
  ...campos,
  meta: campos.limiteTotal ?? 1000,
  nome: campos.apelido || campos.nome || `Cartão ${campos.id}`,
});

export const compra = (campos) => ({
  tipo: 'avista',
  parcelaAtual: 1,
  totalParcelas: 1,
  categoria: 'Outros',
  centroCusto: 'Casa',
  dataISO: '2026-12-01',
  reembolsadoMes: '',
  ...campos,
});

export const FIXTURE_VAZIA = {
  cartoes: [],
  comprasCartao: [],
  movimentosCartoes: [],
  movimentosDoceria: [],
  extratoRendas: [],
  faturas: {},
  contas: {},
  rendaMensal: 0,
  aporteMensalBase: 0,
};

export const FIXTURE_UMA_COMPRA = {
  ...FIXTURE_VAZIA,
  cartoes: [cartao({ id: 1, apelido: 'Inter', modelo: 'Banco Inter', diaFechamento: 28, diaVencimento: 7, limiteTotal: 2000 })],
  comprasCartao: [compra({ id: 10, cartaoId: 1, descricao: 'Mercado', valorParcela: 420.3, categoria: 'Mercado', dataISO: '2026-12-02', competenciaInicial: '2026-12' })],
  contas: { picpayMarcio121: { saldo: 100 } },
  rendaMensal: 14000,
  aporteMensalBase: 2000,
};

/** Carteira rica: parceladas atravessando o ano, legado, JM, pagamentos, legado não migrado e cartão inativo. */
export const FIXTURE_RICA = {
  ...FIXTURE_VAZIA,
  rendaMensal: 14000,
  aporteMensalBase: 2000,
  contas: {
    picpayMarcio121: { saldo: 10010.09 },
    nubankMarcio: { saldo: 1500.1 },
    nubankJoelia: { saldo: 6200.2 },
    picpayJoelia110: { saldo: 999 },
  },
  cartoes: [
    cartao({ id: 1, apelido: 'Inter Márcio', modelo: 'Banco Inter', titular: 'Márcio', diaFechamento: 28, diaVencimento: 7, limiteTotal: 5000, inicioCicloV2: '2026-11' }),
    cartao({ id: 2, apelido: 'Nubank JM', modelo: 'Nubank', titular: 'Joélia', funcao: 'Exclusivo JM Docinhos', diaFechamento: 5, diaVencimento: 15, limiteTotal: 3000, inicioCicloV2: '2026-11' }),
    cartao({ id: 3, apelido: 'PicPay Joélia', modelo: 'PicPay', titular: 'Joélia', diaFechamento: 1, diaVencimento: 10, limiteTotal: 1200, inicioCicloV2: '2026-11' }),
    cartao({ id: 4, apelido: 'Magalu antigo', modelo: 'Magazine Luiza / Magalu', titular: 'Márcio', diaFechamento: 10, diaVencimento: 20, limiteTotal: 800, legadoMigrado: false, gasto: 300, gastoComprasNovasMes: 100 }),
    cartao({ id: 5, apelido: 'Desativado', titular: 'Márcio', ativo: false, limiteTotal: 500 }),
  ],
  comprasCartao: [
    compra({ id: 101, cartaoId: 1, descricao: 'Geladeira', tipo: 'parcelada', valorParcela: 250.5, parcelaAtual: 3, totalParcelas: 10, categoria: 'Obra/Casa', dataISO: '2026-10-01', competenciaInicial: '2026-09' }),
    compra({ id: 102, cartaoId: 1, descricao: 'Mercado', valorParcela: 420.3, categoria: 'Mercado', dataISO: '2026-11-20', competenciaInicial: '2026-11' }),
    compra({ id: 103, cartaoId: 1, descricao: 'Cinema', valorParcela: 80.1, categoria: 'Lazer', centroCusto: 'Márcio', dataISO: '2026-12-03', competenciaInicial: '2026-12' }),
    compra({ id: 'legado-1', cartaoId: 1, origem: 'legado', descricao: 'Saldo anterior (antes da Fase 1)', valorParcela: 300, categoria: 'Outros', dataISO: '2026-10-01', competenciaInicial: '2026-10' }),
    compra({ id: 201, cartaoId: 2, descricao: 'Insumos', valorParcela: 199.9, categoria: 'Insumo Doceria', centroCusto: 'JM Docinhos', dataISO: '2026-12-01', competenciaInicial: '2026-12' }),
    compra({ id: 202, cartaoId: 2, descricao: 'Batedeira', tipo: 'parcelada', valorParcela: 133.33, totalParcelas: 6, categoria: 'Insumo Doceria', centroCusto: 'JM Docinhos', dataISO: '2026-11-10', competenciaInicial: '2026-12' }),
    compra({ id: 203, cartaoId: 2, descricao: 'Embalagens', valorParcela: 55.55, categoria: 'Insumo Doceria', centroCusto: 'JM Docinhos', dataISO: '2026-10-08', competenciaInicial: '2026-11', reembolsadoMes: '2026-11' }),
    compra({ id: 204, cartaoId: 2, descricao: 'Farmácia', valorParcela: 45.67, categoria: 'Pessoal', centroCusto: 'Joélia', dataISO: '2026-12-02', competenciaInicial: '2026-12' }),
    compra({ id: 301, cartaoId: 3, descricao: 'Roupa', tipo: 'parcelada', valorParcela: 99.99, totalParcelas: 3, categoria: 'Pessoal', centroCusto: 'Joélia', dataISO: '2026-11-15', competenciaInicial: '2026-12' }),
    compra({ id: 302, cartaoId: 3, descricao: 'Luz', valorParcela: 230.45, categoria: 'Casa/Fixos', dataISO: '2026-12-01', competenciaInicial: '2027-01' }),
    compra({ id: 401, cartaoId: 4, descricao: 'Sofá', tipo: 'parcelada', valorParcela: 100, totalParcelas: 12, categoria: 'Obra/Casa', dataISO: '2026-06-15', competenciaInicial: '2026-07' }),
    compra({ id: 501, cartaoId: 5, descricao: 'Cartão desativado', valorParcela: 50, dataISO: '2026-12-01', competenciaInicial: '2026-12' }),
  ],
  movimentosCartoes: [
    { id: 103, cartaoId: 1, descricao: 'Cinema', valor: 80.1, categoria: 'Lazer', centroCusto: 'Márcio', dataISO: '2026-12-03' },
    { id: 9001, cartaoId: 1, descricao: 'Padaria antiga', valor: 12.34, categoria: 'Mercado', centroCusto: 'Casa', dataISO: '2026-12-02' },
    { id: 9002, cartaoId: 3, descricao: 'Antigo sem categoria', valor: 40, categoria: 'Outros', centroCusto: 'Casa', dataISO: '2026-08-05' },
  ],
  movimentosDoceria: [
    { id: 1, tipo: 'entrada', desc: 'Venda', valor: 2850, dataISO: '2026-12-02' },
    { id: 2, tipo: 'saida', desc: 'Insumos', valor: 980.5, dataISO: '2026-12-03' },
    { id: 3, tipo: 'retirada', desc: 'Retirada / Pró-labore', valor: 1500, dataISO: '2026-12-04' },
    { id: 4, tipo: 'saida', desc: 'Gás', valor: 120, dataISO: '2026-11-20' },
  ],
  extratoRendas: [
    { id: 'e1', data: '2026-12-02', tipo: 'aporte', origem: 'FIIs', categoria: 'Investimentos', valor: 700, observacao: '' },
    { id: 'e2', data: '2026-12-03', tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: 12.5, observacao: '' },
    { id: 'e3', data: '2026-12-04', tipo: 'rendimento', origem: 'Nubank Joélia', categoria: 'Conciliação', valor: 3.21, observacao: '' },
    { id: 'e4', data: '2026-12-05', tipo: 'retirada', origem: 'Nubank Márcio', categoria: 'Cofrinhos pessoais', valor: 100, observacao: '' },
    { id: 'e5', data: '2026-11-05', tipo: 'aporte', origem: 'Tesouro', categoria: 'Investimentos', valor: 500, observacao: '' },
  ],
  faturas: {
    '1|2026-11': { pagamentos: [{ id: '1_2026-11_1', valorCentavos: 50000, dataISO: '2026-12-05', contaOrigem: 'nubankMarcio', parteEmpresaCentavos: 0 }] },
  },
};

/** Cartão sem limite cadastrado (limiteTotal 0) com compra: uso vira 100%. */
export const FIXTURE_SEM_LIMITE = {
  ...FIXTURE_VAZIA,
  cartoes: [cartao({ id: 7, apelido: 'Sem limite', modelo: 'Mercado Pago', limiteTotal: 0, diaFechamento: 3, diaVencimento: 12 })],
  comprasCartao: [compra({ id: 70, cartaoId: 7, descricao: 'Feira', valorParcela: 88.8, categoria: 'Mercado', dataISO: '2026-12-02', competenciaInicial: '2026-12' })],
};

export const FIXTURES_GOLDEN = [
  ['vazia', FIXTURE_VAZIA],
  ['uma compra', FIXTURE_UMA_COMPRA],
  ['carteira rica', FIXTURE_RICA],
  ['cartão sem limite', FIXTURE_SEM_LIMITE],
];

export const CATEGORIAS = ['Mercado', 'Obra/Casa', 'Insumo Doceria', 'Casa/Fixos', 'Lazer', 'Pessoal', 'Outros'];

/** Carga (C4): ~2.000 compras em 4 cartões ao longo de 24 meses (à vista e parceladas) + 200 movimentos da Doceria. */
export const fixtureCarga = (semente) => {
  const cartoes = [1, 2, 3, 4].map((id) => cartao({ id, apelido: `Cartão ${id}`, titular: id % 2 ? 'Márcio' : 'Joélia', diaFechamento: 3 + id * 5, diaVencimento: 10 + id * 3, limiteTotal: 50000, inicioCicloV2: '2025-01' }));
  const categorias = ['Mercado', 'Obra/Casa', 'Insumo Doceria', 'Casa/Fixos', 'Lazer', 'Pessoal', 'Outros'];
  const centros = ['Casa', 'Márcio', 'Joélia', 'JM Docinhos'];
  const comprasCartao = Array.from({ length: 2000 }, (_, i) => {
    const mes = `${2025 + Math.floor((i % 24) / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
    const parcelada = i % 5 === 0;
    return compra({
      id: `${semente}-${i}`,
      cartaoId: (i % 4) + 1,
      descricao: `Compra ${i}`,
      tipo: parcelada ? 'parcelada' : 'avista',
      totalParcelas: parcelada ? 2 + (i % 10) : 1,
      valorParcela: 10 + ((i * 37) % 900) + 0.99,
      categoria: categorias[i % categorias.length],
      centroCusto: centros[i % centros.length],
      dataISO: `${mes}-${String((i % 27) + 1).padStart(2, '0')}`,
      competenciaInicial: mes,
    });
  });
  return {
    ...FIXTURE_RICA,
    cartoes,
    comprasCartao,
    movimentosDoceria: Array.from({ length: 200 }, (_, i) => ({ id: i, tipo: i % 3 ? 'saida' : 'entrada', desc: 'Mov', valor: 50 + i, dataISO: `2026-${String((i % 12) + 1).padStart(2, '0')}-05` })),
  };
};
