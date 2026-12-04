// Cópia fiel de extrairTickers (src/features/radar/motor/tickers.js + REGEX_TICKER de src/data/radarMensal.js).
// O job NUNCA importa de src/. O teste __tests__/tickers.test.mjs repete os casos da Etapa A e compara com o original.

/** Ticker no padrão da B3 aceito pelo radar (ação 3/4/5/6, FII/unit 11). */
export const REGEX_TICKER = /\b[A-Z]{4}(?:3|4|5|6|11)\b/g;
export const tickerValido = (ticker) => /^[A-Z]{4}(?:3|4|5|6|11)$/.test(String(ticker || ''));

/**
 * Tickers no padrão da B3 (ação 3/4/5/6, FII/unit 11), sem repetidos, na ordem em que aparecem.
 * BDR (34) e minúsculas não entram.
 */
export const extrairTickers = (texto) => {
  const encontrados = String(texto ?? '').match(new RegExp(REGEX_TICKER.source, 'g')) || [];
  return [...new Set(encontrados)];
};
