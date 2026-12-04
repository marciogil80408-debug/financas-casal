import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { aplicarRendimentoCDI, aplicarResultadoCDI, calcularRendimentoCDI } from '../rendimentoCDI';
import { planejarCDIv3 } from '../../../data/v3/cdiV3';
import { arredondarBRL, calcularTaxaDiariaCDI, contarDiasUteisEntre } from '../../../utils/simulacao';
import { INITIAL_DATA, normalizarDados } from '../../../data/normalizarDados';

// REFERÊNCIA: cópia literal do aplicarRendimentoCDI do App.jsx da Fase 1 (tag pre-fase-2, linhas 698–744).
// Não altere: é o "golden" contra o qual a função pura nova é comparada.
const aplicarRendimentoCDIAntigo = (prev, hoje) => {
  if (!prev.ultimaAtualizacaoCDI) return { ...prev, ultimaAtualizacaoCDI: hoje };
  const diasUteis = contarDiasUteisEntre(prev.ultimaAtualizacaoCDI, hoje);
  if (diasUteis <= 0) return prev;
  const selicAtual = Number(prev.selicAtual) || 0;
  const comprasPicPayMes = (prev.comprasCartao || []).filter((compra) => compra.dataISO?.startsWith(`${hoje.slice(0, 7)}-`) && compra.centroCusto !== 'JM Docinhos').length;
  const taxa = (saldo, percentual) => arredondarBRL((Number(saldo) || 0) * (Math.pow(1 + calcularTaxaDiariaCDI(selicAtual, percentual), diasUteis) - 1));
  const rendimentoFaixa = (saldo, limite, percentualLimite, percentualExcedente) => taxa(Math.min(Number(saldo) || 0, limite), percentualLimite) + taxa(Math.max(0, (Number(saldo) || 0) - limite), percentualExcedente);
  const contas = prev.contas || INITIAL_DATA.contas;
  const percentPicPay = contas.picpayMarcio121?.regra121CumpridaMes ? 121 : 102;
  const percentJM = comprasPicPayMes >= 10 ? 110 : 102;
  const ganhos = {
    picpayMarcio121: taxa(contas.picpayMarcio121?.saldo, percentPicPay),
    picpayJMDocinhos: taxa(contas.picpayJMDocinhos?.saldo, percentJM),
    picpayJoelia110: taxa(contas.picpayJoelia110?.saldo, 110),
    nubankMarcio: taxa(contas.nubankMarcio?.saldo, 100),
    nubankJoelia: taxa(contas.nubankJoelia?.saldo, 100),
    mercadoPago: rendimentoFaixa(contas.mercadoPago?.saldo, 20000, 105, 100),
    picpayDiaADiaDoceria: taxa(prev.picpayDiaADiaDoceria, 100),
    mercadoPagoDoceria: rendimentoFaixa(prev.mercadoPagoDoceria, 20000, 105, 100),
  };
  const extras = Array.isArray(prev.cofrinhosExtras) ? prev.cofrinhosExtras : [];
  const ganhosExtras = Object.fromEntries(extras.map((item) => [item.id, taxa(item.saldo, item.percentualCDI)]));
  const contasAtualizadas = Object.fromEntries(Object.entries(contas).map(([id, conta]) => [
    id,
    conta && typeof conta === 'object' && 'saldo' in conta ? { ...conta, saldo: arredondarBRL((Number(conta.saldo) || 0) + (ganhos[id] || 0)) } : conta,
  ]));
  const ganhoPessoalTotal = arredondarBRL(ganhos.picpayMarcio121 + ganhos.picpayJoelia110 + ganhos.nubankMarcio + ganhos.nubankJoelia + ganhos.mercadoPago + extras.filter((item) => item.categoria === 'pessoal' && item.ativo !== false).reduce((total, item) => total + (ganhosExtras[item.id] || 0), 0));
  const id = `cdi-${hoje}`;
  const jaLancado = (prev.extratoRendas || []).some((item) => item.id === id);
  return {
    ...prev,
    reservaPicPay: contasAtualizadas.picpayMarcio121.saldo,
    doceriaSaldo: contasAtualizadas.picpayJMDocinhos.saldo,
    mercadoPagoSaldo: contasAtualizadas.mercadoPago.saldo,
    nubankSaldo: arredondarBRL(contasAtualizadas.nubankMarcio.saldo + contasAtualizadas.nubankJoelia.saldo),
    picpayDiaADiaDoceria: arredondarBRL((Number(prev.picpayDiaADiaDoceria) || 0) + ganhos.picpayDiaADiaDoceria),
    mercadoPagoDoceria: arredondarBRL((Number(prev.mercadoPagoDoceria) || 0) + ganhos.mercadoPagoDoceria),
    contas: contasAtualizadas,
    cofrinhosExtras: extras.map((item) => ({ ...item, saldo: arredondarBRL((Number(item.saldo) || 0) + (ganhosExtras[item.id] || 0)) })),
    ultimaAtualizacaoCDI: hoje,
    extratoRendas: ganhoPessoalTotal > 0.01 && !jaLancado
      ? [{ id, data: hoje, tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: ganhoPessoalTotal, observacao: `${diasUteis} dia(s) útil(eis) • Selic ${selicAtual}%` }, ...(prev.extratoRendas || [])]
      : prev.extratoRendas || [],
  };
};

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0)); // a regra 121% depende do mês corrente
});
afterAll(() => vi.useRealTimers());

