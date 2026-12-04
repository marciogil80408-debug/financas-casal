import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RODAPE_RADAR, montarViewModelRadar } from '../viewModel';
import RadarDoMes from '../../RadarDoMes';
import RadarB3Tab from '../../RadarB3Tab';

const ATIVOS = [
  { ticker: 'VGIR11', tipo: 'fiis', cotas: 43, pm: 8.7, preco: 7.95, teto: 9.65 },
  { ticker: 'MXRF11', tipo: 'fiis', cotas: 0, pm: 0, preco: 9.5, teto: 9.75 },
  { ticker: 'BBSE3', tipo: 'acoes', cotas: 10, pm: 30, preco: 41, teto: 40 },
];
const CLASSES = [
  { id: 'tesouro', percentualAtual: 40, metaPercentual: 35, valorAtual: 1500, ativa: true },
  { id: 'fiis', percentualAtual: 31, metaPercentual: 35, valorAtual: 1200, ativa: true },
  { id: 'acoes', percentualAtual: 29, metaPercentual: 30, valorAtual: 1100, ativa: true },
];
const DADOS = {
  radarConfig: { nomeEstrategia: 'A Cara da Riqueza', margemAbaixoDoTeto: 0.1 },
  radarMensal: [{
    mes: '2026-12',
    status: 'pendente_confirmacao',
    tickersDetectados: ['VGIR11', 'MXRF11', 'BBSE3', 'NOVO11'],
    ultimaExecucaoEm: '2026-12-03T12:05:00Z',
    avisos: ['1 ticker sem cotação'],
  }],
};
const opcoes = (extra = {}) => ({ ativos: ATIVOS, classesAlocacao: CLASSES, mes: '2026-12', ocultarSaldos: true, hojeISO: '2026-12-04', ...extra });

/** Todas as strings (recursivo) de um objeto. */
const strings = (valor) => (typeof valor === 'string' ? [valor]
  : Array.isArray(valor) ? valor.flatMap(strings)
    : valor && typeof valor === 'object' ? Object.values(valor).flatMap(strings) : []);

