import { describe, expect, it } from 'vitest';
import { fromCentavos, limiteBloqueadoCentavos, toCentavos } from '../../../../utils/fatura';
import { faixaDeUso, usoDeLimiteDoCartao, usoDeLimitePorCartao } from '../limites';
import { FIXTURES_GOLDEN, HOJE, cartao, compra } from './fixtures';

// Referência: lógica ANTIGA copiada de CartoesTab.jsx (resumoCartao + renderCartao) antes da extração.
const referenciaCartoes = (cartaoAtual, compras, faturas, hojeISO) => {
  const legacy = cartaoAtual.legadoMigrado ? 0 : Math.max(
    0,
    (Number(cartaoAtual.gasto) || 0) - (Number(cartaoAtual.gastoComprasNovasMes) || 0)
  );
  const limiteBloqueado = legacy + fromCentavos(limiteBloqueadoCentavos({ cartao: cartaoAtual, compras, faturas, hojeISO }));
  const limiteTotal = Number(cartaoAtual.limiteTotal ?? cartaoAtual.meta) || 0;
  const percentualUso = limiteTotal > 0
    ? (limiteBloqueado / limiteTotal) * 100
    : limiteBloqueado > 0 ? 100 : 0;
  const critico = percentualUso >= 90;
  const atencao = percentualUso >= 70 && !critico;
  return { legacy, limiteBloqueado, limiteDisponivel: Math.max(0, limiteTotal - limiteBloqueado), percentualUso, critico, atencao };
};

describe('usoDeLimitePorCartao — golden x lógica antiga da tela Cartões', () => {
  it.each(FIXTURES_GOLDEN)('fixture %s: mesmos números por cartão ativo', (_nome, dados) => {
    const novos = usoDeLimitePorCartao({ dados, hojeISO: HOJE });
    const ativos = dados.cartoes.filter((item) => item.ativo !== false);
    expect(novos).toHaveLength(ativos.length);
    ativos.forEach((cartaoAtual, indice) => {
      const ref = referenciaCartoes(cartaoAtual, dados.comprasCartao, dados.faturas, HOJE);
      const novo = novos[indice];
      expect(novo.cartaoId).toBe(cartaoAtual.id);
      expect(novo.legadoCentavos).toBe(toCentavos(ref.legacy));
      expect(novo.bloqueadoCentavos).toBe(toCentavos(ref.limiteBloqueado));
      expect(novo.disponivelCentavos).toBe(toCentavos(ref.limiteDisponivel));
      expect(novo.percentual).toBeCloseTo(ref.percentualUso, 9);
      expect(novo.faixa).toBe(ref.critico ? 'critico' : ref.atencao ? 'atencao' : 'ok');
    });
  });
});

describe('faixas de uso de limite (seção 2)', () => {
  it.each([
    [69.9, 'ok'],
    [70, 'atencao'],
    [89.9, 'atencao'],
    [90, 'critico'],
  ])('%s%% -> %s', (percentual, faixa) => {
    expect(faixaDeUso(percentual)).toBe(faixa);
  });

  it('faixa calculada nos limites exatos com valores reais (R$ 699 / 700 / 899 / 900 de R$ 1.000)', () => {
    const faixaCom = (valor) => usoDeLimiteDoCartao({
      cartao: cartao({ id: 1, limiteTotal: 1000 }),
      compras: [compra({ id: 1, cartaoId: 1, valorParcela: valor, competenciaInicial: '2027-01' })],
      faturas: {},
      hojeISO: HOJE,
    }).faixa;
    expect([faixaCom(699), faixaCom(700), faixaCom(899), faixaCom(900)]).toEqual(['ok', 'atencao', 'atencao', 'critico']);
  });

  it('cartão com limite 0: 100% se há algo bloqueado, 0% se não há nada', () => {
    const semLimite = cartao({ id: 9, limiteTotal: 0 });
    const comCompra = usoDeLimiteDoCartao({ cartao: semLimite, compras: [compra({ id: 1, cartaoId: 9, valorParcela: 10, competenciaInicial: '2026-12' })], faturas: {}, hojeISO: HOJE });
    const vazio = usoDeLimiteDoCartao({ cartao: semLimite, compras: [], faturas: {}, hojeISO: HOJE });
    expect(comCompra).toMatchObject({ limiteCentavos: 0, bloqueadoCentavos: 1000, disponivelCentavos: 0, percentual: 100, faixa: 'critico' });
    expect(vazio).toMatchObject({ percentual: 0, faixa: 'ok' });
  });
});
