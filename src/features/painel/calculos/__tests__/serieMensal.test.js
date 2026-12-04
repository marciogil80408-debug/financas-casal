import { describe, expect, it } from 'vitest';
import { competenciaInicialParaCompra } from '../../../../utils/migracaoFaturas';
import { gastosPorMes, lancamentosDeGasto, totaisDoMes } from '../serieMensal';
import { FIXTURE_VAZIA, HOJE, cartao, compra } from './fixtures';

// Fecha 28 / vence 7: vencimento no mês seguinte à competência.
const CARTAO_A = cartao({ id: 1, diaFechamento: 28, diaVencimento: 7, titular: 'Márcio' });
// Fecha 10 / vence 20: vencimento no próprio mês da competência.
const CARTAO_B = cartao({ id: 2, diaFechamento: 10, diaVencimento: 20, titular: 'Márcio' });
// Fecha 1 / vence 10: vencimento no próprio mês da competência.
const CARTAO_C = cartao({ id: 3, diaFechamento: 1, diaVencimento: 10, titular: 'Márcio' });
const CARTAO_JOELIA = cartao({ id: 4, diaFechamento: 1, diaVencimento: 10, titular: 'Joélia' });

const dadosCom = (campos) => ({ ...FIXTURE_VAZIA, cartoes: [CARTAO_A, CARTAO_B, CARTAO_C, CARTAO_JOELIA], ...campos });
const porMes = (serie) => Object.fromEntries(serie.map((item) => [item.mes, item]));

