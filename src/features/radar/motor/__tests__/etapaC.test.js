// Fase 4, Etapa C: integração do job no app (preço de fechamento, regra de pular a busca automática,
// carimbo do navegador, uso da Brapi navegador + job, vídeos no card e linguagem neutra da aba Radar).
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { aplicarCotacoesNavegador, etiquetaPrecoFechamento, todosAtualizadosHojePeloJob } from '../precos';
import { montarViewModelRadar } from '../viewModel';
import { ROTULOS } from '../avaliacao';
import { formatarUsoBrapiDetalhado, podeBuscarAutomaticamente, usoTotalBrapi } from '../../../../utils/brapiCota';
import { usoJobBrapiDoMes } from '../../../../data/radarMensal';
import { normalizarAtivos, normalizarDados } from '../../../../data/normalizarDados';
import { calcularOperacoes } from '../../../../data/v3/calcularOperacoes';
import useCarteira from '../../../investir/useCarteira';
import ModalTokenBrapi from '../../ModalTokenBrapi';
import RadarB3Tab from '../../RadarB3Tab';
import RadarDoMes from '../../RadarDoMes';

const HOJE = '2026-12-04';
const JOB_HOJE = { fontePreco: 'job', precoAtualizadoEm: '2026-12-04T22:00:00.000Z' };
const ativo = (ticker, tipo, extra = {}) => ({ ticker, tipo, cotas: 1, pm: 1, preco: 10, teto: 12, ...extra });
const memoria = (inicial = {}) => {
  const dados = new Map(Object.entries(inicial));
  return { getItem: (k) => (dados.has(k) ? dados.get(k) : null), setItem: (k, v) => dados.set(k, String(v)) };
};

describe('regra de pular a busca automática do navegador', () => {
  it('todos os ativos da B3 com preço de hoje (SP) gravado pelo job: pula', () => {
    expect(todosAtualizadosHojePeloJob([ativo('AAAA11', 'fiis', JOB_HOJE), ativo('BBBB3', 'acoes', JOB_HOJE)], HOJE)).toBe(true);
  });

  it('um ativo desatualizado (ontem) ou fora do fuso: não pula', () => {
    const ontem = { fontePreco: 'job', precoAtualizadoEm: '2026-12-03T22:00:00.000Z' };
    expect(todosAtualizadosHojePeloJob([ativo('AAAA11', 'fiis', JOB_HOJE), ativo('BBBB3', 'acoes', ontem)], HOJE)).toBe(false);
    // 01h UTC do dia 05 ainda é dia 04 em São Paulo.
    expect(todosAtualizadosHojePeloJob([ativo('AAAA11', 'fiis', { fontePreco: 'job', precoAtualizadoEm: '2026-12-05T01:00:00Z' })], HOJE)).toBe(true);
  });

  it("fontePreco 'navegador' ou ausente: não pula; sem ativos da B3: não pula", () => {
    expect(todosAtualizadosHojePeloJob([ativo('AAAA11', 'fiis', { ...JOB_HOJE, fontePreco: 'navegador' })], HOJE)).toBe(false);
    expect(todosAtualizadosHojePeloJob([ativo('AAAA11', 'fiis', { precoAtualizadoEm: JOB_HOJE.precoAtualizadoEm })], HOJE)).toBe(false);
    expect(todosAtualizadosHojePeloJob([], HOJE)).toBe(false);
  });
});

describe('carimbo do navegador', () => {
  it("grava precoAtualizadoEm e fontePreco 'navegador' só nos ativos consultados com sucesso", () => {
    const ativos = [ativo('AAAA11', 'fiis', JOB_HOJE), ativo('BBBB3', 'acoes')];
    const agora = '2026-12-04T23:10:00.000Z';
    const r = aplicarCotacoesNavegador(ativos, { AAAA11: { preco: 10.5, variacao: 1.2 }, CCCC3: { preco: 1 } }, agora);
    expect(r[0]).toEqual({ ...ativos[0], preco: 10.5, variacao: 1.2, precoAtualizadoEm: agora, fontePreco: 'navegador' });
    expect(r[1]).toBe(ativos[1]);
  });

  it('no v3 vira update só de preço, variação, precoAtualizadoEm e fontePreco do ativo consultado', () => {
    const base = { dados: normalizarDados({}), ativos: normalizarAtivos([ativo('AAAA11', 'fiis'), ativo('BBBB3', 'acoes')]) };
    base.posicoes = calcularOperacoes(null, base).posicoes;
    const depois = aplicarCotacoesNavegador(base.ativos, { AAAA11: { preco: 10.5, variacao: 1 } }, '2026-12-04T23:10:00.000Z');
    const { ops } = calcularOperacoes({ dados: base.dados, ativos: base.ativos }, { dados: base.dados, ativos: depois }, base.posicoes);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: 'update', colecao: 'ativos', id: 'AAAA11' });
    expect(ops[0].campos.map((c) => c.caminho[0]).sort()).toEqual(['fontePreco', 'preco', 'precoAtualizadoEm', 'variacao']);
  });
});

