// radar/{AAAA-MM} no schema v3 (Fase 4): o app só grava mes/status/confirmacao, cria com set(merge),
// nunca apaga e nunca sobrescreve os campos gravados pelo job.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { calcularOperacoes } from '../calcularOperacoes';
import { fonteDosSets, montarCru, montarDados } from '../montarDados';
import { confirmarRadarDoMes } from '../../radarMensal';
import { normalizarAtivos } from '../../normalizarDados';
import { clonar, criarBancoMemoria, fixtureRica } from './auxiliares';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
});
afterAll(() => vi.useRealTimers());

const DOC_DO_JOB = {
  mes: '2026-12',
  status: 'pendente_confirmacao',
  videos: [{ videoId: 'v1', titulo: 'Carteira de dezembro', publicadoEm: '2026-12-02T15:00:00Z', url: 'https://youtu.be/v1', tickersDetectados: ['VGIR11', 'ABCD3'] }],
  tickersDetectados: ['VGIR11', 'ABCD3'],
  cotacoes: { VGIR11: { preco: 7.9, variacao: -0.2, atualizadoEm: '2026-12-02T21:00:00Z', fonte: 'brapi' } },
  execucoes: 2,
  ultimaExecucaoEm: '2026-12-03T12:01:00Z',
  detectadoEm: '2026-12-02T12:01:00Z',
  brapiUso: { requisicoes: 3 },
  avisos: [],
};
const CAMPOS_DO_JOB = ['videos', 'tickersDetectados', 'cotacoes', 'execucoes', 'ultimaExecucaoEm', 'detectadoEm', 'brapiUso', 'avisos'];
const CONFIRMACAO = { mes: '2026-12', tickers: ['VGIR11'], confirmadoPor: 'marcio@exemplo.com', confirmadoEm: '2026-12-04T15:00:00.000Z' };

/** Banco com o estado gravado pelo app + (opcional) o doc que o job gravou depois. */
const prepararBanco = (estado, docDoJob = null) => {
  const banco = criarBancoMemoria();
  banco.aplicar(calcularOperacoes(null, estado).ops);
  if (docDoJob) banco.docs.set(`radar/${docDoJob.mes}`, { ...clonar(docDoJob), _atualizadoPor: 'radar-job' });
  return banco;
};