describe('gastosPorMes (seção 2: mês de referência = mês do vencimento)', () => {
  it('parcelada 10x cai em 10 meses de vencimento; meses antes do 1º registro não entram', () => {
    const dados = dadosCom({ comprasCartao: [compra({ id: 1, cartaoId: 1, tipo: 'parcelada', valorParcela: 50, totalParcelas: 10, competenciaInicial: '2026-03' })] });
    const serie = gastosPorMes({ dados, mesInicial: '2026-01', mesFinal: '2027-03', hojeISO: HOJE });
    expect(serie[0].mes).toBe('2026-04');
    expect(serie.filter((item) => item.totalCentavos === 5000).map((item) => item.mes)).toEqual([
      '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01',
    ]);
    expect(porMes(serie)['2027-02']).toMatchObject({ totalCentavos: 0, temRegistro: false });
  });

  it('compra no dia do fechamento cai na fatura seguinte (e no mês de vencimento dela)', () => {
    const noFechamento = { id: 1, cartaoId: 1, tipo: 'avista', valorParcela: 10, dataISO: '2026-11-28' };
    const vespera = { id: 2, cartaoId: 1, tipo: 'avista', valorParcela: 20, dataISO: '2026-11-27' };
    const compras = [noFechamento, vespera].map((item) => compra({ ...item, competenciaInicial: competenciaInicialParaCompra(item, CARTAO_A, item.dataISO) }));
    const meses = Object.fromEntries(lancamentosDeGasto(dadosCom({ comprasCartao: compras })).lancamentos.map((item) => [item.compraId, item.mes]));
    expect(meses).toEqual({ 1: '2027-01', 2: '2026-12' });
  });

  it('virada dezembro -> janeiro', () => {
    const dados = dadosCom({ comprasCartao: [compra({ id: 1, cartaoId: 2, tipo: 'parcelada', valorParcela: 100, totalParcelas: 3, competenciaInicial: '2026-12' })] });
    const serie = porMes(gastosPorMes({ dados, mesFinal: '2027-03', hojeISO: HOJE }));
    expect(['2026-12', '2027-01', '2027-02', '2027-03'].map((mes) => serie[mes].totalCentavos)).toEqual([10000, 10000, 10000, 0]);
  });

  it('mês sem registro é diferente de zero gasto (temRegistro false)', () => {
    const dados = dadosCom({ comprasCartao: [
      compra({ id: 1, cartaoId: 3, valorParcela: 10, competenciaInicial: '2026-08' }),
      compra({ id: 2, cartaoId: 3, valorParcela: 10, competenciaInicial: '2026-10' }),
    ] });
    const serie = porMes(gastosPorMes({ dados, hojeISO: HOJE }));
    expect(serie['2026-09']).toMatchObject({ totalCentavos: 0, temRegistro: false });
    expect(serie['2026-08'].temRegistro).toBe(true);
    expect(serie['2026-11']).toMatchObject({ totalCentavos: 0, temRegistro: false });
  });

  it('mês corrente fica em andamento; meses depois dele são futuro (comprometido)', () => {
    const dados = dadosCom({ comprasCartao: [compra({ id: 1, cartaoId: 3, tipo: 'parcelada', valorParcela: 10, totalParcelas: 2, competenciaInicial: '2026-12' })] });
    const serie = porMes(gastosPorMes({ dados, mesFinal: '2027-01', hojeISO: HOJE }));
    expect(serie['2026-12']).toMatchObject({ emAndamento: true, futuro: false });
    expect(serie['2027-01']).toMatchObject({ emAndamento: false, futuro: true, totalCentavos: 1000 });
  });

  it('movimentosCartoes legado entra pela dataISO e não duplica quando o id também está em comprasCartao', () => {
    const dados = dadosCom({
      comprasCartao: [compra({ id: 1, cartaoId: 3, valorParcela: 100, competenciaInicial: '2026-12' })],
      movimentosCartoes: [
        { id: 1, cartaoId: 3, valor: 100, categoria: 'Outros', centroCusto: 'Casa', dataISO: '2026-11-30' },
        { id: 2, cartaoId: 3, valor: 30, categoria: 'Mercado', centroCusto: 'Casa', dataISO: '2026-11-15' },
      ],
    });
    const serie = porMes(gastosPorMes({ dados, hojeISO: HOJE }));
    expect(serie['2026-11'].totalCentavos).toBe(3000);
    expect(serie['2026-12'].totalCentavos).toBe(10000);
    const { lancamentos, ignorados } = lancamentosDeGasto(dados);
    expect(lancamentos.find((item) => item.compraId === 2).legadoSemCompetencia).toBe(true);
    expect(ignorados.duplicadosLegado).toBe(1);
  });

  it('"Saldo anterior" (origem legado) é contado uma vez, no mês dele', () => {
    const dados = dadosCom({ comprasCartao: [compra({ id: 'legado-3', cartaoId: 3, origem: 'legado', valorParcela: 300, competenciaInicial: '2026-12' })] });
    const { lancamentos } = lancamentosDeGasto(dados);
    expect(lancamentos).toHaveLength(1);
    expect(totaisDoMes({ dados, mes: '2026-12' }).totalCentavos).toBe(30000);
  });

  it('filtro por titular (do cartão) e por centro; saídas da Doceria só entram em "todos"', () => {
    const dados = dadosCom({
      comprasCartao: [
        compra({ id: 1, cartaoId: 3, valorParcela: 100, competenciaInicial: '2026-12' }),
        compra({ id: 2, cartaoId: 4, valorParcela: 50, centroCusto: 'JM Docinhos', competenciaInicial: '2026-12' }),
        compra({ id: 3, cartaoId: 4, valorParcela: 20, centroCusto: 'Joélia', competenciaInicial: '2026-12' }),
      ],
      movimentosDoceria: [{ id: 9, tipo: 'saida', valor: 10, dataISO: '2026-12-03' }],
    });
    const mes = '2026-12';
    expect(totaisDoMes({ dados, mes })).toEqual({ pessoalCentavos: 12000, empresaCentavos: 6000, totalCentavos: 18000 });
    expect(totaisDoMes({ dados, mes, filtros: { titular: 'Márcio', centro: 'todos' } })).toEqual({ pessoalCentavos: 10000, empresaCentavos: 0, totalCentavos: 10000 });
    expect(totaisDoMes({ dados, mes, filtros: { titular: 'Joélia', centro: 'todos' } })).toEqual({ pessoalCentavos: 2000, empresaCentavos: 5000, totalCentavos: 7000 });
    expect(totaisDoMes({ dados, mes, filtros: { titular: 'todos', centro: 'empresa' } })).toEqual({ pessoalCentavos: 0, empresaCentavos: 6000, totalCentavos: 6000 });
    const serie = gastosPorMes({ dados, hojeISO: HOJE, filtros: { titular: 'todos', centro: 'pessoal' } });
    expect(serie.at(-1)).toMatchObject({ mes, pessoalCentavos: 12000, empresaCentavos: 0 });
  });

  it('somas em centavos sem erro de ponto flutuante', () => {
    const dados = dadosCom({ comprasCartao: [0.1, 0.2, 0.3, 19.99, 19.99, 19.99].map((valor, indice) => compra({ id: indice + 1, cartaoId: 3, valorParcela: valor, competenciaInicial: '2026-12' })) });
    const { totalCentavos } = totaisDoMes({ dados, mes: '2026-12' });
    expect(totalCentavos).toBe(6057);
    expect(Number.isInteger(totalCentavos)).toBe(true);
  });

  it('compras de cartão desativado ou removido ficam de fora e são contadas como ignoradas', () => {
    const dados = dadosCom({
      cartoes: [CARTAO_C, cartao({ id: 8, ativo: false })],
      comprasCartao: [
        compra({ id: 1, cartaoId: 3, valorParcela: 10, competenciaInicial: '2026-12' }),
        compra({ id: 2, cartaoId: 8, valorParcela: 99, competenciaInicial: '2026-12' }),
        compra({ id: 3, cartaoId: 77, valorParcela: 99, competenciaInicial: '2026-12' }),
      ],
    });
    expect(totaisDoMes({ dados, mes: '2026-12' }).totalCentavos).toBe(1000);
    expect(lancamentosDeGasto(dados).ignorados.cartaoInexistente).toBe(2);
  });

  it('sem nenhum registro devolve lista vazia', () => {
    expect(gastosPorMes({ dados: FIXTURE_VAZIA, hojeISO: HOJE })).toEqual([]);
  });
});
