// Junta os documentos do v3 de volta no formato exato que a UI usa ({ dados, ativos }). Pura.
import { normalizarAtivos, normalizarDados } from '../normalizarDados';
import { ordenarPorPos } from './posicoes';
import {
  CAMPO_CHAVE,
  CAMPO_POS,
  CAMPO_PRESENTES,
  COLECAO_ATIVOS,
  MAPEAMENTO,
  ehObjetoPlano,
  semMetadados,
} from './esquema';

const chaveDaFatura = (id, dados) => (typeof dados?.[CAMPO_CHAVE] === 'string' ? dados[CAMPO_CHAVE] : id.replaceAll('__', '|'));

/**
 * Remontagem sem normalizar (estado "cru", igual ao que está gravado). Usado como base do diff.
 * @param {{ geral: object | null, colecoes: Record<string, Array<{ id: string, data: object }>> }} fonte
 * @returns {{ dados: object, ativos: object[], posicoes: Record<string, Record<string, number>> }}
 */
export const montarCru = ({ geral, colecoes = {} }) => {
  const dados = semMetadados(ehObjetoPlano(geral) ? geral : {});
  const presentes = Array.isArray(geral?.[CAMPO_PRESENTES]) ? geral[CAMPO_PRESENTES] : [];
  const posicoes = {};

  const listar = (colecao) => {
    const docs = Array.isArray(colecoes[colecao]) ? colecoes[colecao] : [];
    const ordenados = ordenarPorPos(docs.map(({ id, data }) => ({ id, data, pos: Number(data?.[CAMPO_POS]) || 0 })));
    posicoes[colecao] = Object.fromEntries(ordenados.map(({ id, pos }) => [id, pos]));
    return ordenados.map(({ data }) => semMetadados(data));
  };

  for (const { chave, colecao, tipo } of MAPEAMENTO) {
    const docs = Array.isArray(colecoes[colecao]) ? colecoes[colecao] : [];
    if (!presentes.includes(chave) && docs.length === 0) continue;
    if (tipo === 'lista') {
      dados[chave] = listar(colecao);
      continue;
    }
    dados[chave] = Object.fromEntries(docs
      .map(({ id, data }) => [chave === 'faturas' ? chaveDaFatura(id, data) : id, semMetadados(data)])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  }

  const ativos = listar(COLECAO_ATIVOS);
  return { dados, ativos, posicoes };
};

/** Remontagem no formato da UI: cru + normalizarDados/normalizarAtivos (como o v1 faz ao ler). */
export const montarDados = (fonte) => {
  const cru = montarCru(fonte);
  return {
    dados: normalizarDados(cru.dados),
    ativos: normalizarAtivos(cru.ativos),
    cru,
    posicoes: cru.posicoes,
  };
};

/** Converte o resultado de calcularOperacoes(null, x) (só sets) na mesma entrada que os snapshots dão. */
export const fonteDosSets = (ops) => {
  const fonte = { geral: null, colecoes: {} };
  for (const op of ops) {
    if (op.tipo !== 'set') continue;
    if (op.colecao === 'config') {
      if (op.id === 'geral') fonte.geral = op.dados;
      continue;
    }
    (fonte.colecoes[op.colecao] ||= []).push({ id: op.id, data: op.dados });
  }
  return fonte;
};
