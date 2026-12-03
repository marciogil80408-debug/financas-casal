import { describe, expect, it } from 'vitest';
import {
  adicionarPagamento,
  alertasDeVencimento,
  chaveFatura,
  competenciaAbertaDoCartao,
  competenciaDaCompra,
  competenciaEmFoco,
  datasDaFatura,
  formatarCentavos,
  fromCentavos,
  idPagamento,
  itensDaFatura,
  limiteBloqueadoCentavos,
  parcelaCorrenteDaCompra,
  totalCompetenciaAberta,
  parcelaNaCompetencia,
  podeConfirmarPagamento,
  removerUltimoPagamento,
  resumoDaFatura,
  rotuloFatura,
  toCentavos,
} from '../fatura';

const inter = { id: 1, nome: 'Inter Márcio', diaFechamento: 28, diaVencimento: 7 };
const compra = (extra) => ({ id: Math.random(), cartaoId: 1, tipo: 'avista', valorParcela: 100, centroCusto: 'Casa', competenciaInicial: '2026-11', ...extra });
const resumo = (hojeISO, compras, faturaDoc, cartao = inter, competencia = '2026-11') => (
  resumoDaFatura({ cartao, competencia, compras, faturaDoc, hojeISO })
);
const pagamento = (valorCentavos) => ({ id: `p${valorCentavos}`, valorCentavos });

describe('centavos', () => {
  it('somas em centavos sem erro de ponto flutuante', () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(toCentavos(0.1) + toCentavos(0.2)).toBe(30);
    expect(toCentavos(1.005)).toBe(101);
    expect(toCentavos(842.3)).toBe(84230);
    expect(fromCentavos(84230)).toBe(842.3);
    expect(toCentavos('abc')).toBe(0);
    const r = resumo('2026-11-20', [compra({ valorParcela: 0.1 }), compra({ valorParcela: 0.2 })]);
    expect(r.totalCentavos).toBe(30);
  });

  it('formatarCentavos', () => {
    expect(formatarCentavos(84230)).toBe('R$ 842,30');
    expect(formatarCentavos(123456789)).toBe('R$ 1.234.567,89');
  });
});

describe('competenciaDaCompra', () => {
  it('1 dia antes, no dia e 1 dia depois do fechamento', () => {
    expect(competenciaDaCompra('2026-12-09', 10)).toBe('2026-12');
    expect(competenciaDaCompra('2026-12-10', 10)).toBe('2027-01');
    expect(competenciaDaCompra('2026-12-11', 10)).toBe('2027-01');
  });

  it('fechamento dia 31 em fevereiro comum, bissexto e em abril', () => {
    expect(competenciaDaCompra('2027-02-27', 31)).toBe('2027-02');
    expect(competenciaDaCompra('2027-02-28', 31)).toBe('2027-03');
    expect(competenciaDaCompra('2028-02-28', 31)).toBe('2028-02');
    expect(competenciaDaCompra('2028-02-29', 31)).toBe('2028-03');
    expect(competenciaDaCompra('2026-04-29', 31)).toBe('2026-04');
    expect(competenciaDaCompra('2026-04-30', 31)).toBe('2026-05');
  });

  it('competência aberta do cartão', () => {
    expect(competenciaAbertaDoCartao(inter, '2026-12-03')).toBe('2026-12');
    expect(competenciaAbertaDoCartao(inter, '2026-12-28')).toBe('2027-01');
  });
});

