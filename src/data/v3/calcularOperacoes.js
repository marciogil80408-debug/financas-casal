// Diferença entre dois estados da UI ({ dados, ativos }) em operações de documento do v3. Pura.
//   item novo         -> set do doc (com _pos entre os vizinhos)
//   item alterado     -> update só dos campos que mudaram (caminho completo, ex.: metasAlocacao.fiis)
//   item removido     -> delete do doc (exceto coleções semDelete, como radar/)
//   radar/ (Fase 4)   -> só os campos do app (mes/status/confirmacao); doc novo = set com merge: true
//   reordenação       -> update de _pos
//   sem diferença     -> nenhuma operação
// `antes = null` gera só sets (é o plano da migração).
import { decomporEstado, dadosGeral } from './decompor';
import { calcularPosicoes } from './posicoes';
import {
  CAMPO_POS,
  COLECAO_CONFIG,
  COLECOES_V3,
  ID_GERAL,
  LIMITE_LOTE,
  MAPEAMENTO_POR_COLECAO,
  ehObjetoPlano,
  iguais,
} from './esquema';

/** Valor especial de `campos[].valor`: remover o campo (vira deleteField() na gravação). */
export const APAGAR = Symbol('apagar');

export class ErroDadosV3 extends Error {
  constructor(mensagem, problemas) {
    super(mensagem);
    this.name = 'ErroDadosV3';
    this.problemas = problemas;
  }
}

/** Remove `undefined` (inclusive aninhado), como o Firestore com ignoreUndefinedProperties. */
export const semIndefinidos = (valor) => {
  if (Array.isArray(valor)) return valor.map(semIndefinidos);
  if (ehObjetoPlano(valor)) {
    return Object.fromEntries(Object.entries(valor).filter(([, atual]) => atual !== undefined).map(([chave, atual]) => [chave, semIndefinidos(atual)]));
  }
  return valor;
};

/** Campos que mudaram de `a` para `b`, com o caminho completo. Objetos são comparados campo a campo. */
export const diferencaDeCampos = (a, b, prefixo = []) => {
  const saida = [];
  const chaves = [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].sort();
  for (const chave of chaves) {
    const antes = a?.[chave];
    const depois = b?.[chave];
    const caminho = [...prefixo, chave];
    if (depois === undefined) {
      if (antes !== undefined) saida.push({ caminho, valor: APAGAR });
      continue;
    }
    if (antes !== undefined && iguais(antes, depois)) continue;
    if (ehObjetoPlano(antes) && ehObjetoPlano(depois)) {
      saida.push(...diferencaDeCampos(antes, depois, caminho));
      continue;
    }
    saida.push({ caminho, valor: semIndefinidos(depois) });
  }
  return saida;
};

const mensagemProblemas = (problemas) => problemas
  .map((p) => `${p.colecao}: ${p.tipo}${p.id !== undefined ? ` (${p.id})` : ''}${p.campo ? ` [${p.campo}]` : ''}`)
  .join('; ');

/**
 * @param {{dados: object, ativos: any[]} | null} antes estado já gravado (cru, como montado do v3)
 * @param {{dados: object, ativos: any[]}} depois estado novo
 * @param {Record<string, Record<string, number>>} posicoes _pos atuais por coleção
 * @returns {{ ops: object[], posicoes: Record<string, Record<string, number>> }}
 */
export const calcularOperacoes = (antes, depois, posicoes = {}) => {
  const novo = decomporEstado(depois);
  if (novo.problemas.length) {
    throw new ErroDadosV3(`Dados com problema; nada foi gravado: ${mensagemProblemas(novo.problemas)}`, novo.problemas);
  }
  const velho = antes ? decomporEstado(antes) : null;
  const ops = [];
  const posicoesNovas = {};

  const geralNovo = dadosGeral(novo);
  if (!velho) {
    ops.push({ tipo: 'set', colecao: COLECAO_CONFIG, id: ID_GERAL, dados: semIndefinidos(geralNovo) });
  } else {
    const campos = diferencaDeCampos(dadosGeral(velho), geralNovo);
    if (campos.length) ops.push({ tipo: 'update', colecao: COLECAO_CONFIG, id: ID_GERAL, campos });
  }

  for (const colecao of COLECOES_V3) {
    const { ordem, docs } = novo.colecoes[colecao];
    const docsVelhos = velho ? velho.colecoes[colecao].docs : {};
    const regra = MAPEAMENTO_POR_COLECAO[colecao] || {};
    const ehLista = Array.isArray(ordem);
    const usaPos = ehLista && regra.semPos !== true;
    const ids = ehLista ? ordem : Object.keys(docs).sort();
    let pos = null;
    if (usaPos) {
      const atuais = Object.fromEntries(Object.entries(posicoes[colecao] || {}).filter(([id]) => id in docsVelhos));
      pos = calcularPosicoes(ordem, atuais);
      posicoesNovas[colecao] = pos;
    }
    // Coleção compartilhada com o job (radar/): o app só escreve os próprios campos.
    const soCamposDoApp = (dadosDoc) => (Array.isArray(regra.camposApp)
      ? Object.fromEntries(Object.entries(dadosDoc || {}).filter(([campo]) => regra.camposApp.includes(campo)))
      : dadosDoc);

    if (regra.semDelete !== true) {
      for (const id of Object.keys(docsVelhos).sort()) {
        if (!(id in docs)) ops.push({ tipo: 'delete', colecao, id });
      }
    }
    for (const id of ids) {
      const dadosNovos = soCamposDoApp(docs[id]);
      if (!(id in docsVelhos)) {
        const dados = semIndefinidos(usaPos ? { ...dadosNovos, [CAMPO_POS]: pos[id] } : dadosNovos);
        ops.push(regra.criarComMerge === true ? { tipo: 'set', colecao, id, dados, merge: true } : { tipo: 'set', colecao, id, dados });
        continue;
      }
      const campos = diferencaDeCampos(soCamposDoApp(docsVelhos[id]), dadosNovos);
      if (usaPos && posicoes[colecao]?.[id] !== pos[id]) campos.push({ caminho: [CAMPO_POS], valor: pos[id] });
      if (campos.length) ops.push({ tipo: 'update', colecao, id, campos });
    }
  }

  return { ops, posicoes: posicoesNovas };
};

/** Divide as operações em lotes de no máximo `tamanho` (writeBatch aceita 500; usamos 400). */
export const dividirEmLotes = (ops, tamanho = LIMITE_LOTE) => {
  const lotes = [];
  for (let i = 0; i < ops.length; i += tamanho) lotes.push(ops.slice(i, i + tamanho));
  return lotes;
};
