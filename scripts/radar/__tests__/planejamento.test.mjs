import { describe, expect, it } from 'vitest';
import { planejarCotacoesCarteira, planejarExecucaoRadar } from '../lib/planejamento.mjs';
import { dataSP, ehDiaUtilSP, mesSP } from '../lib/datas.mjs';

const CONFIG = { ativo: true, canalYoutubeId: 'UCabcdefghijklmnopqrstuv', diasDeBusca: 7 };
// 12h UTC = 9h em São Paulo.
const dia = (d) => `2026-12-${String(d).padStart(2, '0')}T12:00:00Z`;
const COM_VIDEO = { mes: '2026-12', status: 'pendente_confirmacao', videos: [{ videoId: 'v' }], tickersDetectados: ['AAAA11'], cotacoes: { AAAA11: { atualizadoEm: '2026-12-02T12:00:00Z' } } };

describe('planejarExecucaoRadar', () => {
  it('status confirmado: nada a fazer', () => {
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: { status: 'confirmado', confirmacao: {} }, agora: dia(3) }))
      .toMatchObject({ acao: 'nada', motivo: 'confirmado', mes: '2026-12' });
  });

  it('vídeo já detectado: só cotações, no máximo 1x por dia', () => {
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: COM_VIDEO, agora: dia(3) }).acao).toBe('cotacoes');
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: COM_VIDEO, agora: dia(2) }))
      .toMatchObject({ acao: 'nada', motivo: 'cotacoes_ja_atualizadas_hoje' });
  });

  it('dia 8 sem vídeo: sem_video, uma única vez', () => {
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: null, agora: dia(8) }).acao).toBe('sem_video');
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: { status: 'sem_video' }, agora: dia(9) }))
      .toMatchObject({ acao: 'nada', motivo: 'sem_video_ja_registrado' });
  });

  it('dia 3 sem vídeo: buscar o feed', () => {
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: { status: 'aguardando_video', execucoes: 2 }, agora: dia(3) }).acao).toBe('buscar');
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: null, agora: dia(7) }).acao).toBe('buscar');
  });

  it('rerun no mesmo dia é idempotente (mesma decisão)', () => {
    const a = planejarExecucaoRadar({ config: CONFIG, docDoMes: COM_VIDEO, agora: '2026-12-03T12:00:00Z' });
    const b = planejarExecucaoRadar({ config: CONFIG, docDoMes: COM_VIDEO, agora: '2026-12-03T12:30:00Z' });
    expect(a).toEqual(b);
  });

  it('radarConfig inativo ou ausente: pular', () => {
    expect(planejarExecucaoRadar({ config: { ...CONFIG, ativo: false }, docDoMes: null, agora: dia(3) })).toMatchObject({ acao: 'pular', motivo: 'radar_inativo' });
    expect(planejarExecucaoRadar({ config: null, docDoMes: null, agora: dia(3) }).acao).toBe('pular');
  });

  it('canal ausente ou inválido: pular', () => {
    expect(planejarExecucaoRadar({ config: { ...CONFIG, canalYoutubeId: '' }, docDoMes: null, agora: dia(3) })).toMatchObject({ acao: 'pular', motivo: 'sem_canal' });
    expect(planejarExecucaoRadar({ config: { ...CONFIG, canalYoutubeId: 'UC123' }, docDoMes: null, agora: dia(3) }).motivo).toBe('sem_canal');
  });

  it('o mês e o dia são os de São Paulo (00h30 UTC do dia 1º ainda é o mês anterior)', () => {
    expect(planejarExecucaoRadar({ config: CONFIG, docDoMes: null, agora: '2027-01-01T00:30:00Z' })).toMatchObject({ mes: '2026-12', acao: 'sem_video' });
    expect(mesSP('2027-01-01T03:30:00Z')).toBe('2027-01');
  });
});

describe('planejarCotacoesCarteira e datas', () => {
  it('consulta só ativos da B3 sem preço de hoje (SP)', () => {
    const ativos = [
      { id: 'AAAA11', data: { tipo: 'fiis', precoAtualizadoEm: '2026-12-04T22:00:00Z' } },
      { id: 'BBBB3', data: { tipo: 'acoes', precoAtualizadoEm: '2026-12-03T22:00:00Z' } },
      { id: 'CCCC11', data: { tipo: 'exterior' } },
      { id: 'X', data: { tipo: 'cripto' } },
    ];
    expect(planejarCotacoesCarteira({ ativos, agora: '2026-12-04T23:00:00Z' })).toEqual({ consultar: ['BBBB3', 'CCCC11'], totalB3: 3, jaAtualizadosHoje: 1 });
  });

  it('dia útil e data em São Paulo', () => {
    expect(ehDiaUtilSP('2026-12-04T22:00:00Z')).toBe(true);
    expect(ehDiaUtilSP('2026-12-05T22:00:00Z')).toBe(false);
    expect(dataSP('2026-12-05T01:00:00Z')).toBe('2026-12-04');
    expect(dataSP('lixo')).toBe('');
  });
});