describe('datasDaFatura', () => {
  it('fechamento dia 31 é clampado em fevereiro e abril', () => {
    const c = { diaFechamento: 31, diaVencimento: 10 };
    expect(datasDaFatura(c, '2027-02').fechamentoISO).toBe('2027-02-28');
    expect(datasDaFatura(c, '2028-02').fechamentoISO).toBe('2028-02-29');
    expect(datasDaFatura(c, '2026-04').fechamentoISO).toBe('2026-04-30');
  });

  it('vencimento <= fechamento vira o mês; rótulo é o mês do vencimento', () => {
    const datas = datasDaFatura(inter, '2026-11');
    expect(datas).toEqual({ fechamentoISO: '2026-11-28', vencimentoOriginalISO: '2026-12-07', vencimentoISO: '2026-12-07' });
    expect(rotuloFatura(datas)).toBe('Fatura de dezembro');
  });

  it('vencimento > fechamento fica no mesmo mês', () => {
    const nubank = { diaFechamento: 5, diaVencimento: 15 };
    expect(datasDaFatura(nubank, '2026-12').vencimentoOriginalISO).toBe('2026-12-15');
  });

  it('dezembro -> janeiro do ano seguinte', () => {
    expect(datasDaFatura(inter, '2026-12').vencimentoISO).toBe('2027-01-07');
  });

  it('fechamentoRealISO da fatura sobrepõe o dia padrão', () => {
    expect(datasDaFatura(inter, '2026-11', { fechamentoRealISO: '2026-11-26' }).fechamentoISO).toBe('2026-11-26');
  });

  it('vencimento em sábado, domingo, Natal, Sexta-feira Santa e terça de Carnaval vai para o próximo dia útil', () => {
    expect(datasDaFatura({ diaFechamento: 28, diaVencimento: 5 }, '2026-11').vencimentoISO).toBe('2026-12-07');
    expect(datasDaFatura({ diaFechamento: 28, diaVencimento: 6 }, '2026-11').vencimentoISO).toBe('2026-12-07');
    const natal = datasDaFatura({ diaFechamento: 15, diaVencimento: 25 }, '2026-12');
    expect(natal.vencimentoOriginalISO).toBe('2026-12-25');
    expect(natal.vencimentoISO).toBe('2026-12-28');
    expect(datasDaFatura({ diaFechamento: 20, diaVencimento: 3 }, '2026-03').vencimentoISO).toBe('2026-04-06');
    expect(datasDaFatura({ diaFechamento: 5, diaVencimento: 17 }, '2026-02').vencimentoISO).toBe('2026-02-18');
  });
});

describe('parcelas', () => {
  it('parcelada 1/1, 3/10 e 10/10', () => {
    expect(parcelaNaCompetencia(compra({ tipo: 'parcelada', totalParcelas: 1 }), '2026-11')).toBe(1);
    const dez = compra({ tipo: 'parcelada', totalParcelas: 10, competenciaInicial: '2026-09' });
    expect(parcelaNaCompetencia(dez, '2026-11')).toBe(3);
    expect(parcelaNaCompetencia(dez, '2027-06')).toBe(10);
  });

  it('parcela fora do intervalo retorna null', () => {
    const dez = compra({ tipo: 'parcelada', totalParcelas: 10, competenciaInicial: '2026-09' });
    expect(parcelaNaCompetencia(dez, '2026-08')).toBeNull();
    expect(parcelaNaCompetencia(dez, '2027-07')).toBeNull();
    expect(parcelaNaCompetencia(compra({ competenciaInicial: undefined }), '2026-11')).toBeNull();
  });

  it('à vista é parcela única na competência inicial', () => {
    expect(parcelaNaCompetencia(compra(), '2026-11')).toBe(1);
    expect(parcelaNaCompetencia(compra(), '2026-12')).toBeNull();
  });

  it('itensDaFatura filtra pelo cartão e pela competência', () => {
    const itens = itensDaFatura([
      compra({ valorParcela: 50 }),
      compra({ cartaoId: 2 }),
      compra({ competenciaInicial: '2026-12' }),
      compra({ tipo: 'parcelada', totalParcelas: 3, competenciaInicial: '2026-10', valorParcela: 33.33 }),
    ], 1, '2026-11');
    expect(itens.map((item) => [item.valorCentavos, item.parcela, item.totalParcelas])).toEqual([[5000, 1, 1], [3333, 2, 3]]);
  });
});