const pelaNova = (prev, hoje) => aplicarResultadoCDI(prev, calcularRendimentoCDI({ dados: prev, ateISO: hoje }));

const base = (extra = {}) => ({
  ...normalizarDados({
    selicAtual: 14.25,
    ultimaAtualizacaoCDI: '2026-12-01',
    contas: {
      picpayMarcio121: { saldo: 10000, regra121CumpridaMes: true, regra121Mes: '2026-12' },
      picpayJMDocinhos: { saldo: 4000 },
      picpayJoelia110: { saldo: 1500 },
      nubankMarcio: { saldo: 800 },
      nubankJoelia: { saldo: 1200 },
      mercadoPago: { saldo: 25000 },
    },
    picpayDiaADiaDoceria: 300,
    mercadoPagoDoceria: 21000,
    cofrinhosExtras: [
      { id: 'c1', banco: 'PicPay', apelido: 'Viagem', categoria: 'pessoal', percentualCDI: 105, saldo: 800 },
      { id: 'c2', banco: 'Nubank', apelido: 'JM', categoria: 'doceria', percentualCDI: 100, saldo: 500 },
      { id: 'c3', banco: 'Inter', apelido: 'Parado', categoria: 'pessoal', percentualCDI: 100, saldo: 50, ativo: false },
    ],
  }),
  ...extra,
});

describe('calcularRendimentoCDI — golden contra o código antigo', () => {
  const comprasDoMes = (n) => Array.from({ length: n }, (_, i) => ({ id: i, dataISO: '2026-12-02', centroCusto: 'Casa' }));
  const fixtures = {
    'regra 121% cumprida, 4 dias úteis': [base(), '2026-12-07'],
    'regra não cumprida + JM com 10 compras': [base({ contas: { ...base().contas, picpayMarcio121: { saldo: 10000, regra121CumpridaMes: false } }, comprasCartao: comprasDoMes(10) }), '2026-12-07'],
    'linha cdi de hoje já lançada (não duplica)': [base({ extratoRendas: [{ id: 'cdi-2026-12-07', valor: 1 }] }), '2026-12-07'],
    'sem data anterior (só marca a data)': [base({ ultimaAtualizacaoCDI: '' }), '2026-12-07'],
  };
  for (const [nome, [prev, hoje]] of Object.entries(fixtures)) {
    it(nome, () => {
      expect(pelaNova(prev, hoje)).toEqual(aplicarRendimentoCDIAntigo(prev, hoje));
      expect(aplicarRendimentoCDI(prev, hoje)).toEqual(aplicarRendimentoCDIAntigo(prev, hoje));
    });
  }
});