describe('radarMensal no v3', () => {
  it('confirmar com o doc do job já presente gera 1 update só de status + confirmacao (nenhum campo do job)', () => {
    const banco = prepararBanco(fixtureRica(), DOC_DO_JOB);
    const base = montarCru(banco.fonte());
    expect(base.dados.radarMensal).toEqual([DOC_DO_JOB]);
    const depois = { dados: confirmarRadarDoMes(base.dados, CONFIRMACAO), ativos: base.ativos };
    const { ops } = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: 'update', colecao: 'radar', id: '2026-12' });
    const caminhos = ops[0].campos.map((c) => c.caminho[0]);
    expect([...new Set(caminhos)].sort()).toEqual(['confirmacao', 'status']);
    banco.aplicar(ops);
    const gravado = banco.docs.get('radar/2026-12');
    for (const campo of CAMPOS_DO_JOB) expect(gravado[campo]).toEqual(DOC_DO_JOB[campo]);
    expect(gravado).toMatchObject({ status: 'confirmado', confirmacao: { tickers: ['VGIR11'], confirmadoPor: 'marcio@exemplo.com' } });
  });

  it('doc do mês ainda inexistente vira set com merge: true só com mes/status/confirmacao (sem _pos)', () => {
    const banco = prepararBanco(fixtureRica());
    const base = montarCru(banco.fonte());
    const depois = { dados: confirmarRadarDoMes(base.dados, CONFIRMACAO), ativos: base.ativos };
    const { ops } = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes);
    const radar = ops.filter((op) => op.colecao === 'radar');
    expect(radar).toEqual([{
      tipo: 'set', colecao: 'radar', id: '2026-12', merge: true,
      dados: { mes: '2026-12', status: 'confirmado', confirmacao: { tickers: ['VGIR11'], confirmadoPor: 'marcio@exemplo.com', confirmadoEm: '2026-12-04T15:00:00.000Z', observacao: '' } },
    }]);
    // A única outra operação é registrar a chave nova em config/geral._presentes.
    expect(ops.filter((op) => op.colecao !== 'radar')).toEqual([
      { tipo: 'update', colecao: 'config', id: 'geral', campos: [{ caminho: ['_presentes'], valor: expect.arrayContaining(['radarMensal']) }] },
    ]);
  });

  it('o job grava entre o snapshot e o set do app: o merge preserva os campos do job', () => {
    const banco = prepararBanco(fixtureRica());
    const base = montarCru(banco.fonte());
    banco.docs.set('radar/2026-12', clonar(DOC_DO_JOB));
    const depois = { dados: confirmarRadarDoMes(base.dados, CONFIRMACAO), ativos: base.ativos };
    banco.aplicar(calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes).ops);
    const gravado = banco.docs.get('radar/2026-12');
    for (const campo of CAMPOS_DO_JOB) expect(gravado[campo]).toEqual(DOC_DO_JOB[campo]);
    expect(gravado.status).toBe('confirmado');
  });

  it('o app nunca grava campo do job nem apaga doc do radar, mesmo se o estado da UI mudar/remover', () => {
    const banco = prepararBanco(fixtureRica(), DOC_DO_JOB);
    const base = montarCru(banco.fonte());
    const adulterado = { ...base.dados, radarMensal: [{ ...DOC_DO_JOB, cotacoes: {}, avisos: ['x'], execucoes: 99 }] };
    expect(calcularOperacoes({ dados: base.dados, ativos: base.ativos }, { dados: adulterado, ativos: base.ativos }, base.posicoes).ops).toEqual([]);
    const semRadar = { ...base.dados };
    delete semRadar.radarMensal;
    const ops = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, { dados: semRadar, ativos: base.ativos }, base.posicoes).ops;
    expect(ops.filter((op) => op.colecao === 'radar')).toEqual([]);
  });

  it('round-trip montarDados com radarMensal e radarConfig preserva tudo, sem _pos no item', () => {
    const estado = fixtureRica();
    estado.dados.radarConfig = { ativo: true, canalYoutubeId: 'UCabcdefghijklmnopqrstuv', margemAbaixoDoTeto: 0.1 };
    const banco = prepararBanco(estado, DOC_DO_JOB);
    const { dados, posicoes } = montarDados(banco.fonte());
    expect(dados.radarMensal).toEqual([DOC_DO_JOB]);
    expect(dados.radarConfig).toEqual(estado.dados.radarConfig);
    expect(posicoes.radar).toBeUndefined();
  });

  it('dados antigos sem radarMensal/radarConfig: round-trip não inventa as chaves e não gera operação', () => {
    const estado = fixtureRica();
    const ops = calcularOperacoes(null, estado).ops;
    expect(ops.some((op) => op.colecao === 'radar')).toBe(false);
    const { dados, cru } = montarDados(fonteDosSets(ops));
    expect('radarMensal' in dados).toBe(false);
    expect('radarConfig' in dados).toBe(false);
    expect(calcularOperacoes({ dados: cru.dados, ativos: cru.ativos }, { dados: cru.dados, ativos: cru.ativos }, cru.posicoes).ops).toEqual([]);
  });

  it('normalizarAtivos preserva precoAtualizadoEm e fontePreco do job, sem gerar gravação de volta', () => {
    const estado = fixtureRica();
    const banco = prepararBanco(estado);
    const chave = 'ativos/VGIR11';
    banco.docs.set(chave, { ...banco.docs.get(chave), preco: 8.01, variacao: 0.3, precoAtualizadoEm: '2026-12-03T22:00:00.000Z', fontePreco: 'job', _atualizadoPor: 'radar-job' });
    const montado = montarDados(banco.fonte());
    const vgir = montado.ativos.find((a) => a.ticker === 'VGIR11');
    expect(vgir).toMatchObject({ preco: 8.01, precoAtualizadoEm: '2026-12-03T22:00:00.000Z', fontePreco: 'job' });
    expect(normalizarAtivos([vgir])[0]).toMatchObject({ precoAtualizadoEm: '2026-12-03T22:00:00.000Z', fontePreco: 'job' });
    const { ops } = calcularOperacoes({ dados: montado.cru.dados, ativos: montado.cru.ativos }, { dados: montado.cru.dados, ativos: montado.ativos }, montado.posicoes);
    expect(ops.filter((op) => op.colecao === 'ativos')).toEqual([]);
  });
});
