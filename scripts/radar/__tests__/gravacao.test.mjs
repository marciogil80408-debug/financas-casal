import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMPOS_JOB_ATIVO, CAMPOS_JOB_RADAR, aplicarGravacoes, montarGravacaoRadar, montarGravacoesCotacoes, resumirPlano } from '../lib/gravacao.mjs';
import { executarCotacoes, executarRadar, principal } from '../radar.mjs';

const AGORA = '2026-12-03T12:00:00.000Z';
const ATIVOS = [
  { id: 'AAAA11', data: { tipo: 'fiis', cotas: 43, pm: 8.7, preco: 7.95, teto: 9.65 } },
  { id: 'BBBB3', data: { tipo: 'acoes', cotas: 10, pm: 30, preco: 35.2, teto: 40 } },
];
const XML = readFileSync(new URL('./fixtures/feed-anonimizado.xml', import.meta.url), 'utf8');
const CANAL = 'UCabcdefghijklmnopqrstuv';
// Brapi falsa: AAAA11, BBBB3 e CCCC4 existem; o resto é inválido.
const PRECOS = { AAAA11: 8.12, BBBB3: 36.5, CCCC4: 12.34 };
const fetchFalso = async (url) => {
  if (url.includes('youtube.com')) return { ok: true, status: 200, text: async () => XML };
  const ticker = decodeURIComponent(url.split('/quote/')[1].split('?')[0]);
  return PRECOS[ticker]
    ? { ok: true, status: 200, json: async () => ({ results: [{ regularMarketPrice: PRECOS[ticker], regularMarketChangePercent: 0.1 }] }) }
    : { ok: false, status: 404, json: async () => ({}) };
};
const ioFalso = ({ config = { ativo: true, canalYoutubeId: CANAL }, radar = null, ativos = ATIVOS } = {}) => ({
  lerConfig: async () => config, lerRadar: async () => radar, lerAtivos: async () => ativos,
});

describe('gravação do job', () => {
  it('radar/{mes} é set com merge, nunca inclui confirmacao e conta a execução', () => {
    const op = montarGravacaoRadar({ mes: '2026-12', docAtual: { execucoes: 2, confirmacao: { tickers: ['X'] }, cotacoes: { A: { preco: 1 } } }, agoraISO: AGORA, status: 'pendente_confirmacao', cotacoes: { B: { preco: 2 } } });
    expect(op).toMatchObject({ tipo: 'set_merge', colecao: 'radar', id: '2026-12' });
    expect(op.dados).not.toHaveProperty('confirmacao');
    expect(Object.keys(op.dados).every((campo) => CAMPOS_JOB_RADAR.includes(campo))).toBe(true);
    expect(op.dados).toMatchObject({ execucoes: 3, ultimaExecucaoEm: AGORA, cotacoes: { A: { preco: 1 }, B: { preco: 2 } } });
  });

  it('cotações: só update em ativo existente e só nos campos da seção 2.3', () => {
    const ops = montarGravacoesCotacoes({ ativos: ATIVOS, cotacoes: { AAAA11: { preco: 8.12, variacao: 0.3 }, ZZZZ11: { preco: 5, variacao: 0 } }, agoraISO: AGORA });
    expect(ops).toEqual([{ tipo: 'update', colecao: 'ativos', id: 'AAAA11', dados: { preco: 8.12, variacao: 0.3, precoAtualizadoEm: AGORA, fontePreco: 'job' } }]);
    expect(Object.keys(ops[0].dados).sort()).toEqual([...CAMPOS_JOB_ATIVO].sort());
  });

  it('preço igual: nenhuma operação', () => {
    expect(montarGravacoesCotacoes({ ativos: ATIVOS, cotacoes: { AAAA11: { preco: 7.95, variacao: 0 } }, agoraISO: AGORA })).toEqual([]);
  });

  it('o resumo do plano (log) não tem número com cara de dinheiro nem ticker da carteira', () => {
    const ops = [
      montarGravacaoRadar({ mes: '2026-12', agoraISO: AGORA, cotacoes: { AAAA11: { preco: 8.12 } }, brapiUsoTotal: 18 }),
      ...montarGravacoesCotacoes({ ativos: ATIVOS, cotacoes: { AAAA11: { preco: 8.12, variacao: 0.3 }, BBBB3: { preco: 36.5, variacao: 1 } }, agoraISO: AGORA }),
    ];
    const texto = resumirPlano(ops).join('\n');
    expect(texto).not.toMatch(/\d+[.,]\d{2}\b|R\$/);
    expect(texto).not.toMatch(/AAAA11|BBBB3/);
    expect(texto).toContain('update ativos/* em 2 doc(s)');
  });

  it('aplicarGravacoes usa set(merge) no radar, update nos ativos e carimbo radar-job', async () => {
    const chamadas = [];
    const db = {
      doc: (caminho) => ({ caminho }),
      batch: () => ({
        set: (ref, dados, opcoes) => chamadas.push(['set', ref.caminho, dados, opcoes]),
        update: (ref, dados) => chamadas.push(['update', ref.caminho, dados]),
        commit: async () => {},
      }),
    };
    const ops = [montarGravacaoRadar({ mes: '2026-12', agoraISO: AGORA }), ...montarGravacoesCotacoes({ ativos: ATIVOS, cotacoes: { BBBB3: { preco: 36.5, variacao: 1 } }, agoraISO: AGORA })];
    expect(await aplicarGravacoes({ db, hid: 'h1', ops, FieldValue: { serverTimestamp: () => 'TS' } })).toBe(2);
    expect(chamadas[0]).toEqual(['set', 'households/h1/radar/2026-12', expect.objectContaining({ _atualizadoEm: 'TS', _atualizadoPor: 'radar-job' }), { merge: true }]);
    expect(chamadas[1][0]).toBe('update');
    expect(chamadas[1][1]).toBe('households/h1/ativos/BBBB3');
  });
});