describe('montarViewModelRadar', () => {
  it('cabeçalho, status, última verificação e prioridade pela regra', () => {
    const vm = montarViewModelRadar(DADOS, opcoes());
    expect(vm.titulo).toBe('A Cara da Riqueza · dezembro de 2026');
    expect(vm.status).toEqual({ codigo: 'pendente_confirmacao', texto: 'Vídeo detectado, confirme os ativos' });
    expect(vm.ultimaVerificacao).toBe('Última verificação automática: 03/12 09:05');
    expect(vm.linhas.map((l) => [l.ticker, l.rotulo])).toEqual([
      ['VGIR11', 'abaixo_do_teto'], ['MXRF11', 'perto_do_teto'], ['BBSE3', 'acima_do_teto'], ['NOVO11', 'sem_teto'],
    ]);
    expect(vm.tickersParaLista).toEqual(['VGIR11']);
    expect(vm.resumoChecklist).toBe('Já tenho 2 · falta ter 2');
    expect(vm.alocacao.frase).toBe('Pela sua regra, o próximo aporte vai para FIIs');
    expect(vm.rodape).toBe(RODAPE_RADAR);
  });

  it('olho fechado: posição e total da classe viram R$ •••••; preço, teto, margem e % continuam', () => {
    const vm = montarViewModelRadar(DADOS, opcoes());
    for (const linha of vm.linhas) expect(linha.valorPosicao).not.toMatch(/R\$\s?\d/);
    for (const classe of vm.alocacao.linhas) expect(classe.total).not.toMatch(/R\$\s?\d/);
    const vgir = vm.linhas.find((l) => l.ticker === 'VGIR11');
    expect(vgir.valorPosicao).toBe('R$ •••••');
    expect(vgir.preco).toMatch(/R\$\s?7,95/);
    expect(vgir.teto).toMatch(/R\$\s?9,65/);
    expect(vgir.margem).toBe('17,6%');
    expect(vm.alocacao.linhas[1]).toMatchObject({ atual: '31,0%', meta: '35,0%', diferenca: '4 p.p. abaixo' });
  });

  it('olho aberto mostra a posição em reais', () => {
    const vm = montarViewModelRadar(DADOS, opcoes({ ocultarSaldos: false }));
    expect(vm.linhas.find((l) => l.ticker === 'VGIR11').valorPosicao).toMatch(/R\$\s?341,85/);
    expect(vm.linhas.find((l) => l.ticker === 'MXRF11').valorPosicao).toBe('—');
  });

  it('linguagem neutra: nenhuma string fala em compre, venda ou recomendação', () => {
    const vms = [montarViewModelRadar(DADOS, opcoes()), montarViewModelRadar({}, opcoes()), montarViewModelRadar(DADOS, opcoes({ ocultarSaldos: false, tickers: ['VGIR11'] }))];
    for (const texto of vms.flatMap(strings)) expect(texto).not.toMatch(/compre|venda|recomendad|recomendo|recomendamos|aporte agora/i);
    expect(RODAPE_RADAR).toBe('Ferramenta de organização baseada nas suas próprias regras. Não é recomendação de investimento.');
  });

  it('sem doc do mês: aguardando vídeo, sem última verificação e checklist vazio', () => {
    const vm = montarViewModelRadar({}, opcoes());
    expect(vm.status.texto).toBe('Aguardando vídeo');
    expect(vm.ultimaVerificacao).toBe('');
    expect(vm.linhas).toEqual([]);
    expect(vm.config.margemAbaixoDoTeto).toBe(0.1);
  });

  it('confirmado mostra a data e usa os tickers confirmados', () => {
    const dados = { radarMensal: [{ mes: '2026-12', status: 'confirmado', tickersDetectados: ['VGIR11', 'BBSE3'], confirmacao: { tickers: ['VGIR11'], confirmadoEm: '2026-12-04T02:30:00Z' } }] };
    const vm = montarViewModelRadar(dados, opcoes());
    expect(vm.status.texto).toBe('Confirmado em 03/12');
    expect(vm.linhas.map((l) => l.ticker)).toEqual(['VGIR11']);
  });
});

describe('renderização do card (sem navegador)', () => {
  it('RadarDoMes renderiza tabela, rodapé fixo e nenhum valor de posição com o olho fechado', () => {
    const html = renderToStaticMarkup(h(RadarDoMes, { dados: DADOS, ativos: ATIVOS, classesAlocacao: CLASSES, mes: '2026-12', ocultarSaldos: true }));
    expect(html).toContain('A Cara da Riqueza · dezembro de 2026');
    expect(html).toContain('Confirmar ativos do mês');
    expect(html).toContain('Levar para a Lista de Compras');
    expect(html).toContain('Definir teto');
    expect(html).toContain(RODAPE_RADAR);
    expect(html).toContain('overflow-x-auto');
    expect(html).not.toMatch(/341,85/);
  });

  it('RadarB3Tab continua renderizando o Radar antigo com o card no topo', () => {
    const html = renderToStaticMarkup(h(RadarB3Tab, {
      data: { ativosFiltrados: ATIVOS, ocultarSaldos: true, nivelAtual: 2, aporteDisponivel: 500, radarDoMes: { dados: DADOS, ativos: ATIVOS, classesAlocacao: CLASSES, mes: '2026-12' } },
      actions: { calcularOrdemEquilibrada: () => ({ lista: [], totalInvestido: 0, trocoRestante: 0 }) },
    }));
    expect(html.indexOf('radar-do-mes-titulo')).toBeLessThan(html.indexOf('Radar B3 Inteligente'));
    expect(html).toContain('Ordem Pronta do Dia');
    const semCard = renderToStaticMarkup(h(RadarB3Tab, { data: { ativosFiltrados: ATIVOS }, actions: {} }));
    expect(semCard).not.toContain('radar-do-mes-titulo');
    expect(semCard).toContain('Radar B3 Inteligente');
  });
});
