import { describe, expect, it } from 'vitest';
import { aindaCabeAportar, indicadoresComoEstou, saudeDasFaturas } from '../indicadores';
import { progressoReserva } from '../reserva';
import { FIXTURE_RICA, FIXTURE_VAZIA, HOJE, cartao, compra } from './fixtures';

describe('indicadoresComoEstou (seção 2)', () => {
  it('taxa de poupança com renda estimada (rendaMensal) x informada (rendasMensais)', () => {
    const estimada = indicadoresComoEstou({ dados: FIXTURE_RICA, mes: '2026-12', hojeISO: HOJE });
    expect(estimada).toMatchObject({ rendaCentavos: 1400000, rendaEstimada: true, gastosPessoaisCentavos: 92880, gastosEmpresaCentavos: 131373 });
    expect(estimada.taxaPoupanca).toBeCloseTo((1400000 - 92880) / 1400000 * 100, 9);
    const informada = indicadoresComoEstou({ dados: { ...FIXTURE_RICA, rendasMensais: [{ mes: '2026-12', valor: 10000 }] }, mes: '2026-12', hojeISO: HOJE });
    expect(informada).toMatchObject({ rendaCentavos: 1000000, rendaEstimada: false });
    expect(informada.taxaPoupanca).toBeCloseTo(90.712, 9);
  });

  it('renda 0 ou ausente -> taxa null (a tela mostra "—")', () => {
    expect(indicadoresComoEstou({ dados: FIXTURE_VAZIA, mes: '2026-12', hojeISO: HOJE }).taxaPoupanca).toBeNull();
    expect(indicadoresComoEstou({ dados: { ...FIXTURE_VAZIA, rendaMensal: undefined }, mes: '2026-12', hojeISO: HOJE }).taxaPoupanca).toBeNull();
  });

  it('sobra negativa e ainda cabe aportar zerado', () => {
    const ind = indicadoresComoEstou({ dados: { ...FIXTURE_RICA, rendasMensais: [{ mes: '2026-12', valor: 500 }] }, mes: '2026-12', hojeISO: HOJE });
    expect(ind.sobraCentavos).toBe(50000 - 92880);
    expect(ind.taxaPoupanca).toBeLessThan(0);
    expect(ind.aindaCabeCentavos).toBe(0);
  });

  it('ainda cabe aportar = max(0, min(sobra, meta) - já aportado), inclusive com aporte maior que a sobra', () => {
    const ind = indicadoresComoEstou({ dados: FIXTURE_RICA, mes: '2026-12', hojeISO: HOJE });
    expect(ind).toMatchObject({ metaAporteCentavos: 200000, aportadoCentavos: 70000, aindaCabeCentavos: 130000 });
    expect(aindaCabeAportar({ sobraCentavos: 100000, metaCentavos: 200000, aportadoCentavos: 150000 })).toBe(0);
    expect(aindaCabeAportar({ sobraCentavos: 100000, metaCentavos: 200000, aportadoCentavos: 40000 })).toBe(60000);
  });

  it('pró-labore aparece separado e não é somado à renda; reserva é a mesma da Início', () => {
    const ind = indicadoresComoEstou({ dados: FIXTURE_RICA, mes: '2026-12', hojeISO: HOJE });
    expect(ind.proLaboreRecebidoCentavos).toBe(150000);
    expect(ind.rendaCentavos).toBe(1400000);
    expect(ind.reserva).toEqual(progressoReserva({ dados: FIXTURE_RICA }));
  });
});

describe('saudeDasFaturas (seção 2: limites exatos)', () => {
  // Fecha 1 / vence 10: a fatura de dezembro fechou em 01/12 e vence em 10/12/2026 (quinta, dia útil).
  const cartaoBase = (campos = {}) => cartao({ id: 1, apelido: 'Teste', limiteTotal: 10000, ...campos });
  const saude = (compras, hojeISO, campos) => saudeDasFaturas({ dados: { ...FIXTURE_VAZIA, cartoes: [cartaoBase(campos)], comprasCartao: compras }, hojeISO });
  const pequena = [compra({ id: 1, cartaoId: 1, valorParcela: 10, competenciaInicial: '2026-12' })];

  it('verde: sem atraso, vencimento a 4 dias e uso < 70%', () => {
    expect(saude(pequena, '2026-12-06').geral).toBe('verde');
    expect(saude([compra({ id: 1, cartaoId: 1, valorParcela: 6990, competenciaInicial: '2027-02' })], '2026-12-06').porCartao[0].nivel).toBe('verde');
  });

  it('amarelo: fatura não paga vencendo em <= 3 dias, ou uso entre 70% e 89%', () => {
    expect(saude(pequena, '2026-12-07').porCartao[0]).toMatchObject({ nivel: 'amarelo', motivos: ['Fatura vence em até 3 dias'] });
    expect(saude([compra({ id: 1, cartaoId: 1, valorParcela: 7000, competenciaInicial: '2027-02' })], '2026-12-06').geral).toBe('amarelo');
    expect(saude([compra({ id: 1, cartaoId: 1, valorParcela: 8990, competenciaInicial: '2027-02' })], '2026-12-06').geral).toBe('amarelo');
  });

  it('vermelho: fatura atrasada ou uso >= 90%; geral = pior cartão, com contagem por faixa', () => {
    expect(saude(pequena, '2026-12-11').porCartao[0]).toMatchObject({ nivel: 'vermelho', motivos: ['Fatura atrasada'] });
    expect(saude([compra({ id: 1, cartaoId: 1, valorParcela: 9000, competenciaInicial: '2027-02' })], '2026-12-06').geral).toBe('vermelho');
    const varios = saudeDasFaturas({
      dados: {
        ...FIXTURE_VAZIA,
        cartoes: [cartaoBase(), cartao({ id: 2, limiteTotal: 1000 }), cartao({ id: 3, limiteTotal: 1000 })],
        comprasCartao: [compra({ id: 1, cartaoId: 2, valorParcela: 750, competenciaInicial: '2027-02' }), compra({ id: 2, cartaoId: 3, valorParcela: 950, competenciaInicial: '2027-02' })],
      },
      hojeISO: '2026-12-06',
    });
    expect(varios.geral).toBe('vermelho');
    expect(varios.contagem).toEqual({ verde: 1, amarelo: 1, vermelho: 1 });
  });

  it('sem cartão ativo: geral null', () => {
    expect(saudeDasFaturas({ dados: FIXTURE_VAZIA, hojeISO: HOJE })).toEqual({ geral: null, contagem: { verde: 0, amarelo: 0, vermelho: 0 }, porCartao: [] });
  });
});
