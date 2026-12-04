import { describe, expect, it } from 'vitest';
import { competenciaAbertaDoCartao, fromCentavos, itensDaFatura, toCentavos } from '../../../../utils/fatura';
import { mesDe } from '../../../../utils/datas';
import { gastosPorCategoria, gastosPorCategoriaFaturaAberta } from '../categorias';
import { CATEGORIA_SALDO_ANTERIOR } from '../classificacao';
import { CATEGORIAS, FIXTURES_GOLDEN, FIXTURE_VAZIA, HOJE, cartao, compra } from './fixtures';

// Referência: lógica ANTIGA copiada de CartoesTab.jsx ("Gastos por categoria") antes da extração.
const somarCentavos = (itens) => itens.reduce((total, item) => total + item.valorCentavos, 0);
const referenciaCartoes = (dados, categorias, hojeISO) => {
  const cartoesAtivos = dados.cartoes.filter((c) => c.ativo !== false);
  const compras = dados.comprasCartao;
  const movimentosLegados = dados.movimentosCartoes;
  const mesCalendario = mesDe(hojeISO);
  const itensAbertos = cartoesAtivos.flatMap((c) => itensDaFatura(compras, c.id, competenciaAbertaDoCartao(c, hojeISO)));
  return categorias.map((categoria) => {
    const comprasMes = fromCentavos(somarCentavos(itensAbertos.filter((item) => item.compra.categoria === categoria)));
    const idsNovos = new Set(compras.map((c) => c.id));
    const movimentos = movimentosLegados
      .filter((m) => m.categoria === categoria && m.dataISO?.startsWith(`${mesCalendario}-`) && !idsNovos.has(m.id))
      .reduce((total, m) => total + (Number(m.valor) || 0), 0);
    return { categoria, total: comprasMes + movimentos };
  });
};

describe('gastosPorCategoriaFaturaAberta — golden x tela Cartões', () => {
  it.each(FIXTURES_GOLDEN)('fixture %s: mesmos totais por categoria', (_nome, dados) => {
    const ref = referenciaCartoes(dados, CATEGORIAS, HOJE);
    const novo = gastosPorCategoriaFaturaAberta({ dados, categorias: CATEGORIAS, hojeISO: HOJE });
    expect(novo.map((item) => item.categoria)).toEqual(CATEGORIAS);
    novo.forEach((item, indice) => {
      expect(item.totalCentavos).toBe(toCentavos(ref[indice].total));
      expect(item.total).toBeCloseTo(ref[indice].total, 9);
    });
  });
});

describe('gastosPorCategoria (seção 2)', () => {
  // Fecha 1, vence 10: o mês de vencimento é o próprio mês da competência.
  const base = (compras) => ({ ...FIXTURE_VAZIA, cartoes: [cartao({ id: 1 })], comprasCartao: compras });
  const c = (id, valor, categoria, competenciaInicial = '2026-12', extra = {}) => compra({ id, cartaoId: 1, valorParcela: valor, categoria, competenciaInicial, ...extra });

  it('ordena do maior para o menor', () => {
    const lista = gastosPorCategoria({ dados: base([c(1, 300, 'Mercado'), c(2, 100, 'Lazer'), c(3, 200, 'Pessoal')]), mes: '2026-12' });
    expect(lista.map((item) => item.categoria)).toEqual(['Mercado', 'Pessoal', 'Lazer']);
    expect(lista.map((item) => item.centavos)).toEqual([30000, 20000, 10000]);
  });

  it('percentuais somam 100% (tolerância de 0,1 p.p.)', () => {
    const lista = gastosPorCategoria({ dados: base([c(1, 10, 'Mercado'), c(2, 10, 'Lazer'), c(3, 10, 'Pessoal'), c(4, 0.01, 'Outros')]), mes: '2026-12' });
    const soma = lista.reduce((total, item) => total + item.percentual, 0);
    expect(Math.abs(soma - 100)).toBeLessThanOrEqual(0.1);
  });

  it('comparativo com o mês anterior', () => {
    const [mercado] = gastosPorCategoria({ dados: base([c(1, 300, 'Mercado'), c(2, 200, 'Mercado', '2026-11')]), mes: '2026-12' });
    expect(mercado).toMatchObject({ centavos: 30000, mesAnteriorCentavos: 20000, variacaoPercentual: 50 });
  });

  it('mês anterior 0 -> variação null ("novo"), nunca Infinity', () => {
    const lista = gastosPorCategoria({ dados: base([c(1, 300, 'Mercado'), c(2, 50, 'Lazer', '2026-11')]), mes: '2026-12' });
    const mercado = lista.find((item) => item.categoria === 'Mercado');
    const lazer = lista.find((item) => item.categoria === 'Lazer');
    expect(mercado.variacaoPercentual).toBeNull();
    expect(lazer).toMatchObject({ centavos: 0, variacaoPercentual: -100 });
  });

  it('média de 3 meses com só 2 meses de histórico = média dos 2', () => {
    const [mercado] = gastosPorCategoria({ dados: base([c(1, 400, 'Mercado'), c(2, 300, 'Mercado', '2026-11'), c(3, 100, 'Mercado', '2026-10')]), mes: '2026-12' });
    expect(mercado.mediaTresMesesCentavos).toBe(20000);
    const [semHistorico] = gastosPorCategoria({ dados: base([c(1, 400, 'Mercado')]), mes: '2026-12' });
    expect(semHistorico.mediaTresMesesCentavos).toBeNull();
  });

  it('"Saldo anterior (sem detalhe)" tem categoria própria e não entra em "Outros"', () => {
    const lista = gastosPorCategoria({ dados: base([c('legado-1', 500, 'Outros', '2026-12', { origem: 'legado' }), c(2, 10, 'Outros')]), mes: '2026-12' });
    expect(lista).toEqual([
      expect.objectContaining({ categoria: CATEGORIA_SALDO_ANTERIOR, centavos: 50000 }),
      expect.objectContaining({ categoria: 'Outros', centavos: 1000 }),
    ]);
  });
});
