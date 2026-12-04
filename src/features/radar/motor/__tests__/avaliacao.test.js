import { describe, expect, it } from 'vitest';
import { avaliarAtivo, escolherPreco } from '../avaliacao';

const ativo = (preco, teto, extra = {}) => ({ ticker: 'TEST11', tipo: 'fiis', cotas: 0, preco, teto, ...extra });

describe('avaliarAtivo', () => {
  it('margem exatamente 10% é "abaixo do teto"', () => {
    const r = avaliarAtivo({ ativo: ativo(9, 10), margemAbaixoDoTeto: 0.10 });
    expect(r.margem).toBeCloseTo(0.10, 10);
    expect(r.rotulo).toBe('abaixo_do_teto');
  });

  it('margem 10% com ponto flutuante impreciso (teto 9,65) continua "abaixo do teto"', () => {
    expect(avaliarAtivo({ ativo: ativo(8.685, 9.65), margemAbaixoDoTeto: 0.10 }).rotulo).toBe('abaixo_do_teto');
  });

  it('margem 9,99% é "perto do teto"', () => {
    const r = avaliarAtivo({ ativo: ativo(9.001, 10), margemAbaixoDoTeto: 0.10 });
    expect(r.margem).toBeCloseTo(0.0999, 6);
    expect(r.rotulo).toBe('perto_do_teto');
  });

  it('margem 0% (preço = teto) é "perto do teto"', () => {
    const r = avaliarAtivo({ ativo: ativo(10, 10), margemAbaixoDoTeto: 0.10 });
    expect(r.margem).toBe(0);
    expect(r.rotulo).toBe('perto_do_teto');
  });

  it('preço acima do teto é "acima do teto" com margem negativa', () => {
    const r = avaliarAtivo({ ativo: ativo(11, 10), margemAbaixoDoTeto: 0.10 });
    expect(r.margem).toBeCloseTo(-0.1, 10);
    expect(r.rotulo).toBe('acima_do_teto');
  });

  it('teto 0 ou ausente é "sem teto"', () => {
    expect(avaliarAtivo({ ativo: ativo(10, 0) }).rotulo).toBe('sem_teto');
    expect(avaliarAtivo({ ativo: { ticker: 'X', preco: 10 } }).rotulo).toBe('sem_teto');
    expect(avaliarAtivo({ ticker: 'NOVO11' })).toMatchObject({ ticker: 'NOVO11', rotulo: 'sem_teto', preco: null });
  });

  it('com teto mas sem cotação é "sem preço"', () => {
    const r = avaliarAtivo({ ativo: ativo(0, 10) });
    expect(r).toMatchObject({ rotulo: 'sem_preco', preco: null, margem: null });
  });

  it('usa a margem configurada (ex.: 5%)', () => {
    expect(avaliarAtivo({ ativo: ativo(9.4, 10), margemAbaixoDoTeto: 0.05 }).rotulo).toBe('abaixo_do_teto');
    expect(avaliarAtivo({ ativo: ativo(9.6, 10), margemAbaixoDoTeto: 0.05 }).rotulo).toBe('perto_do_teto');
  });

  it('cotação do radar sozinha (ativo sem preço) é usada', () => {
    const r = avaliarAtivo({ ativo: ativo(0, 10), cotacao: { preco: 8, atualizadoEm: '2026-12-03T21:00:00Z' } });
    expect(r).toMatchObject({ preco: 8, origemPreco: 'radar', rotulo: 'abaixo_do_teto' });
  });
});

describe('escolherPreco (mais recente entre carteira e radar)', () => {
  it('com data nos dois, vence a mais nova', () => {
    const a = ativo(9, 10, { precoAtualizadoEm: '2026-12-04T22:00:00Z' });
    expect(escolherPreco(a, { preco: 8, atualizadoEm: '2026-12-03T22:00:00Z' })).toMatchObject({ preco: 9, origem: 'carteira' });
    expect(escolherPreco({ ...a, precoAtualizadoEm: '2026-12-01T22:00:00Z' }, { preco: 8, atualizadoEm: '2026-12-03T22:00:00Z' })).toMatchObject({ preco: 8, origem: 'radar' });
  });

  it('com data em só um, vence o datado; sem data em nenhum, vale a carteira', () => {
    expect(escolherPreco(ativo(9, 10), { preco: 8, atualizadoEm: '2026-12-03T22:00:00Z' })).toMatchObject({ preco: 8, origem: 'radar' });
    expect(escolherPreco(ativo(9, 10, { precoAtualizadoEm: '2026-12-03T22:00:00Z' }), { preco: 8 })).toMatchObject({ preco: 9, origem: 'carteira' });
    expect(escolherPreco(ativo(9, 10), { preco: 8 })).toMatchObject({ preco: 9, origem: 'carteira' });
    expect(escolherPreco(null, null)).toBeNull();
  });
});
