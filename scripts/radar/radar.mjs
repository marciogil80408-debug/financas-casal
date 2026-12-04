#!/usr/bin/env node
// Job do Radar mensal e das cotações (GitHub Actions). Uso:
//   node radar.mjs --tarefa=radar|cotacoes [--dry-run]
// Variáveis: FIREBASE_SERVICE_ACCOUNT (JSON), BRAPI_TOKEN, RADAR_HOUSEHOLDS (ids separados por vírgula),
//            RADAR_CANAL_DRYRUN (só no dry-run sem credencial).
// Logs: SOMENTE contagens e status (tratar sempre como repositório público). Nunca preço, cotas, saldo,
// e-mail, ticker da carteira, id de household ou conteúdo de documento.
import { pathToFileURL } from 'node:url';
import { ehDiaUtilSP, partesSP } from './lib/datas.mjs';
import { baixarFeed, videosDoMes } from './lib/feed.mjs';
import { extrairTickers } from './lib/tickers.mjs';
import { planejarCotacoesCarteira, planejarExecucaoRadar } from './lib/planejamento.mjs';
import { criarClienteBrapi, tetoDoJob } from './lib/brapi.mjs';
import { aplicarGravacoes, montarGravacaoRadar, montarGravacaoUsoBrapi, montarGravacoesCotacoes, resumirPlano } from './lib/gravacao.mjs';

/** Mesmo padrão do app (src/data/radarMensal.js, RADAR_CONFIG_PADRAO) — copiado, nunca importado. */
export const RADAR_CONFIG_PADRAO = Object.freeze({
  ativo: true,
  nomeEstrategia: 'A Cara da Riqueza',
  canalYoutubeId: '',
  usarFeedSemShorts: true,
  diasDeBusca: 7,
  margemAbaixoDoTeto: 0.10,
  limiteBrapiMes: 1000,
  reservaBrapiNavegador: 200,
});

