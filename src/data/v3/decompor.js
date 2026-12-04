// Decompõe o estado da UI ({ dados, ativos } no formato v2) nos documentos v3, sem gravar nada.
// Nunca inventa id: item sem id, id repetido ou id inválido vira "problema" (a migração aborta e lista).
import {
  CAMPO_CHAVE,
  CAMPO_PRESENTES,
  COLECAO_ATIVOS,
  CHAVES_MAPEADAS,
  MAPEAMENTO,
  PREFIXO_META,
  ehObjetoPlano,
  idDocFatura,
  idDocValido,
} from './esquema';

const camposComPrefixoMeta = (objeto) => Object.keys(objeto).filter((campo) => campo.startsWith(PREFIXO_META));

/**
 * @returns {{
 *   geral: object, presentes: string[],
 *   colecoes: Record<string, { ordem: string[] | null, docs: Record<string, object> }>, // docs já no formato gravado (sem _pos)
 *   problemas: Array<{ colecao: string, tipo: string, id?: string, posicoes?: number[], campo?: string }>
 * }}
 */
export const decomporEstado = ({ dados, ativos }) => {
  const problemas = [];
  const fonte = ehObjetoPlano(dados) ? dados : {};
  const geral = {};
  const presentes = [];
  const colecoes = {};

  for (const [chave, valor] of Object.entries(fonte)) {
    if (CHAVES_MAPEADAS.includes(chave)) continue;
    if (valor === undefined) continue;
    if (chave.startsWith(PREFIXO_META)) {
      problemas.push({ colecao: 'config/geral', tipo: 'campo_reservado', campo: chave });
      continue;
    }
    geral[chave] = valor;
  }

  const decomporLista = (lista, colecao, idDe, rotuloId) => {
    const docs = {};
    const ordem = [];
    const vistos = new Map();
    lista.forEach((item, posicao) => {
      if (!ehObjetoPlano(item)) {
        problemas.push({ colecao, tipo: 'item_invalido', posicoes: [posicao] });
        return;
      }
      const bruto = idDe(item);
      if (bruto === undefined || bruto === null || bruto === '') {
        problemas.push({ colecao, tipo: `sem_${rotuloId}`, posicoes: [posicao] });
        return;
      }
      const id = String(bruto);
      if (!idDocValido(id)) {
        problemas.push({ colecao, tipo: `${rotuloId}_invalido`, id, posicoes: [posicao] });
        return;
      }
      if (vistos.has(id)) {
        vistos.get(id).push(posicao);
        return;
      }
      vistos.set(id, [posicao]);
      const reservados = camposComPrefixoMeta(item);
      if (reservados.length) problemas.push({ colecao, tipo: 'campo_reservado', id, campo: reservados.join(', ') });
      docs[id] = item;
      ordem.push(id);
    });
    for (const [id, posicoes] of vistos) {
      if (posicoes.length > 1) problemas.push({ colecao, tipo: `${rotuloId}_duplicado`, id, posicoes });
    }
    return { ordem, docs };
  };

  for (const { chave, colecao, tipo, campoId = 'id' } of MAPEAMENTO) {
    if (!(chave in fonte) || fonte[chave] === undefined) {
      colecoes[colecao] = { ordem: tipo === 'lista' ? [] : null, docs: {} };
      continue;
    }
    const valor = fonte[chave];
    if (tipo === 'lista') {
      if (!Array.isArray(valor)) {
        problemas.push({ colecao, tipo: 'tipo_invalido', campo: chave });
        colecoes[colecao] = { ordem: [], docs: {} };
        continue;
      }
      presentes.push(chave);
      colecoes[colecao] = decomporLista(valor, colecao, (item) => item[campoId], campoId);
      continue;
    }
    if (!ehObjetoPlano(valor)) {
      problemas.push({ colecao, tipo: 'tipo_invalido', campo: chave });
      colecoes[colecao] = { ordem: null, docs: {} };
      continue;
    }
    presentes.push(chave);
    const docs = {};
    for (const [chaveItem, item] of Object.entries(valor)) {
      const id = chave === 'faturas' ? idDocFatura(chaveItem) : chaveItem;
      if (!ehObjetoPlano(item)) {
        problemas.push({ colecao, tipo: 'item_invalido', id: chaveItem });
        continue;
      }
      if (!idDocValido(id)) {
        problemas.push({ colecao, tipo: 'id_invalido', id: chaveItem });
        continue;
      }
      if (docs[id]) {
        problemas.push({ colecao, tipo: 'id_duplicado', id: chaveItem });
        continue;
      }
      const reservados = camposComPrefixoMeta(item);
      if (reservados.length) problemas.push({ colecao, tipo: 'campo_reservado', id: chaveItem, campo: reservados.join(', ') });
      docs[id] = chave === 'faturas' ? { ...item, [CAMPO_CHAVE]: chaveItem } : item;
    }
    colecoes[colecao] = { ordem: null, docs };
  }

  if (Array.isArray(ativos)) {
    colecoes[COLECAO_ATIVOS] = decomporLista(ativos, COLECAO_ATIVOS, (ativo) => ativo.ticker, 'ticker');
  } else {
    problemas.push({ colecao: COLECAO_ATIVOS, tipo: 'tipo_invalido', campo: 'ativos' });
    colecoes[COLECAO_ATIVOS] = { ordem: [], docs: {} };
  }

  presentes.sort();
  return { geral, presentes, colecoes, problemas };
};

/** config/geral completo (escalares + lista de chaves mapeadas presentes). */
export const dadosGeral = ({ geral, presentes }) => ({ ...geral, [CAMPO_PRESENTES]: presentes });
