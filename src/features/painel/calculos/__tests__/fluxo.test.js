import { describe, expect, it } from 'vitest';
import { fluxoDoMes, rendaDoMes } from '../fluxo';
import { FIXTURE_RICA, FIXTURE_VAZIA } from './fixtures';

const tipos = (fluxo) => fluxo.transferencias.map((item) => item.tipo).sort();

describe('fluxoDoMes (seção 2: transferências nunca são gasto)', () => {
  it('Acerto JM aparece só como transferência: as saídas da casa e da doceria não mudam', () => {
    const comAcerto = fluxoDoMes({ dados: FIXTURE_RICA, mes: '2026-11' });
    const semAcerto = fluxoDoMes({
      dados: { ...FIXTURE_RICA, comprasCartao: FIXTURE_RICA.comprasCartao.map((item) => ({ ...item, reembolsadoMes: '' })) },
      mes: '2026-11',
    });
    expect(comAcerto.transferencias).toContainEqual(expect.objectContaining({ tipo: 'acertoJM', de: 'Doceria JM', para: 'Casa', centavos: 5555 }));
    expect(semAcerto.transferencias.some((item) => item.tipo === 'acertoJM')).toBe(false);
    expect(comAcerto.casa).toEqual(semAcerto.casa);
    expect(comAcerto.doceria).toEqual(semAcerto.doceria);
    // A compra JM acertada continua sendo gasto da empresa (55,55) + saída de caixa (120,00).
    expect(comAcerto.doceria.saidas).toBe(17555);
  });

  it('pró-labore fica fora das saídas da Doceria e fora das entradas da Casa', () => {
    const fluxo = fluxoDoMes({ dados: FIXTURE_RICA, mes: '2026-12' });
    expect(fluxo.transferencias).toContainEqual(expect.objectContaining({ tipo: 'proLabore', centavos: 150000 }));
    // JM no cartão (199,90 + 133,33) + saída de caixa (980,50); sem os 1.500,00 do pró-labore.
    expect(fluxo.doceria.saidas).toBe(131373);
    expect(fluxo.casa.entradas).toBe(1400000);
  });

  it('pagamento de fatura fica fora das saídas (as compras já foram contadas)', () => {
    const comPagamento = fluxoDoMes({ dados: FIXTURE_RICA, mes: '2026-12' });
    const semPagamento = fluxoDoMes({ dados: { ...FIXTURE_RICA, faturas: {} }, mes: '2026-12' });
    expect(comPagamento.transferencias).toContainEqual(expect.objectContaining({ tipo: 'pagamentoFatura', de: 'Casa', para: 'Cartão Inter Márcio', centavos: 50000 }));
    expect(comPagamento.casa).toEqual(semPagamento.casa);
    expect(comPagamento.casa.saidas).toBe(92880);
  });

  it('saldo da casa (renda estimada - gastos pessoais) e da doceria (entradas - saídas)', () => {
    const fluxo = fluxoDoMes({ dados: FIXTURE_RICA, mes: '2026-12' });
    expect(fluxo.rendaEstimada).toBe(true);
    expect(fluxo.casa).toEqual({ entradas: 1400000, saidas: 92880, saldo: 1307120 });
    expect(fluxo.doceria).toEqual({ entradas: 285000, saidas: 131373, saldo: 153627 });
    // Aporte, retirada de cofrinho e conciliação são transferência; rendimento CDI não aparece.
    expect(tipos(fluxo)).toEqual(['aporte', 'conciliacao', 'pagamentoFatura', 'proLabore', 'retirada']);
  });

  it('mês vazio: tudo zero e nenhuma transferência', () => {
    expect(fluxoDoMes({ dados: FIXTURE_VAZIA, mes: '2026-12' })).toEqual({
      mes: '2026-12',
      rendaEstimada: true,
      casa: { entradas: 0, saidas: 0, saldo: 0 },
      doceria: { entradas: 0, saidas: 0, saldo: 0 },
      transferencias: [],
    });
  });

  it('renda informada em rendasMensais substitui a estimada só naquele mês', () => {
    const dados = { ...FIXTURE_RICA, rendasMensais: [{ mes: '2026-12', valor: 15250.5, atualizadoPor: 'teste' }] };
    expect(rendaDoMes({ dados, mes: '2026-12' })).toEqual({ centavos: 1525050, estimada: false });
    expect(rendaDoMes({ dados, mes: '2026-11' })).toEqual({ centavos: 1400000, estimada: true });
  });
});