describe('fluxo das tarefas (io e rede falsos)', () => {
  it('radar no dia 3: lê o feed, valida tickers na Brapi e grava pendente_confirmacao', async () => {
    const logs = [];
    const [op] = await executarRadar({ io: ioFalso(), hid: 'h1', agora: new Date(AGORA), token: 't', fetchFn: fetchFalso, log: (l) => logs.push(l) });
    expect(op.dados).toMatchObject({ status: 'pendente_confirmacao', tickersDetectados: ['AAAA11', 'BBBB3', 'CCCC4'], execucoes: 1, brapiUso: { requisicoes: 3 } });
    expect(op.dados.videos).toEqual([expect.objectContaining({ videoId: 'vid000003', tickersDetectados: ['AAAA11', 'BBBB3', 'CCCC4'] })]);
    expect(op.dados).not.toHaveProperty('confirmacao');
    expect(logs.join('\n')).not.toMatch(/\d+[.,]\d{2}\b|R\$|AAAA11/);
  });

  it('rerun no mesmo dia com o vídeo já gravado só conta a execução', async () => {
    const [primeira] = await executarRadar({ io: ioFalso(), hid: 'h1', agora: new Date(AGORA), token: 't', fetchFn: fetchFalso, log: () => {} });
    const [segunda] = await executarRadar({ io: ioFalso({ radar: primeira.dados }), hid: 'h1', agora: new Date('2026-12-03T13:00:00Z'), token: 't', fetchFn: fetchFalso, log: () => {} });
    expect(Object.keys(segunda.dados).sort()).toEqual(['execucoes', 'mes', 'ultimaExecucaoEm']);
    expect(segunda.dados.execucoes).toBe(2);
  });

  it('cotações no dia 8 sem vídeo registram sem_video e atualizam só preços alterados', async () => {
    const ops = await executarCotacoes({ io: ioFalso(), hid: 'h1', agora: new Date('2026-12-08T22:00:00Z'), token: 't', fetchFn: fetchFalso, log: () => {} });
    expect(ops[0]).toMatchObject({ colecao: 'radar', dados: { status: 'sem_video', brapiUso: { requisicoes: 2 } } });
    expect(ops.slice(1).map((op) => op.id)).toEqual(['AAAA11', 'BBBB3']);
  });

  it('dry-run sem credencial roda sem firebase-admin e não grava; execução real sem segredo não faz nada', async () => {
    const logs = [];
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = fetchFalso;
    try {
      const codigo = await principal({ argv: ['--tarefa=radar', '--dry-run'], env: { RADAR_CANAL_DRYRUN: CANAL }, agora: new Date(AGORA), log: (l) => logs.push(l) });
      expect(codigo).toBe(0);
    } finally {
      globalThis.fetch = fetchOriginal;
    }
    expect(logs.join('\n')).toContain('nenhuma aplicada');
    expect(await principal({ argv: ['--tarefa=radar'], env: {}, log: () => {} })).toBe(1);
    expect(await principal({ argv: ['--tarefa=outra'], env: {}, log: () => {} })).toBe(2);
  });
});
