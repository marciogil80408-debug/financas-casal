// extrairTickers: a Etapa B copia esta função (e estes casos) para scripts/radar/lib/tickers.mjs.
import { describe, expect, it } from 'vitest';
import { extrairTickers, normalizarTickerDigitado, tickerValido } from '../tickers';

describe('extrairTickers', () => {
  it('aceita ações com final 3, 4, 5 e 6', () => {
    expect(extrairTickers('AAAA3 BBBB4 CCCC5 DDDD6')).toEqual(['AAAA3', 'BBBB4', 'CCCC5', 'DDDD6']);
  });

  it('aceita FII/unit com final 11', () => {
    expect(extrairTickers('Hoje falo de XPTO11 e ABCD11')).toEqual(['XPTO11', 'ABCD11']);
  });

  it('BDR (34) não entra', () => {
    expect(extrairTickers('AAPL34 e MSFT34 ficam de fora, WXYZ3 entra')).toEqual(['WXYZ3']);
  });

  it('remove repetidos mantendo a ordem da primeira aparição', () => {
    expect(extrairTickers('BBBB11, AAAA3, BBBB11 de novo, AAAA3')).toEqual(['BBBB11', 'AAAA3']);
  });

  it('minúsculas não entram', () => {
    expect(extrairTickers('abcd11 Abcd11 ABcd3')).toEqual([]);
  });

  it('pega ticker colado em pontuação e hashtag', () => {
    expect(extrairTickers('#XXXX11, (YYYY3). "ZZZZ4"; WWWW11!')).toEqual(['XXXX11', 'YYYY3', 'ZZZZ4', 'WWWW11']);
  });

  it('texto vazio, nulo ou indefinido devolve lista vazia', () => {
    expect(extrairTickers('')).toEqual([]);
    expect(extrairTickers(null)).toEqual([]);
    expect(extrairTickers(undefined)).toEqual([]);
  });

  it('ignora 4 letras + número fora do padrão e sequências maiores', () => {
    expect(extrairTickers('ABCD1 ABCD2 ABCD7 ABCD12 ABCD111 ABCDE11 ABC11 1ABCD3 ABCD3X')).toEqual([]);
  });

  it('normaliza o que é digitado e valida pela mesma regra', () => {
    expect(normalizarTickerDigitado('  xpto11 ')).toBe('XPTO11');
    expect(normalizarTickerDigitado('aapl34')).toBe('');
    expect(tickerValido('PETR4')).toBe(true);
    expect(tickerValido('PETR34')).toBe(false);
  });
});
