// Testes de caracterização: fotografam o comportamento ATUAL de normalizarDados/normalizarAtivos
// (movidos de App.jsx na Fase 2A). Se algum quebrar, o comportamento mudou — não "conserte" o teste.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ATIVOS,
  INITIAL_DATA,
  mesAtualCartoes,
  normalizarAtivos,
  normalizarDados,
  normalizarDadosComMigracao,
} from '../normalizarDados';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0)); // 07/12/2026, meio-dia local
});
afterAll(() => vi.useRealTimers());

const clonar = (valor) => JSON.parse(JSON.stringify(valor));

const fixtureRica = () => ({
  rendaMensal: 15000,
  reservaPicPay: 2000,
  selicAtual: 14.25,
  metasAlocacao: { tesouro: 50, fiis: 30, acoes: 20, exterior: 0, cripto: 0 },
  contas: {
    picpayMarcio121: { saldo: 2000, regra121CumpridaMes: true, regra121Mes: '2026-12' },
    picpayJMDocinhos: { saldo: 900 },
    nubankMarcio: { saldo: 300 },
    nubankJoelia: { saldo: 450 },
    mercadoPago: { saldo: 25000 },
  },
  doceriaSaldo: 900,
  cartoes: [
    { id: 1, modelo: 'Banco Inter', apelido: 'Inter Márcio', titular: 'Márcio', funcao: 'Casa', limiteTotal: 5000, diaFechamento: 28, diaVencimento: 7, gasto: 300, gastoComprasNovasMes: 0 },
    { id: 2, modelo: 'Nubank', nome: 'Nubank • Joélia', funcao: 'Exclusivo JM Docinhos', limiteTotal: 3000, diaFechamento: 5, diaVencimento: 15 },
  ],
  comprasCartao: [
    { id: 10, cartaoId: 1, descricao: 'Geladeira', tipo: 'parcelada', valorParcela: 250.5, parcelaAtual: 3, totalParcelas: 10, categoria: 'Obra/Casa', centroCusto: 'Casa', dataISO: '2026-10-01' },
    { id: 11, cartaoId: 2, descricao: 'Insumos', tipo: 'avista', valorParcela: 199.9, categoria: 'Contas Fixas', centroCusto: 'JM Docinhos', dataISO: '2026-12-01', competenciaInicial: '2026-12' },
  ],
  faturas: {
    '1|2026-11': { pagamentos: [{ id: '1|2026-11#1', valorCentavos: 67080, dataISO: '2026-12-05', contaOrigem: 'nubankMarcio', debitado: true }] },
  },
  movimentosDoceria: [{ id: 5, tipo: 'entrada', desc: 'Venda', valor: 120, dataISO: '2026-12-02' }],
  extratoRendas: [
    { id: 'cdi-2026-12-05', data: '2026-12-05', tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: 3.21 },
    { id: 'extrato-1', data: '2026-12-01', tipo: 'aporte', origem: 'FIIs', valor: 500 },
  ],
  receitasSalvas: [{ id: 'r1', nome: 'Brigadeiro', custoIngredientes: 20, quantidadeUnidades: 30, margemDesejada: 60 }],
  cofrinhosExtras: [{ id: 'c1', banco: 'PicPay', apelido: 'Viagem', titular: 'Joélia', categoria: 'pessoal', percentualCDI: 105, saldo: 80 }],
  criptos: [{ id: 'bitcoin', ticker: 'btc', nome: 'Bitcoin', quantidade: 0.001, precoMedio: 300000, totalInvestido: 300, precoAtual: 350000 }],
});

describe('normalizarDados — estrutura', () => {
  it('({}) devolve todas as chaves de INITIAL_DATA + versaoSchema, faturas e rev', () => {
    const dados = normalizarDados({});
    for (const chave of Object.keys(INITIAL_DATA)) expect(dados).toHaveProperty(chave);
    expect(dados.versaoSchema).toBe(2);
    expect(dados.faturas).toEqual({});
    expect(dados.rev).toBe(0);
    expect(dados.comprasParceladas).toEqual([]);
  });

  it('null/undefined caem no mesmo resultado que {}', () => {
    expect(normalizarDados(undefined)).toEqual(normalizarDados({}));
    expect(normalizarDados(null)).toEqual(normalizarDados({}));
  });

  it('não altera o objeto de entrada', () => {
    const entrada = fixtureRica();
    const copia = clonar(entrada);
    normalizarDados(entrada);
    expect(entrada).toEqual(copia);
  });
});