describe('status da fatura', () => {
  const compras = [compra({ valorParcela: 300 })];

  it('aberta antes do fechamento', () => {
    expect(resumo('2026-11-20', compras).status).toBe('aberta');
  });

  it('fechada (aguardando pagamento) depois do fechamento', () => {
    const r = resumo('2026-12-03', compras);
    expect(r.status).toBe('fechada');
    expect(r.diasParaVencer).toBe(4);
    expect(podeConfirmarPagamento(r)).toBe(true);
  });

  it('vence hoje', () => {
    expect(resumo('2026-12-07', compras).status).toBe('vence_hoje');
  });

  it('atrasada', () => {
    expect(resumo('2026-12-08', compras).status).toBe('atrasada');
  });

  it('paga, inclusive com tolerância de 1 centavo', () => {
    expect(resumo('2026-12-08', compras, { pagamentos: [pagamento(30000)] }).status).toBe('paga');
    const quase = resumo('2026-12-08', compras, { pagamentos: [pagamento(29999)] });
    expect(quase.status).toBe('paga');
    expect(quase.restanteCentavos).toBe(0);
    expect(resumo('2026-12-03', compras, { pagamentos: [pagamento(29998)] }).status).toBe('parcial');
  });

  it('parcial, e o pagamento do restante vira paga', () => {
    const doc = { pagamentos: [pagamento(10000)] };
    const parcial = resumo('2026-12-03', compras, doc);
    expect(parcial.status).toBe('parcial');
    expect(parcial.restanteCentavos).toBe(20000);
    const depois = resumo('2026-12-03', compras, { pagamentos: [...doc.pagamentos, { id: 'x', valorCentavos: parcial.restanteCentavos }] });
    expect(depois.status).toBe('paga');
  });

  it('fatura com total 0 nunca fica atrasada nem pede pagamento', () => {
    const vazia = resumo('2026-12-20', []);
    expect(vazia.totalCentavos).toBe(0);
    expect(vazia.status).toBe('fechada');
    expect(podeConfirmarPagamento(vazia)).toBe(false);
    expect(resumo('2026-11-01', []).status).toBe('aberta');
  });

  it('parteEmpresaCentavos com mistura Casa / JM Docinhos', () => {
    const r = resumo('2026-12-03', [
      compra({ valorParcela: 120.5 }),
      compra({ valorParcela: 80.25, centroCusto: 'JM Docinhos' }),
      compra({ tipo: 'parcelada', totalParcelas: 2, valorParcela: 19.9, centroCusto: 'JM Docinhos' }),
    ]);
    expect(r.totalCentavos).toBe(22065);
    expect(r.parteEmpresaCentavos).toBe(10015);
  });
});

describe('pagamentos em dados.faturas', () => {
  it('id determinístico e sem duplicar com dois toques', () => {
    const id = idPagamento(1, '2026-11', []);
    expect(id).toBe('1_2026-11_1');
    const p = { id, valorCentavos: 100 };
    const uma = adicionarPagamento({}, 1, '2026-11', p);
    const duas = adicionarPagamento(uma, 1, '2026-11', p);
    expect(duas[chaveFatura(1, '2026-11')].pagamentos).toHaveLength(1);
    expect(idPagamento(1, '2026-11', duas['1|2026-11'].pagamentos)).toBe('1_2026-11_2');
  });

  it('desfazer remove só o último pagamento', () => {
    let faturas = adicionarPagamento({}, 1, '2026-11', { id: 'a', valorCentavos: 100 });
    faturas = adicionarPagamento(faturas, 1, '2026-11', { id: 'b', valorCentavos: 200 });
    const { faturas: depois, removido } = removerUltimoPagamento(faturas, 1, '2026-11');
    expect(removido.id).toBe('b');
    expect(depois['1|2026-11'].pagamentos.map((p) => p.id)).toEqual(['a']);
    expect(removerUltimoPagamento({}, 1, '2026-11').removido).toBeNull();
  });
});