describe('calcularRendimentoCDI — regras', () => {
  it('0 dia útil: nada muda (mesmo objeto)', () => {
    const prev = base({ ultimaAtualizacaoCDI: '2026-12-07' });
    const resultado = calcularRendimentoCDI({ dados: prev, ateISO: '2026-12-07' });
    expect(resultado).toMatchObject({ diasUteis: 0, semMudanca: true });
    expect(aplicarResultadoCDI(prev, resultado)).toBe(prev);
  });

  it('fim de semana não conta; feriado CONTA (a fórmula atual só pula sábado e domingo)', () => {
    const prev = base();
    expect(calcularRendimentoCDI({ dados: prev, deISO: '2026-12-04', ateISO: '2026-12-06' }).semMudanca).toBe(true); // sex -> dom
    expect(calcularRendimentoCDI({ dados: prev, deISO: '2026-12-04', ateISO: '2026-12-07' }).diasUteis).toBe(1); // sex -> seg
    expect(calcularRendimentoCDI({ dados: prev, deISO: '2026-12-24', ateISO: '2026-12-25' }).diasUteis).toBe(1); // Natal (sexta) conta
  });

  it('PicPay Márcio: 121% com a regra do mês, 102% sem', () => {
    const com = calcularRendimentoCDI({ dados: base(), ateISO: '2026-12-07' });
    const sem = calcularRendimentoCDI({ dados: base({ contas: { ...base().contas, picpayMarcio121: { saldo: 10000 } } }), ateISO: '2026-12-07' });
    expect(com.efeitosExtras.percentuais.picpayMarcio121).toBe(121);
    expect(sem.efeitosExtras.percentuais.picpayMarcio121).toBe(102);
    expect(com.efeitosExtras.ganhos.picpayMarcio121).toBeGreaterThan(sem.efeitosExtras.ganhos.picpayMarcio121);
  });

  it('Mercado Pago: faixa de 105% até R$ 20.000 e 100% no excedente', () => {
    const prev = base();
    const resultado = calcularRendimentoCDI({ dados: prev, ateISO: '2026-12-07' });
    const fator = (percentual) => Math.pow(1 + calcularTaxaDiariaCDI(14.25, percentual), 4) - 1;
    expect(resultado.efeitosExtras.ganhos.mercadoPago).toBe(arredondarBRL(20000 * fator(105)) + arredondarBRL(5000 * fator(100)));
  });
});

describe('planejarCDIv3 (transação por data)', () => {
  const entrada = (extra = {}) => {
    const dados = base();
    return {
      geral: { ultimaAtualizacaoCDI: dados.ultimaAtualizacaoCDI, selicAtual: dados.selicAtual, picpayDiaADiaDoceria: 300, mercadoPagoDoceria: 21000 },
      contas: dados.contas,
      cofrinhos: dados.cofrinhosExtras,
      comprasCartao: [],
      cdi: null,
      extratoJaTemHoje: false,
      rendimentoDeHojeExiste: false,
      hoje: '2026-12-07',
      menorPosExtrato: -3,
      email: 'marciogil80408@gmail.com',
      agoraISO: '2026-12-07T10:00:00.000Z',
      ...extra,
    };
  };

  it('ultimaDataProcessada == hoje: não faz nada', () => {
    expect(planejarCDIv3(entrada({ cdi: { ultimaDataProcessada: '2026-12-07' } }))).toEqual({ acao: 'nada', motivo: 'ja_processado_hoje' });
  });

  it('rendimentosCDI/{hoje} já existe (segunda trava): não faz nada', () => {
    expect(planejarCDIv3(entrada({ rendimentoDeHojeExiste: true }))).toEqual({ acao: 'nada', motivo: 'rendimento_de_hoje_existe' });
  });

  it('dia novo: atualiza saldos, cria rendimentosCDI/{hoje}, linha no extrato e marca config/cdi', () => {
    const plano = planejarCDIv3(entrada());
    expect(plano.acao).toBe('gravar');
    const alvos = plano.escritas.map((op) => `${op.tipo}:${op.colecao}/${op.id}`);
    expect(alvos).toEqual(expect.arrayContaining([
      'update:contas/picpayMarcio121', 'update:config/geral', 'update:cofrinhos/c1',
      'set:extratoRendas/cdi-2026-12-07', 'set:rendimentosCDI/2026-12-07', 'set:config/cdi',
    ]));
    expect(plano.escritas.find((op) => op.colecao === 'extratoRendas').dados._pos).toBe(-4);
    expect(plano.escritas.find((op) => op.id === 'cdi').dados).toEqual({ ultimaDataProcessada: '2026-12-07' });
    const rendimento = plano.escritas.find((op) => op.colecao === 'rendimentosCDI').dados;
    expect(rendimento).toMatchObject({ diasUteis: 4, selicUsada: 14.25, por: 'marciogil80408@gmail.com', deISO: '2026-12-01' });
  });

  it('usa a data mais recente entre config/cdi e config/geral como ponto de partida', () => {
    const plano = planejarCDIv3(entrada({ cdi: { ultimaDataProcessada: '2026-12-04' } }));
    expect(plano.resultado.diasUteis).toBe(1);
  });
});