describe('uso da Brapi: navegador + job', () => {
  it('soma, formata e lê o uso do job do radar do mês', () => {
    expect(usoTotalBrapi(120, 262)).toBe(382);
    expect(formatarUsoBrapiDetalhado(1200, 34)).toBe('navegador 1.200 + job 34 = 1.234 / 1.000');
    const dados = { radarMensal: [{ mes: '2026-12', brapiUso: { requisicoes: 262 } }] };
    expect(usoJobBrapiDoMes(dados, '2026-12')).toBe(262);
    expect(usoJobBrapiDoMes(dados, '2026-11')).toBe(0);
    expect(usoJobBrapiDoMes({}, '2026-12')).toBe(0);
  });

  it('a busca automática desliga a partir de 900 no TOTAL (navegador + job)', () => {
    const s = memoria({ 'brapi_uso_2026-12': '600' });
    expect(podeBuscarAutomaticamente(HOJE, s, 299)).toBe(true);
    expect(podeBuscarAutomaticamente(HOJE, s, 300)).toBe(false);
    expect(podeBuscarAutomaticamente(HOJE, memoria(), 900)).toBe(false);
  });

  it('o modal mostra "Uso este mês: navegador n + job m = total / 1.000" e o alerta a partir de 900', () => {
    const props = { salvarTokenBrapi: () => {}, setModalToken: () => {}, hoje: HOJE, tokenInput: '', setTokenInput: () => {} };
    const normal = renderToStaticMarkup(h(ModalTokenBrapi, { ...props, usoJob: 120 }));
    expect(normal).toContain('Uso este mês: <strong class="text-white">navegador 0 + job 120 = 120 / 1.000</strong>');
    expect(normal).not.toContain('Passou de 900');
    expect(renderToStaticMarkup(h(ModalTokenBrapi, { ...props, usoJob: 900 }))).toContain('Passou de 900');
  });
});

describe('card com dados do job', () => {
  const DOC = {
    mes: '2026-12',
    status: 'pendente_confirmacao',
    videos: [
      { videoId: 'abc123XYZ_-', titulo: 'Carteira de dezembro', publicadoEm: '2026-12-02T15:00:00Z', url: 'javascript:alert(1)', tickersDetectados: ['AAAA11'] },
      { videoId: '../../mal', titulo: 'Sem link' },
    ],
    tickersDetectados: ['AAAA11'],
    ultimaExecucaoEm: '2026-12-03T12:05:00Z',
    avisos: ['orçamento mensal do job atingido'],
  };

  it('view-model: vídeos com link seguro e data, tickers pré-marcados, última verificação e avisos', () => {
    const vm = montarViewModelRadar({ radarMensal: [DOC] }, { ativos: [ativo('AAAA11', 'fiis', JOB_HOJE)], mes: '2026-12' });
    expect(vm.videos).toEqual([
      { videoId: 'abc123XYZ_-', titulo: 'Carteira de dezembro', url: 'https://www.youtube.com/watch?v=abc123XYZ_-', data: '02/12', tickers: ['AAAA11'] },
      { videoId: '../../mal', titulo: 'Sem link', url: '', data: '', tickers: [] },
    ]);
    expect(vm.tickersIniciais).toEqual(['AAAA11']);
    expect(vm.ultimaVerificacao).toBe('Última verificação automática: 03/12 09:05');
    expect(vm.avisos).toEqual(['orçamento mensal do job atingido']);
    expect(vm.linhas[0].etiquetaPreco).toBe('preço de fechamento · 04/12');
  });

  it('status sem_video mostra "Sem vídeo até o dia 7"', () => {
    const vm = montarViewModelRadar({ radarMensal: [{ mes: '2026-12', status: 'sem_video', avisos: [] }] }, { mes: '2026-12' });
    expect(vm.status).toEqual({ codigo: 'sem_video', texto: 'Sem vídeo até o dia 7' });
  });

  it('card renderiza o link externo com rel="noopener noreferrer" e sem a url crua do documento', () => {
    const html = renderToStaticMarkup(h(RadarDoMes, { dados: { radarMensal: [DOC] }, ativos: [ativo('AAAA11', 'fiis')], classesAlocacao: [], mes: '2026-12', ocultarSaldos: true }));
    expect(html).toContain('href="https://www.youtube.com/watch?v=abc123XYZ_-" target="_blank" rel="noopener noreferrer"');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('orçamento mensal do job atingido');
    expect(html).toContain('Vídeos detectados');
  });
});