describe('alertas de vencimento', () => {
  it('ordena atrasada > hoje > D-1 > D-3 e ignora o que está longe ou pago', () => {
    const cartoes = [
      { id: 'd3', nome: 'D3', diaFechamento: 25, diaVencimento: 4 },
      { id: 'hoje', nome: 'Hoje', diaFechamento: 25, diaVencimento: 2 },
      { id: 'longe', nome: 'Longe', diaFechamento: 25, diaVencimento: 5 },
      { id: 'atrasada', nome: 'Atrasada', diaFechamento: 28, diaVencimento: 1 },
      { id: 'd1', nome: 'D1', diaFechamento: 25, diaVencimento: 3 },
      { id: 'pago', nome: 'Pago', diaFechamento: 25, diaVencimento: 2 },
    ];
    const compras = cartoes.map((cartao) => compra({ cartaoId: cartao.id }));
    const faturas = { 'pago|2026-11': { pagamentos: [pagamento(10000)] } };
    const alertas = alertasDeVencimento({ cartoes, compras, faturas, hojeISO: '2026-12-02' });
    expect(alertas.map((a) => a.tipo)).toEqual(['atrasada', 'vence_hoje', 'd1', 'd3']);
    expect(alertas.map((a) => a.cartaoId)).toEqual(['atrasada', 'hoje', 'd1', 'd3']);
    expect(alertas[1].mensagem).toBe('HOJE é o dia de pagar o cartão Hoje — R$ 100,00');
    expect(alertas[0].mensagem).toContain('atrasada desde 01/12');
  });

  it('cartões com vencimento dia 7 e dia 15 alertam em dias diferentes', () => {
    const nubank = { id: 2, nome: 'Nubank Joélia', diaFechamento: 5, diaVencimento: 15 };
    const cartoes = [inter, nubank];
    const compras = [compra({ cartaoId: 1, competenciaInicial: '2026-11' }), compra({ cartaoId: 2, competenciaInicial: '2026-12' })];
    const tipos = (hojeISO) => alertasDeVencimento({ cartoes, compras, faturas: {}, hojeISO }).map((a) => `${a.cartaoId}:${a.tipo}`);
    expect(tipos('2026-12-04')).toEqual(['1:d3']);
    expect(tipos('2026-12-07')).toEqual(['1:vence_hoje']);
    expect(tipos('2026-12-14')).toEqual(['1:atrasada', '2:d1']);
    expect(tipos('2026-12-15')).toEqual(['1:atrasada', '2:vence_hoje']);
  });

  it('competência em foco: a fechada não paga; senão a aberta', () => {
    const compras = [compra({ valorParcela: 50 })];
    expect(competenciaEmFoco({ cartao: inter, compras, faturas: {}, hojeISO: '2026-12-03' })).toBe('2026-11');
    const faturas = { '1|2026-11': { pagamentos: [pagamento(5000)] } };
    expect(competenciaEmFoco({ cartao: inter, compras, faturas, hojeISO: '2026-12-03' })).toBe('2026-12');
  });
});

describe('controle v2 e limites', () => {
  it('fatura anterior ao inicioCicloV2 fica "anterior", sem restante nem alerta', () => {
    const cartao = { ...inter, inicioCicloV2: '2026-12' };
    const compras = [compra({ valorParcela: 300 })];
    const r = resumo('2026-12-10', compras, null, cartao);
    expect(r.status).toBe('anterior');
    expect(r.restanteCentavos).toBe(0);
    expect(podeConfirmarPagamento(r)).toBe(false);
    expect(alertasDeVencimento({ cartoes: [cartao], compras, faturas: {}, hojeISO: '2026-12-10' })).toEqual([]);
    expect(competenciaEmFoco({ cartao, compras, faturas: {}, hojeISO: '2026-12-10' })).toBe('2026-12');
  });

  it('parcelaCorrenteDaCompra usa a competência aberta', () => {
    const c = compra({ tipo: 'parcelada', totalParcelas: 10, competenciaInicial: '2026-09', parcelaAtual: 1 });
    expect(parcelaCorrenteDaCompra(c, inter, '2026-12-03')).toBe(4);
    expect(parcelaCorrenteDaCompra({ parcelaAtual: 3 }, inter, '2026-12-03')).toBe(3);
  });

  it('totalCompetenciaAberta soma só a competência aberta e respeita o filtro', () => {
    const compras = [
      compra({ competenciaInicial: '2026-12', valorParcela: 10 }),
      compra({ competenciaInicial: '2026-12', valorParcela: 5, centroCusto: 'JM Docinhos' }),
      compra({ competenciaInicial: '2026-11', valorParcela: 99 }),
    ];
    const base = { cartoes: [inter, { ...inter, id: 2, ativo: false }], compras, hojeISO: '2026-12-03' };
    expect(totalCompetenciaAberta(base)).toBe(1500);
    expect(totalCompetenciaAberta({ ...base, filtroItem: (item) => item.centroCusto !== 'JM Docinhos' })).toBe(1000);
  });

  it('limite bloqueado = restante da janela + parcelas futuras', () => {
    const compras = [
      compra({ competenciaInicial: '2026-11', valorParcela: 100 }), // fechada, não paga
      compra({ tipo: 'parcelada', totalParcelas: 5, competenciaInicial: '2026-11', valorParcela: 50 }), // 11..2027-03
    ];
    const faturas = { '1|2026-11': { pagamentos: [pagamento(15000)] } };
    // janela: 2026-11 paga (150) -> 0; 2026-12 -> 50; futuras 2027-01..03 -> 150
    expect(limiteBloqueadoCentavos({ cartao: inter, compras, faturas, hojeISO: '2026-12-03' })).toBe(20000);
    expect(limiteBloqueadoCentavos({ cartao: inter, compras, faturas: {}, hojeISO: '2026-12-03' })).toBe(35000);
  });
});