export const lerArgumentos = (argv) => {
  const tarefa = (argv.find((arg) => arg.startsWith('--tarefa=')) || '').slice('--tarefa='.length);
  return { tarefa, dryRun: argv.includes('--dry-run') };
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Tarefa "radar": feed do YouTube nos dias 1..diasDeBusca; depois, só cotações dos tickers detectados (1x/dia). */
export const executarRadar = async ({ io, hid, agora, token, fetchFn = fetch, log = console.log }) => {
  const agoraISO = new Date(agora).toISOString();
  const mes = partesSP(agora).mesISO;
  const config = { ...RADAR_CONFIG_PADRAO, ...(await io.lerConfig(hid)) };
  const docAtual = await io.lerRadar(hid, mes);
  const plano = planejarExecucaoRadar({ config, docDoMes: docAtual, agora });
  log(`plano: ${plano.acao} (${plano.motivo})`);
  if (plano.acao === 'pular' || (plano.acao === 'nada' && plano.motivo === 'confirmado') || plano.motivo === 'sem_video_ja_registrado') return [];

  const brapi = criarClienteBrapi({ token, usoInicial: docAtual?.brapiUso?.requisicoes, teto: tetoDoJob(config), fetchFn });
  const comUso = () => (brapi.novas() > 0 ? brapi.uso() : undefined);
  const base = { mes, docAtual, agoraISO };

  if (plano.acao === 'nada') return [montarGravacaoRadar(base)];
  if (plano.acao === 'sem_video') return [montarGravacaoRadar({ ...base, status: 'sem_video', avisos: [] })];

  const cotarTodos = async (tickers) => {
    const cotacoes = {};
    let invalidos = 0;
    for (const ticker of tickers) {
      const r = await brapi.cotar(ticker);
      if (r.ok) cotacoes[ticker] = { preco: r.preco, variacao: r.variacao, atualizadoEm: agoraISO, fonte: 'brapi' };
      else if (r.motivo === 'invalido') invalidos += 1;
    }
    return { cotacoes, invalidos };
  };

  if (plano.acao === 'cotacoes') {
    const tickers = Array.isArray(docAtual?.tickersDetectados) ? docAtual.tickersDetectados : [];
    const { cotacoes } = await cotarTodos(tickers);
    log(`${plural(tickers.length, 'ticker detectado', 'tickers detectados')}, ${plural(Object.keys(cotacoes).length, 'cotação obtida', 'cotações obtidas')}, ${plural(brapi.novas(), 'requisição', 'requisições')} à Brapi`);
    return [montarGravacaoRadar({ ...base, cotacoes, brapiUsoTotal: comUso(), avisos: brapi.avisos() })];
  }

  // plano.acao === 'buscar'
  const feed = await baixarFeed({ canal: config.canalYoutubeId, usarFeedSemShorts: config.usarFeedSemShorts !== false, fetchFn });
  if (!feed.ok) {
    log(`feed indisponível após ${plural(feed.tentativas, 'tentativa', 'tentativas')}`);
    return [montarGravacaoRadar({ ...base, status: docAtual?.status || 'aguardando_video', avisos: ['feed do YouTube indisponível nesta verificação'] })];
  }
  const doMes = videosDoMes(feed.entradas, mes);
  const porVideo = doMes.map((video) => ({ video, tickers: extrairTickers(`${video.titulo}\n${video.descricao}`) }));
  const todos = [...new Set(porVideo.flatMap((item) => item.tickers))];
  log(`feed (${feed.fonte}): ${plural(feed.entradas.length, 'vídeo lido', 'vídeos lidos')}, ${doMes.length} do mês, ${plural(todos.length, 'ticker extraído', 'tickers extraídos')}`);
  if (!doMes.length) return [montarGravacaoRadar({ ...base, status: docAtual?.status || 'aguardando_video', avisos: [] })];

  if (!token) {
    log('sem BRAPI_TOKEN: tickers não validados (só no dry-run)');
    return [montarGravacaoRadar({ ...base, status: 'pendente_confirmacao', videos: doMes.map(({ videoId, titulo, publicadoEm, url }) => ({ videoId, titulo, publicadoEm, url, tickersDetectados: [] })), tickersDetectados: [], avisos: ['tickers não validados (sem token da Brapi)'] })];
  }
  const { cotacoes, invalidos } = await cotarTodos(todos);
  const validos = todos.filter((ticker) => cotacoes[ticker]);
  log(`${plural(validos.length, 'ticker válido', 'tickers válidos')}, ${invalidos} sem cotação, ${plural(brapi.novas(), 'requisição', 'requisições')} à Brapi`);
  const avisos = [...brapi.avisos()];
  if (invalidos) avisos.push(`${plural(invalidos, 'ticker citado sem cotação válida foi ignorado', 'tickers citados sem cotação válida foram ignorados')}`);
  return [montarGravacaoRadar({
    ...base,
    status: 'pendente_confirmacao',
    videos: porVideo.map(({ video, tickers }) => ({
      videoId: video.videoId, titulo: video.titulo, publicadoEm: video.publicadoEm, url: video.url,
      tickersDetectados: tickers.filter((ticker) => cotacoes[ticker]),
    })),
    tickersDetectados: validos,
    cotacoes,
    brapiUsoTotal: comUso(),
    avisos,
  })];
};

/** Tarefa "cotacoes": preços de fechamento da carteira (dias úteis) + "sem vídeo" depois da janela do radar. */
export const executarCotacoes = async ({ io, hid, agora, token, fetchFn = fetch, log = console.log }) => {
  if (!ehDiaUtilSP(agora)) {
    log('plano: nada (fim_de_semana)');
    return [];
  }
  const agoraISO = new Date(agora).toISOString();
  const mes = partesSP(agora).mesISO;
  const config = { ...RADAR_CONFIG_PADRAO, ...(await io.lerConfig(hid)) };
  const docAtual = await io.lerRadar(hid, mes);
  const ops = [];
  // O cron do radar só roda nos dias 1..7: o "sem vídeo" (dia 8+) é registrado aqui, uma única vez.
  const planoRadar = planejarExecucaoRadar({ config, docDoMes: docAtual, agora });
  if (planoRadar.acao === 'sem_video') ops.push(montarGravacaoRadar({ mes, docAtual, agoraISO, status: 'sem_video', avisos: [] }));

  const ativos = await io.lerAtivos(hid);
  const plano = planejarCotacoesCarteira({ ativos, agora });
  const brapi = criarClienteBrapi({ token, usoInicial: docAtual?.brapiUso?.requisicoes, teto: tetoDoJob(config), fetchFn });
  const cotacoes = {};
  for (const ticker of plano.consultar) {
    const r = await brapi.cotar(ticker);
    if (r.ok) cotacoes[ticker] = { preco: r.preco, variacao: r.variacao };
  }
  const opsPreco = montarGravacoesCotacoes({ ativos, cotacoes, agoraISO });
  log(`carteira: ${plural(plano.totalB3, 'ativo B3', 'ativos B3')}, ${plano.jaAtualizadosHoje} já atualizados hoje, ${plural(Object.keys(cotacoes).length, 'preço obtido', 'preços obtidos')}, ${plural(opsPreco.length, 'preço alterado', 'preços alterados')}, ${plural(brapi.novas(), 'requisição', 'requisições')} à Brapi`);
  if (brapi.avisos().length) log(`${plural(brapi.avisos().length, 'aviso', 'avisos')} da Brapi`);
  ops.push(...opsPreco);
  if (brapi.novas() > 0) {
    const radarOp = ops.find((op) => op.colecao === 'radar');
    if (radarOp) radarOp.dados.brapiUso = { requisicoes: brapi.uso() };
    else ops.push(montarGravacaoUsoBrapi({ mes, brapiUsoTotal: brapi.uso() }));
  }
  return ops;
};

/** Leitura/gravação no Firestore real (Admin SDK carregado só aqui, por import dinâmico). */
const criarIoFirestore = async (credencialJSON) => {
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
  initializeApp({ credential: cert(JSON.parse(credencialJSON)) });
  const db = getFirestore();
  const lerDoc = async (caminho) => {
    const snapshot = await db.doc(caminho).get();
    return snapshot.exists ? snapshot.data() : null;
  };
  return {
    lerConfig: async (hid) => (await lerDoc(`households/${hid}/config/geral`))?.radarConfig || {},
    lerRadar: (hid, mes) => lerDoc(`households/${hid}/radar/${mes}`),
    lerAtivos: async (hid) => (await db.collection(`households/${hid}/ativos`).get()).docs.map((item) => ({ id: item.id, data: item.data() })),
    aplicar: (hid, ops) => aplicarGravacoes({ db, hid, ops, FieldValue }),
  };
};

/** Dry-run sem credencial: canal de RADAR_CANAL_DRYRUN, sem radar/{mes} e sem carteira. Nunca grava. */
const criarIoDryRun = (canal) => ({
  lerConfig: async () => ({ ativo: true, canalYoutubeId: canal }),
  lerRadar: async () => null,
  lerAtivos: async () => [],
  aplicar: async () => 0,
});

export const principal = async ({ argv = process.argv.slice(2), env = process.env, agora = new Date(), log = console.log } = {}) => {
  const { tarefa, dryRun } = lerArgumentos(argv);
  if (!['radar', 'cotacoes'].includes(tarefa)) {
    log('uso: node radar.mjs --tarefa=radar|cotacoes [--dry-run]');
    return 2;
  }
  const credencial = env.FIREBASE_SERVICE_ACCOUNT || '';
  const token = env.BRAPI_TOKEN || '';
  if (!dryRun && (!credencial || !token)) {
    log('execução real exige FIREBASE_SERVICE_ACCOUNT e BRAPI_TOKEN; nada foi feito');
    return 1;
  }
  const semCredencial = dryRun && !credencial;
  const io = semCredencial ? criarIoDryRun(env.RADAR_CANAL_DRYRUN || '') : await criarIoFirestore(credencial);
  const households = semCredencial ? ['dry-run'] : String(env.RADAR_HOUSEHOLDS || '').split(',').map((hid) => hid.trim()).filter(Boolean);
  log(`tarefa ${tarefa}${dryRun ? ' (dry-run: nada será gravado)' : ''}${semCredencial ? ' sem credencial' : ''}, ${plural(households.length, 'household', 'households')}`);

  let falhas = 0;
  for (const [indice, hid] of households.entries()) {
    const prefixo = `[household ${indice + 1}/${households.length}]`;
    const logH = (texto) => log(`${prefixo} ${texto}`);
    try {
      const executar = tarefa === 'radar' ? executarRadar : executarCotacoes;
      const ops = await executar({ io, hid, agora, token, log: logH });
      for (const linha of resumirPlano(ops)) logH(`plano de gravação: ${linha}`);
      if (dryRun) logH(`${plural(ops.length, 'gravação planejada', 'gravações planejadas')}, nenhuma aplicada`);
      else logH(`${plural(await io.aplicar(hid, ops), 'gravação aplicada', 'gravações aplicadas')}`);
    } catch (erro) {
      falhas += 1;
      logH(`falhou (${erro?.code || erro?.name || 'erro'})`);
    }
  }
  return falhas ? 1 : 0;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await principal();
}
