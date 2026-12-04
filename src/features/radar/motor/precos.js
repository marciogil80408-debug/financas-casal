// Origem e data do preço da carteira (Fase 4, Etapa C). Puro.
//   fontePreco 'job'       -> preço de fechamento gravado pelo job das 19h (scripts/radar)
//   fontePreco 'navegador' -> cotação puxada da Brapi por este app (manual ou automática)
import { dataISOEmSP, formatarDiaMes } from './datas';

export const TIPOS_B3 = ['fiis', 'acoes', 'exterior'];

/**
 * true quando TODOS os ativos da B3 já têm preço de hoje (SP) gravado pelo job:
 * nesse dia a busca automática do navegador não roda (o botão manual continua).
 * Sem ativos da B3, false (nada a pular).
 */
export const todosAtualizadosHojePeloJob = (ativos, hojeISO) => {
  const daB3 = (Array.isArray(ativos) ? ativos : []).filter((ativo) => TIPOS_B3.includes(ativo?.tipo));
  return daB3.length > 0 && daB3.every((ativo) => (
    ativo.fontePreco === 'job' && dataISOEmSP(ativo.precoAtualizadoEm) === hojeISO
  ));
};

/**
 * Aplica as cotações da Brapi do navegador: preço, variação, precoAtualizadoEm e fontePreco 'navegador'
 * só nos ativos que vieram em `precos` (falha de consulta não carimba nada).
 * @param {object[]} ativos
 * @param {Record<string, { preco: number, variacao?: number }>} precos
 * @param {string} agoraISO
 */
export const aplicarCotacoesNavegador = (ativos, precos, agoraISO) => (Array.isArray(ativos) ? ativos : []).map((ativo) => {
  const cotacao = precos?.[ativo?.ticker];
  const preco = Number(cotacao?.preco);
  if (!cotacao || !Number.isFinite(preco) || preco <= 0) return ativo;
  return { ...ativo, preco, variacao: Number(cotacao.variacao) || 0, precoAtualizadoEm: agoraISO, fontePreco: 'navegador' };
});

/** Etiqueta do preço vindo do job: 'preço de fechamento · dd/mm' ('' para as demais origens). */
export const etiquetaPrecoFechamento = (ativo) => {
  if (ativo?.fontePreco !== 'job') return '';
  const dia = formatarDiaMes(ativo.precoAtualizadoEm);
  return dia ? `preço de fechamento · ${dia}` : '';
};