describe('normalizarDados — saldos', () => {
  it('saldo negativo, vazio ou texto cai no valor padrão', () => {
    const dados = normalizarDados({ reservaPicPay: -5, doceriaSaldo: 'abc', mercadoPagoSaldo: '' });
    expect(dados.reservaPicPay).toBe(INITIAL_DATA.reservaPicPay);
    expect(dados.contas.picpayMarcio121.saldo).toBe(INITIAL_DATA.reservaPicPay);
    expect(dados.doceriaSaldo).toBe(INITIAL_DATA.doceriaSaldo);
    expect(dados.contas.picpayJMDocinhos.saldo).toBe(INITIAL_DATA.doceriaSaldo);
    expect(dados.mercadoPagoSaldo).toBe(0);
  });

  it('conta com saldo inválido usa o campo legado; nubankSaldo é a soma dos dois Nubank', () => {
    const dados = normalizarDados({ nubankSaldo: 500, contas: { nubankJoelia: { saldo: -1 }, nubankMarcio: { saldo: 120.5 } } });
    expect(dados.contas.nubankJoelia.saldo).toBe(500);
    expect(dados.contas.nubankMarcio.saldo).toBe(120.5);
    expect(dados.nubankSaldo).toBe(620.5);
  });

  it('regra 121% só vale no mês em que foi marcada', () => {
    const mes = mesAtualCartoes();
    expect(mes).toBe('2026-12');
    const doMes = normalizarDados({ contas: { picpayMarcio121: { saldo: 1, regra121CumpridaMes: true, regra121Mes: mes } } });
    const antiga = normalizarDados({ contas: { picpayMarcio121: { saldo: 1, regra121CumpridaMes: true, regra121Mes: '2026-11' } } });
    expect(doMes.contas.picpayMarcio121.regra121CumpridaMes).toBe(true);
    expect(antiga.contas.picpayMarcio121.regra121CumpridaMes).toBe(false);
    expect(antiga.contas.picpayMarcio121.regra121Mes).toBe('2026-11');
  });

  it('bancoInter é sempre somente leitura', () => {
    expect(normalizarDados({ contas: { bancoInter: { somenteLeitura: false, saldo: 9 } } }).contas.bancoInter)
      .toEqual({ somenteLeitura: true, saldo: 9 });
  });
});

