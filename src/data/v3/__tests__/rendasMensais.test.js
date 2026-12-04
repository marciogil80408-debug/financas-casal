// rendasMensais no schema v3 (Fase 3, Etapa C): a ação gera exatamente 1 update em config/geral
// (nenhuma subcoleção nova) e o round-trip montarDados + normalizarDados preserva o campo inteiro.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { calcularOperacoes } from '../calcularOperacoes';
import { fonteDosSets, montarCru, montarDados } from '../montarDados';
import { registrarRendaMensal } from '../../rendasMensais';
import { criarBancoMemoria, fixtureRica } from './auxiliares';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0));
});
afterAll(() => vi.useRealTimers());

const RENDAS = [
  { mes: '2026-11', valor: 14800.5, atualizadoPor: 'marcio@exemplo.com' },
  { mes: '2026-12', valor: 15200, atualizadoPor: 'joelia@exemplo.com' },
];

/** Grava o estado num banco em memória e devolve o cru + posições (como o app teria depois do snapshot). */
const gravado = (estado) => {
  const banco = criarBancoMemoria();
  banco.aplicar(calcularOperacoes(null, estado).ops);
  return montarCru(banco.fonte());
};

describe('rendasMensais no v3', () => {
  it('informar a renda real gera exatamente 1 update em config/geral e 0 outras operações', () => {
    const antes = fixtureRica();
    const base = gravado(antes);
    const depois = { ...antes, dados: registrarRendaMensal(antes.dados, { mes: '2026-12', valor: 15200, atualizadoPor: 'joelia@exemplo.com' }) };
    const { ops } = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes);
    expect(ops).toEqual([{
      tipo: 'update',
      colecao: 'config',
      id: 'geral',
      campos: [{ caminho: ['rendasMensais'], valor: [{ mes: '2026-12', valor: 15200, atualizadoPor: 'joelia@exemplo.com' }] }],
    }]);
  });

  it('corrigir um mês já informado também é 1 update só do campo, com a lista inteira', () => {
    const antes = fixtureRica();
    antes.dados.rendasMensais = RENDAS;
    const base = gravado(antes);
    const depois = { ...antes, dados: registrarRendaMensal(antes.dados, { mes: '2026-11', valor: 14900, atualizadoPor: 'marcio@exemplo.com' }) };
    const { ops } = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: 'update', colecao: 'config', id: 'geral' });
    expect(ops[0].campos).toEqual([{ caminho: ['rendasMensais'], valor: [{ ...RENDAS[0], valor: 14900 }, RENDAS[1]] }]);
  });

  it('round-trip montarDados + normalizarDados preserva rendasMensais integralmente (e rendaMensal)', () => {
    const estado = fixtureRica();
    estado.dados.rendasMensais = RENDAS;
    const { dados } = montarDados(fonteDosSets(calcularOperacoes(null, estado).ops));
    expect(dados.rendasMensais).toEqual(RENDAS);
    expect(dados.rendaMensal).toBe(estado.dados.rendaMensal);
  });

  it('sem rendasMensais gravado, o round-trip não inventa o campo', () => {
    const { dados } = montarDados(fonteDosSets(calcularOperacoes(null, fixtureRica()).ops));
    expect(Object.prototype.hasOwnProperty.call(dados, 'rendasMensais')).toBe(false);
  });
});