describe('etiqueta e linguagem neutra da aba Radar', () => {
  it('"preço de fechamento · dd/mm" em pt-BR só para preço do job', () => {
    expect(etiquetaPrecoFechamento({ fontePreco: 'job', precoAtualizadoEm: '2026-12-04T22:00:00.000Z' })).toBe('preço de fechamento · 04/12');
    expect(etiquetaPrecoFechamento({ fontePreco: 'job', precoAtualizadoEm: '2027-01-01T01:30:00.000Z' })).toBe('preço de fechamento · 31/12');
    expect(etiquetaPrecoFechamento({ fontePreco: 'navegador', precoAtualizadoEm: '2026-12-04T22:00:00.000Z' })).toBe('');
    expect(etiquetaPrecoFechamento({ fontePreco: 'job' })).toBe('');
  });

  it('aba Radar inteira (vereditos, botões, cabeçalho do card) sem linguagem de recomendação', () => {
    const dados = normalizarDados({ reservaPicPay: 12000, contas: { picpayMarcio121: { saldo: 12000 } } });
    const ativos = normalizarAtivos([
      ativo('AAAA11', 'fiis', { preco: 8, teto: 10, dyAnual: 12, ...JOB_HOJE }),
      ativo('BBBB11', 'fiis', { preco: 9.8, teto: 10 }),
      ativo('CCCC3', 'acoes', { preco: 11, teto: 10 }),
      ativo('DDDD3', 'acoes', { teto: 0 }),
    ]);
    let carteira = null;
    const Sonda = () => {
      carteira = useCarteira({ dados, ativos, aporteDoDia: null, filtroRadar: 'todos', aporteSimulador: 2000, prazoSimulador: 20, tipoMeta: 'rendaVitalicia', valorMeta: 10000 });
      return null;
    };
    renderToStaticMarkup(h(Sonda));
    const rotulos = Object.values(ROTULOS).map((r) => r.texto);
    for (const a of carteira.ativosAnalisados) expect(rotulos).toContain(a.veredito.label);
    expect(Object.fromEntries(carteira.ativosAnalisados.map((a) => [a.ticker, a.veredito.rotulo]))).toMatchObject({
      AAAA11: 'abaixo_do_teto', BBBB11: 'perto_do_teto', CCCC3: 'acima_do_teto', DDDD3: 'sem_teto',
    });
    const html = renderToStaticMarkup(h(RadarB3Tab, {
      data: { ativosFiltrados: carteira.ativosAnalisados, ocultarSaldos: false, nivelAtual: 4, aporteDisponivel: 500, radarDoMes: { dados, ativos, classesAlocacao: carteira.rebalanceamento.classes, mes: '2026-12' } },
      actions: { calcularOrdemEquilibrada: () => ({ lista: [], totalInvestido: 0, trocoRestante: 0 }) },
    }));
    expect(html).not.toMatch(/compra forte|preço justo|aguardar \(caro\)|\bcomprar\b|\bcompre\b|\bvenda\b|recomendad|recomendo|aporte agora/i);
    expect(html).toContain('Abaixo do seu teto');
    expect(html).toContain('Pôr na lista');
    expect(html).toContain('Registrar compras');
    expect(html).toContain('preço de fechamento · 04/12');
  });
});
