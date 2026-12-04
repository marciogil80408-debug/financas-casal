// Extração de tickers da B3 em texto livre (título/descrição de vídeo ou digitação).
// Puro. A Etapa B copia esta função para scripts/radar/lib/tickers.mjs (com o mesmo teste); nunca importa de src/.
import { REGEX_TICKER, tickerValido } from '../../../data/radarMensal';

/**
 * Tickers no padrão da B3 (ação 3/4/5/6, FII/unit 11), sem repetidos, na ordem em que aparecem.
 * BDR (34) e minúsculas não entram.
 */
export const extrairTickers = (texto) => {
  const encontrados = String(texto ?? '').match(new RegExp(REGEX_TICKER.source, 'g')) || [];
  return [...new Set(encontrados)];
};

/** Normaliza o que foi digitado em "Adicionar ticker": maiúsculas, sem espaços; '' se não for ticker válido. */
export const normalizarTickerDigitado = (texto) => {
  const limpo = String(texto ?? '').trim().toUpperCase().replace(/\s+/g, '');
  return tickerValido(limpo) ? limpo : '';
};

export { tickerValido };