describe('normalizarDados — cartões e compras', () => {
  it('cartão sem titular infere pelo nome/tag (padrão Márcio)', () => {
    const { cartoes } = normalizarDados({
      cartoes: [
        { id: 7, nome: 'Cartão Joélia' },
        { id: 8, nome: 'Nubank', tag: 'Pessoal Marcio' },
        { id: 9, nome: 'Sem dica' },
        { id: 10, nome: 'Cartão Joélia', titular: 'Márcio' },
      ],
    });
    expect(cartoes.map((c) => c.titular)).toEqual(['Joélia', 'Márcio', 'Márcio', 'Márcio']);
    expect(cartoes[0].modelo).toBe('PicPay');
    // funcao vem só do próprio cartão (funcao || tag); sem nenhum dos dois vira 'Uso geral'.
    expect(cartoes[0].funcao).toBe('Uso geral');
    expect(cartoes[1].funcao).toBe('Pessoal Marcio');
  });

  it('categoria "Contas Fixas" vira "Casa/Fixos" e categoria desconhecida vira "Outros"', () => {
    const { comprasCartao, movimentosCartoes } = normalizarDados({
      cartoes: [{ id: 1, nome: 'A' }],
      comprasCartao: [
        { id: 1, cartaoId: 1, categoria: 'Contas Fixas', valorParcela: 10, dataISO: '2026-12-01' },
        { id: 2, cartaoId: 1, categoria: 'Inventada', valorParcela: 10, dataISO: '2026-12-01' },
      ],
      movimentosCartoes: [{ id: 3, cartaoId: 1, categoria: 'Contas Fixas', dataISO: '2026-12-01' }],
    });
    // A migração v2 também cria 'legado-1' (o cartão herda gasto 5200 do cartão padrão): filtra só as lançadas.
    expect(comprasCartao.filter((c) => [1, 2].includes(c.id)).map((c) => c.categoria)).toEqual(['Casa/Fixos', 'Outros']);
    expect(comprasCartao.find((c) => c.id === 'legado-1')).toMatchObject({ origem: 'legado', valorParcela: 5200 });
    expect(movimentosCartoes[0].categoria).toBe('Casa/Fixos');
  });

  it('comprasParceladas (legado) entram em comprasCartao e a lista antiga é esvaziada', () => {
    const dados = normalizarDados({
      cartoes: [{ id: 1, nome: 'A', diaFechamento: 1 }],
      comprasParceladas: [{ id: 'p1', cartaoId: 1, descricao: 'TV', valorParcela: 100, parcelaAtual: 2, totalParcelas: 5, dataISO: '2026-11-10' }],
    });
    expect(dados.comprasParceladas).toEqual([]);
    const tv = dados.comprasCartao.find((c) => c.id === 'p1');
    expect(tv).toMatchObject({ tipo: 'parcelada', centroCusto: 'Casa', parcelaAtual: 2, totalParcelas: 5 });
    expect(tv.competenciaInicial).toMatch(/^\d{4}-\d{2}$/);
  });

  it('metas de alocação que não somam 100% voltam ao padrão', () => {
    expect(normalizarDados({ metasAlocacao: { tesouro: 90, fiis: 90 } }).metasAlocacao).toEqual(INITIAL_DATA.metasAlocacao);
    expect(normalizarDados(fixtureRica()).metasAlocacao).toEqual({ tesouro: 50, fiis: 30, acoes: 20, exterior: 0, cripto: 0 });
  });
});

describe('normalizarDados — idempotência', () => {
  const fixtures = {
    vazio: () => ({}),
    INITIAL_DATA: () => clonar(INITIAL_DATA),
    rica: fixtureRica,
  };
  for (const [nome, criar] of Object.entries(fixtures)) {
    it(`normalizarDados(normalizarDados(x)) == normalizarDados(x) — fixture ${nome}`, () => {
      const uma = normalizarDados(criar());
      const duas = normalizarDados(clonar(uma));
      expect(duas).toEqual(uma);
      expect(normalizarDadosComMigracao(clonar(uma)).migrou).toBe(false);
    });
  }

  it('a primeira normalização de dados antigos marca migrou = true', () => {
    expect(normalizarDadosComMigracao({}).migrou).toBe(true);
  });
});

describe('normalizarAtivos', () => {
  it('lista vazia recebe só os ETFs de exterior padrão', () => {
    expect(normalizarAtivos([]).map((a) => a.ticker)).toEqual(['IVVB11', 'WRLD11']);
  });

  it('valor que não é lista volta à carteira inicial', () => {
    expect(normalizarAtivos(undefined)).toEqual(normalizarAtivos(INITIAL_ATIVOS));
    expect(normalizarAtivos('x').map((a) => a.ticker)).toEqual(INITIAL_ATIVOS.map((a) => a.ticker));
  });

  it('ticker inválido vira texto, tipo inválido vira fiis, números negativos viram 0 e lixo é descartado', () => {
    const lista = normalizarAtivos([
      null,
      'texto',
      { ticker: 123, tipo: 'cripto', cotas: -3, pm: 'abc', preco: 10 },
      { tipo: 'acoes', cotas: 2, pm: 5, preco: -1 },
      { ticker: 'IVVB11', tipo: 'exterior', cotas: 1, pm: 300, preco: 350 },
    ]);
    expect(lista).toEqual([
      { ticker: '123', tipo: 'fiis', cotas: 0, pm: 0, preco: 10 },
      { ticker: '', tipo: 'acoes', cotas: 2, pm: 5, preco: 0 },
      { ticker: 'IVVB11', tipo: 'exterior', cotas: 1, pm: 300, preco: 350 },
    ]);
  });

  it('é idempotente', () => {
    const uma = normalizarAtivos(clonar(INITIAL_ATIVOS));
    expect(normalizarAtivos(clonar(uma))).toEqual(uma);
  });
});
