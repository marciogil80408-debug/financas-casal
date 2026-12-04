import { describe, expect, it } from 'vitest';
import { normalizarDados } from '../normalizarDados';
import {
  RADAR_CONFIG_PADRAO,
  confirmarRadarDoMes,
  lerRadarConfig,
  normalizarRadarConfig,
  normalizarRadarMensal,
  salvarRadarConfig,
} from '../radarMensal';

describe('radarMensal / radarConfig (dados)', () => {
  it('normalizarDados só cria as chaves quando existem', () => {
    const sem = normalizarDados({ rendaMensal: 1 });
    expect('radarMensal' in sem).toBe(false);
    expect('radarConfig' in sem).toBe(false);
    const com = normalizarDados({ radarMensal: [], radarConfig: {} });
    expect(com.radarMensal).toEqual([]);
    expect(com.radarConfig).toEqual({});
  });

  it('normalizarRadarMensal descarta mês inválido, deduplica (último vence), ordena e preserva campos', () => {
    const lista = [{ mes: '2026-12', a: 1 }, { mes: '2026-13' }, null, { mes: '2026-11', videos: [] }, { mes: '2026-12', a: 2 }];
    expect(normalizarRadarMensal(lista)).toEqual([{ mes: '2026-11', videos: [] }, { mes: '2026-12', a: 2 }]);
    expect(normalizarRadarMensal(normalizarRadarMensal(lista))).toEqual(normalizarRadarMensal(lista));
  });

  it('normalizarRadarConfig não acrescenta padrão e saneia só o que existe; lerRadarConfig completa', () => {
    expect(normalizarRadarConfig({ canalYoutubeId: 'xyz', extra: 1 })).toEqual({ canalYoutubeId: '', extra: 1 });
    expect(normalizarRadarConfig({ margemAbaixoDoTeto: 'abc' })).toEqual({ margemAbaixoDoTeto: 0.1 });
    expect(lerRadarConfig({})).toEqual(RADAR_CONFIG_PADRAO);
    expect(lerRadarConfig({ radarConfig: { margemAbaixoDoTeto: 0.05 } }).margemAbaixoDoTeto).toBe(0.05);
  });

  it('salvarRadarConfig valida o canal (^UC[\\w-]{22}$) e a margem', () => {
    const dados = { rendaMensal: 1 };
    expect(salvarRadarConfig(dados, { canalYoutubeId: 'UC123' })).toEqual({ dados, erro: expect.stringMatching(/Canal inválido/) });
    expect(salvarRadarConfig(dados, { margemAbaixoDoTeto: 2 }).erro).toMatch(/Margem inválida/);
    const ok = salvarRadarConfig(dados, { canalYoutubeId: 'UC_x-yz0123456789abcdefg', margemAbaixoDoTeto: 0.12, ativo: false });
    expect(ok.erro).toBe('');
    expect(ok.dados.radarConfig).toMatchObject({ canalYoutubeId: 'UC_x-yz0123456789abcdefg', margemAbaixoDoTeto: 0.12, ativo: false, nomeEstrategia: 'A Cara da Riqueza' });
    expect(salvarRadarConfig(dados, { canalYoutubeId: '' }).erro).toBe('');
  });

  it('confirmarRadarDoMes valida tickers, preserva o doc do job e não mexe nos outros meses', () => {
    const dados = { radarMensal: [{ mes: '2026-11', status: 'confirmado' }, { mes: '2026-12', status: 'pendente_confirmacao', cotacoes: { A: 1 } }] };
    expect(confirmarRadarDoMes(dados, { mes: '2026-12', tickers: ['aapl34', ''] })).toBe(dados);
    expect(confirmarRadarDoMes(dados, { mes: 'dez', tickers: ['VGIR11'] })).toBe(dados);
    const novo = confirmarRadarDoMes(dados, { mes: '2026-12', tickers: ['vgir11', 'VGIR11', 'BBSE3'], confirmadoPor: 'm', confirmadoEm: '2026-12-04T00:00:00Z' });
    expect(novo.radarMensal[0]).toBe(dados.radarMensal[0]);
    expect(novo.radarMensal[1]).toEqual({ mes: '2026-12', status: 'confirmado', cotacoes: { A: 1 }, confirmacao: { tickers: ['VGIR11', 'BBSE3'], confirmadoPor: 'm', confirmadoEm: '2026-12-04T00:00:00Z', observacao: '' } });
  });
});
