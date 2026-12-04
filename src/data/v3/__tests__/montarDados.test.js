import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fonteDosSets, montarCru, montarDados } from '../montarDados';
import { planejarMigracao } from '../migracao';
import { INITIAL_DATA, normalizarAtivos, normalizarDados } from '../../normalizarDados';
import { fixtureInicial, fixtureRica, fixtureVazia } from './auxiliares';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0));
});
afterAll(() => vi.useRealTimers());

describe('montarDados', () => {
  it('ordena os itens de lista por _pos (empate: id)', () => {
    const { dados } = montarCru({
      geral: { _presentes: ['extratoRendas'] },
      colecoes: { extratoRendas: [
        { id: 'c', data: { id: 'c', _pos: 5 } },
        { id: 'a', data: { id: 'a', _pos: -2 } },
        { id: 'b2', data: { id: 'b2', _pos: 1 } },
        { id: 'b1', data: { id: 'b1', _pos: 1 } },
      ] },
    });
    expect(dados.extratoRendas.map((item) => item.id)).toEqual(['a', 'b1', 'b2', 'c']);
  });

  it('remove todos os metadados (_pos, _chave, _atualizadoEm, _atualizadoPor, _presentes)', () => {
    const { dados, ativos } = montarCru({
      geral: { rendaMensal: 1, _presentes: ['faturas'], _atualizadoEm: 'x', _atualizadoPor: 'y' },
      colecoes: {
        statements: [{ id: '1__2026-11', data: { pagamentos: [], _chave: '1|2026-11', _atualizadoEm: 'x' } }],
        ativos: [{ id: 'VGIR11', data: { ticker: 'VGIR11', _pos: 0, _atualizadoPor: 'y' } }],
      },
    });
    expect(dados).toEqual({ rendaMensal: 1, faturas: { '1|2026-11': { pagamentos: [] } } });
    expect(ativos).toEqual([{ ticker: 'VGIR11' }]);
  });

  it('restaura a chave da fatura com "|" (pelo _chave ou, na falta dele, pelo id)', () => {
    const { dados } = montarCru({
      geral: { _presentes: ['faturas'] },
      colecoes: { statements: [{ id: '3__2027-01', data: { pagamentos: [] } }] },
    });
    expect(Object.keys(dados.faturas)).toEqual(['3|2027-01']);
  });

  it('lista ausente no v2 continua ausente (cartões padrão); lista vazia continua vazia', () => {
    const ausente = montarDados({ geral: { _presentes: [] }, colecoes: {} });
    const vazia = montarDados({ geral: { _presentes: ['cartoes'] }, colecoes: {} });
    expect(ausente.dados.cartoes).toHaveLength(INITIAL_DATA.cartoes.length);
    expect(vazia.dados.cartoes).toEqual([]);
  });

  it('id numérico volta como número (o doc guarda o item inteiro)', () => {
    const plano = planejarMigracao(fixtureRica());
    const { dados } = montarCru(fonteDosSets(plano.ops));
    expect(dados.cartoes.map((cartao) => cartao.id)).toEqual([1, 2]);
    expect(dados.cartoes[0].inicioCicloV2).toBe('2026-11');
    expect(dados.cartoes[0].legadoMigrado).toBe(true);
  });

  for (const [nome, criar] of [['vazio', fixtureVazia], ['INITIAL_DATA', fixtureInicial], ['rica', fixtureRica]]) {
    it(`round-trip: montarDados(planejar(x)) == normalizarDados(x) — fixture ${nome}`, () => {
      const legado = criar();
      const plano = planejarMigracao(legado);
      expect(plano.problemas).toEqual([]);
      const montado = montarDados(fonteDosSets(plano.ops));
      expect(montado.dados).toEqual(normalizarDados(legado.dados));
      expect(montado.ativos).toEqual(normalizarAtivos(legado.ativos));
    });
  }
});
