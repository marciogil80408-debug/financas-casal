// Modelo de dados v3 (households/{hid}/...) e mapeamento 1:1 a partir do v2 (tabela B3 da Fase 2).
// Puro: sem Firebase. Usado por planejarMigracao, calcularOperacoes e montarDados.
import { CAMPOS_RADAR_APP } from '../radarMensal';

/** Id fixo e determinístico da casa (o mesmo nos dois celulares). */
export const HID = 'casa-marcio-joelia';
export const NOME_CASA = 'Márcio & Joélia';
export const EMAILS_MEMBROS = ['marciogil80408@gmail.com', 'joeliasoares16@gmail.com'];
export const SCHEMA_V3 = 3;
export const DOC_LEGADO = 'financas_principais';
export const DOC_CONGELADO = 'congelado_pre_v3';
export const ORIGEM_LEGADO = `casal/${DOC_LEGADO}`;

/** Coleção e id do documento de configuração (escalares e chaves não mapeadas). */
export const COLECAO_CONFIG = 'config';
export const ID_GERAL = 'geral';
export const ID_CDI = 'cdi';
export const COLECAO_RENDIMENTOS_CDI = 'rendimentosCDI';

/**
 * Chaves de `dados` que viram subcoleção (um documento por item).
 * tipo 'lista' = array de itens com `id` (ordem guardada em _pos);
 * tipo 'mapa'  = objeto { chave: objeto } (id do doc = chave; faturas trocam '|' por '__').
 */
export const MAPEAMENTO = [
  { chave: 'cartoes', colecao: 'cards', tipo: 'lista' },
  { chave: 'comprasCartao', colecao: 'purchases', tipo: 'lista' },
  { chave: 'faturas', colecao: 'statements', tipo: 'mapa', guardaChave: true },
  { chave: 'movimentosDoceria', colecao: 'doceriaMovimentos', tipo: 'lista' },
  { chave: 'movimentosCartoes', colecao: 'legadoMovimentosCartoes', tipo: 'lista' },
  { chave: 'comprasParceladas', colecao: 'legadoParceladas', tipo: 'lista' },
  { chave: 'extratoRendas', colecao: 'extratoRendas', tipo: 'lista' },
  { chave: 'receitasSalvas', colecao: 'receitas', tipo: 'lista' },
  { chave: 'cofrinhosExtras', colecao: 'cofrinhos', tipo: 'lista' },
  { chave: 'criptos', colecao: 'criptos', tipo: 'lista' },
  { chave: 'contas', colecao: 'contas', tipo: 'mapa' },
  // Fase 4: radar/{AAAA-MM}. Doc compartilhado com o job (Admin SDK): o app só grava CAMPOS_RADAR_APP,
  // cria com set(merge) e nunca apaga; id = item.mes; ordem pelo id (sem _pos).
  {
    chave: 'radarMensal',
    colecao: 'radar',
    tipo: 'lista',
    campoId: 'mes',
    semPos: true,
    camposApp: CAMPOS_RADAR_APP,
    criarComMerge: true,
    semDelete: true,
  },
];
/** Linha do mapeamento por coleção (para as regras especiais de gravação). */
export const MAPEAMENTO_POR_COLECAO = Object.fromEntries(MAPEAMENTO.map((item) => [item.colecao, item]));
/** O estado `ativos` (array separado na UI) vira ativos/{ticker}. */
export const COLECAO_ATIVOS = 'ativos';
export const CHAVES_MAPEADAS = MAPEAMENTO.map((item) => item.chave);
export const COLECOES_V3 = [...MAPEAMENTO.map((item) => item.colecao), COLECAO_ATIVOS];

/** Metadados de sync: nunca chegam à UI. */
export const PREFIXO_META = '_';
export const CAMPO_POS = '_pos';
export const CAMPO_CHAVE = '_chave';
/** Em config/geral: quais chaves mapeadas existiam no v2 (lista vazia ≠ chave ausente para a normalização). */
export const CAMPO_PRESENTES = '_presentes';
export const LIMITE_DOC_BYTES = 500 * 1024;
export const LIMITE_LOTE = 400;

export const ehObjetoPlano = (valor) => (
  valor !== null && typeof valor === 'object' && !Array.isArray(valor) &&
  (Object.getPrototypeOf(valor) === Object.prototype || Object.getPrototypeOf(valor) === null)
);

/** Id de documento válido no Firestore (sem '/', não '.'/'..', não __x__, até 1500 bytes). */
export const idDocValido = (id) => (
  typeof id === 'string' && id.length > 0 && !id.includes('/') && id !== '.' && id !== '..' &&
  !/^__.*__$/.test(id) && new TextEncoder().encode(id).length <= 1500
);

export const idDocFatura = (chave) => String(chave).replaceAll('|', '__');

/** Remove os campos de metadado (prefixo _) do primeiro nível de um documento. */
export const semMetadados = (dados) => Object.fromEntries(
  Object.entries(dados || {}).filter(([campo]) => !campo.startsWith(PREFIXO_META))
);

/** Igualdade profunda: undefined conta como ausente; NaN igual a NaN. */
export const iguais = (a, b) => {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, indice) => iguais(item, b[indice]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const chave of chaves) {
      if (!iguais(a[chave], b[chave])) return false;
    }
    return true;
  }
  return false;
};

/** Lista os caminhos que diferem entre a e b (para relatório de verificação; sem valores). */
export const diferencas = (a, b, caminho = '', limite = 50, saida = []) => {
  if (saida.length >= limite || iguais(a, b)) return saida;
  const ambosObjetos = a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b);
  if (!ambosObjetos) {
    saida.push(caminho || '(raiz)');
    return saida;
  }
  if (Array.isArray(a) && a.length !== b.length) {
    saida.push(`${caminho || '(raiz)'} (tamanho ${a.length} x ${b.length})`);
    return saida;
  }
  const chaves = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  for (const chave of chaves) diferencas(a[chave], b[chave], caminho ? `${caminho}.${chave}` : chave, limite, saida);
  return saida;
};

/** JSON com chaves ordenadas (undefined some), para hash e tamanho estável. */
export const jsonEstavel = (valor) => JSON.stringify(valor, (_chave, atual) => (
  ehObjetoPlano(atual)
    ? Object.fromEntries(Object.keys(atual).sort().map((chave) => [chave, atual[chave]]))
    : atual
));

/** Hash determinístico de 53 bits (cyrb53) em hexadecimal. Não é criptográfico: serve para conferir a origem. */
export const hashTexto = (texto) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i += 1) {
    const ch = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
};

export const tamanhoBytes = (valor) => new TextEncoder().encode(jsonEstavel(valor) || '').length;
