// Mesmos casos de src/features/radar/motor/__tests__/tickers.test.js + comparação com o original.
// (O teste pode ler src/ para garantir a cópia fiel; o código do job nunca importa de src/.)
import { describe, expect, it } from 'vitest';
import { extrairTickers, tickerValido } from '../lib/tickers.mjs';
import { extrairTickers as extrairTickersApp } from '../../../src/features/radar/motor/tickers.js';

const CASOS = [
  'AAAA3 BBBB4 CCCC5 DDDD6',
  'Hoje falo de XPTO11 e ABCD11',
  'AAPL34 e MSFT34 ficam de fora, WXYZ3 entra',
  'BBBB11, AAAA3, BBBB11 de novo, AAAA3',
  'abcd11 Abcd11 ABcd3',
  '#XXXX11, (YYYY3). "ZZZZ4"; WWWW11!',
  '',
  'ABCD1 ABCD2 ABCD7 ABCD12 ABCD111 ABCDE11 ABC11 1ABCD3 ABCD3X',
];

describe('extrairTickers (cópia do job)', () => {
  it('ações 3/4/5/6 e FII/unit 11, sem BDR, na ordem e sem repetidos', () => {
    expect(extrairTickers(CASOS[0])).toEqual(['AAAA3', 'BBBB4', 'CCCC5', 'DDDD6']);
    expect(extrairTickers(CASOS[2])).toEqual(['WXYZ3']);
    expect(extrairTickers(CASOS[3])).toEqual(['BBBB11', 'AAAA3']);
  });

  it('pontuação/hashtag, minúsculas, vazio e padrões inválidos', () => {
    expect(extrairTickers(CASOS[5])).toEqual(['XXXX11', 'YYYY3', 'ZZZZ4', 'WWWW11']);
    expect(extrairTickers(CASOS[4])).toEqual([]);
    expect(extrairTickers(null)).toEqual([]);
    expect(extrairTickers(CASOS[7])).toEqual([]);
    expect(tickerValido('PETR4')).toBe(true);
    expect(tickerValido('PETR34')).toBe(false);
  });

  it('é idêntica à função do app em todos os casos', () => {
    for (const caso of CASOS) expect(extrairTickers(caso)).toEqual(extrairTickersApp(caso));
  });
});
