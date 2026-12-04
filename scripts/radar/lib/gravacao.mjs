// Monta (puro) e aplica (impuro, Admin SDK injetado) as gravações do job.
//   radar/{mes}     -> set(..., { merge: true }) só com CAMPOS_JOB_RADAR (NUNCA confirmacao)
//   ativos/{ticker} -> update só de preco, variacao, precoAtualizadoEm, fontePreco (+ carimbo), só em doc existente
//                      e só quando o preço mudou
// O resumo do plano (para log) tem só caminhos genéricos, campos e contagens: nenhum valor.

export const CAMPOS_JOB_RADAR = ['mes', 'status', 'videos', 'tickersDetectados', 'cotacoes', 'execucoes', 'ultimaExecucaoEm', 'detectadoEm', 'brapiUso', 'avisos'];
export const CAMPOS_JOB_ATIVO = ['preco', 'variacao', 'precoAtualizadoEm', 'fontePreco'];
export const AUTOR_JOB = 'radar-job';

const soCampos = (objeto, campos) => Object.fromEntries(
  Object.entries(objeto).filter(([campo, valor]) => campos.includes(campo) && valor !== undefined)
);

/**
 * Gravação de radar/{mes}. Conta a execução (execucoes + 1, ultimaExecucaoEm) e mescla as cotações novas.
 * @param {{ mes: string, docAtual?: object | null, agoraISO: string, status?: string, videos?: object[],
 *   tickersDetectados?: string[], cotacoes?: Record<string, object>, avisos?: string[], brapiUsoTotal?: number }} entrada
 */
export const montarGravacaoRadar = ({ mes, docAtual = null, agoraISO, status, videos, tickersDetectados, cotacoes, avisos, brapiUsoTotal }) => {
  const temVideosNovos = Array.isArray(videos) && videos.length > 0;
  const dados = soCampos({
    mes,
    status,
    videos,
    tickersDetectados,
    cotacoes: cotacoes && Object.keys(cotacoes).length ? { ...(docAtual?.cotacoes || {}), ...cotacoes } : undefined,
    execucoes: (Math.trunc(Number(docAtual?.execucoes)) || 0) + 1,
    ultimaExecucaoEm: agoraISO,
    // Só na primeira detecção (o merge mantém o valor já gravado).
    detectadoEm: !docAtual?.detectadoEm && temVideosNovos ? agoraISO : undefined,
    brapiUso: Number.isFinite(brapiUsoTotal) ? { requisicoes: brapiUsoTotal } : undefined,
    avisos,
  }, CAMPOS_JOB_RADAR);
  return { tipo: 'set_merge', colecao: 'radar', id: mes, dados };
};

/** Só o contador da Brapi em radar/{mes} (usado pela tarefa de cotações, que não conta como execução do radar). */
export const montarGravacaoUsoBrapi = ({ mes, brapiUsoTotal }) => (
  { tipo: 'set_merge', colecao: 'radar', id: mes, dados: { mes, brapiUso: { requisicoes: brapiUsoTotal } } }
);

/**
 * Updates de preço em ativos/ já existentes; preço igual = nenhuma operação.
 * @param {{ ativos: Array<{ id: string, data: object }>, cotacoes: Record<string, { preco: number, variacao: number }>, agoraISO: string }} entrada
 */
export const montarGravacoesCotacoes = ({ ativos = [], cotacoes = {}, agoraISO }) => {
  const existentes = new Map(ativos.map(({ id, data }) => [id, data]));
  const ops = [];
  for (const [ticker, cotacao] of Object.entries(cotacoes)) {
    const atual = existentes.get(ticker);
    if (!atual || !(Number(cotacao?.preco) > 0)) continue;
    if (Number(atual.preco) === Number(cotacao.preco)) continue;
    ops.push({
      tipo: 'update',
      colecao: 'ativos',
      id: ticker,
      dados: soCampos({ preco: Number(cotacao.preco), variacao: Number(cotacao.variacao) || 0, precoAtualizadoEm: agoraISO, fontePreco: 'job' }, CAMPOS_JOB_ATIVO),
    });
  }
  return ops;
};

/** Linhas do plano para log: caminhos genéricos, campos e contagens (sem valores, sem tickers da carteira). */
export const resumirPlano = (ops) => {
  const linhas = [];
  const grupos = new Map();
  for (const op of ops) {
    const chave = `${op.tipo}|${op.colecao}|${Object.keys(op.dados).sort().join(',')}`;
    if (op.colecao === 'radar') {
      linhas.push(`${op.tipo === 'set_merge' ? 'set(merge)' : op.tipo} radar/${op.id} · campos: ${Object.keys(op.dados).sort().join(', ')}`);
      continue;
    }
    grupos.set(chave, (grupos.get(chave) || 0) + 1);
  }
  for (const [chave, quantidade] of grupos) {
    const [tipo, colecao, campos] = chave.split('|');
    linhas.push(`${tipo} ${colecao}/* em ${quantidade} doc(s) · campos: ${campos.split(',').join(', ')}`);
  }
  return linhas;
};

/**
 * Aplica as operações num writeBatch do Admin SDK (db e FieldValue injetados; nada de import aqui).
 * Cada doc recebe _atualizadoEm (serverTimestamp) e _atualizadoPor: 'radar-job'.
 */
export const aplicarGravacoes = async ({ db, hid, ops, FieldValue }) => {
  if (!ops.length) return 0;
  const batch = db.batch();
  const carimbo = { _atualizadoEm: FieldValue.serverTimestamp(), _atualizadoPor: AUTOR_JOB };
  for (const op of ops) {
    const ref = db.doc(`households/${hid}/${op.colecao}/${op.id}`);
    if (op.tipo === 'set_merge') batch.set(ref, { ...op.dados, ...carimbo }, { merge: true });
    else if (op.tipo === 'update') batch.update(ref, { ...op.dados, ...carimbo });
  }
  await batch.commit();
  return ops.length;
};
