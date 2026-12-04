// Etapa C do painel: renda real por mês, resumo compacto da Início, estados especiais,
// ação de salvar a renda e equivalência das otimizações. Sem jsdom: funções puras + renderToString.
// O teste de tempo (~2.000 compras < 50 ms) fica em desempenho.carga.test.js (roda sozinho, no fim).
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import ComoEstouTab from '../ComoEstouTab';
import ResumoComoEstou from '../ResumoComoEstou';
import useAcoesPainel from '../useAcoesPainel';
import { montarViewModelPainel, TEXTO_SEM_HISTORICO } from '../calculos/viewModel';
import { montarResumoInicio } from '../calculos/kpis';
import InicioTab from '../../inicio/InicioTab';
import ConfirmProvider from '../../../shared/components/ConfirmProvider';
import { normalizarDados } from '../../../data/normalizarDados';
import { alertasDeVencimento } from '../../../utils/fatura';
import { comprasRelevantesDoCartao, usoDeLimiteDoCartao, usoDeLimitePorCartao } from '../calculos/limites';
import { FIXTURE_RICA, FIXTURE_UMA_COMPRA, FIXTURE_VAZIA, HOJE, fixtureCarga } from '../calculos/__tests__/fixtures';

// Os wrappers lazy reais disparam import() do Recharts no meio do render (lento e não determinístico:
// o próximo render mostraria o gráfico ou o esqueleto conforme o import terminasse). Aqui eles viram
// stubs com o mesmo esqueleto; o comportamento lazy é testado em graficos/__tests__/lazy.test.js.
vi.mock('../../graficos', async () => {
  const { createElement } = await import('react');
  const { default: EsqueletoGrafico } = await import('../../graficos/EsqueletoGrafico');
  const stub = (altura) => function GraficoStub() { return createElement(EsqueletoGrafico, { altura }); };
  return {
    GraficoEvolucaoMensal: stub('padrao'),
    GraficoCategorias: stub('padrao'),
    GraficoPessoalEmpresa: stub('barra'),
    GraficoUsoLimite: stub('padrao'),
    GraficoProjecaoParcelas: stub('padrao'),
  };
});

const REGEX_REAL_COM_VALOR = /R\$(\s|&nbsp;| )?\d/;
const renderTab = (dados, extra = {}) => renderToString(h(ComoEstouTab, { dados, hojeISO: HOJE, ocultarSaldos: false, onAbrirAba: () => {}, ...extra }));

describe('renda real do mês', () => {
  it('a renda informada substitui a estimada só naquele mês', () => {
    const dados = { ...FIXTURE_RICA, rendasMensais: [{ mes: '2026-12', valor: 20000, atualizadoPor: 'a@x' }] };
    const dezembro = montarViewModelPainel(dados, { mes: '2026-12', hojeISO: HOJE });
    const novembro = montarViewModelPainel(dados, { mes: '2026-11', hojeISO: HOJE });
    expect(dezembro.kpis.taxaPoupanca.rendaEstimada).toBe(false);
    expect(dezembro.kpis.taxaPoupanca.rendaTexto).toBe('Renda deste mês: R$ 20.000,00 (informada)');
    expect(dezembro.kpis.taxaPoupanca.acaoRendaTexto).toBe('Corrigir renda real');
    expect(novembro.kpis.taxaPoupanca.rendaEstimada).toBe(true);
    expect(novembro.kpis.taxaPoupanca.rendaTexto).toBe('Renda deste mês: R$ 14.000,00 (estimada)');
    expect(novembro.kpis.taxaPoupanca.acaoRendaTexto).toBe('Informar renda real');
  });

  it('o KPI mostra o botão "Informar renda real" só quando há ação de salvar, e mascara a renda com o olho fechado', () => {
    const comAcao = renderTab(FIXTURE_RICA, { ocultarSaldos: true, onSalvarRendaMensal: () => true });
    expect(comAcao).toContain('Informar renda real');
    expect(comAcao).toContain('Renda deste mês: R$ ••••• (estimada)');
    expect(comAcao).not.toMatch(REGEX_REAL_COM_VALOR);
    expect(renderTab(FIXTURE_RICA)).not.toContain('Informar renda real');
  });

  it('salvarRendaMensal grava via setDados (1 transição pura) e recusa valor inválido sem chamar setDados', () => {
    const chamadas = [];
    const { salvarRendaMensal } = useAcoesPainel({ setDados: (fn) => chamadas.push(fn), usuario: { email: 'Joelia@Exemplo.com' } });
    expect(salvarRendaMensal({ mes: '2026-12', valor: 0 })).toBe(false);
    expect(salvarRendaMensal({ mes: 'dez', valor: 100 })).toBe(false);
    expect(chamadas).toHaveLength(0);
    expect(salvarRendaMensal({ mes: '2026-12', valor: 15200 })).toBe(true);
    expect(chamadas).toHaveLength(1);
    const depois = chamadas[0]({ rendaMensal: 14000 });
    expect(depois).toEqual({ rendaMensal: 14000, rendasMensais: [{ mes: '2026-12', valor: 15200, atualizadoPor: 'joelia@exemplo.com' }] });
  });
});

describe('resumo compacto na Início', () => {
  it('com o olho fechado não mostra nenhum valor em R$ (percentual e semáforo continuam)', () => {
    const resumo = montarResumoInicio(FIXTURE_RICA, { hojeISO: HOJE, ocultarSaldos: true });
    expect(resumo.sobra.valor).toBe('R$ •••••');
    expect(resumo.taxaPoupanca.valor).toMatch(/%$/);
    const html = renderToString(h(ResumoComoEstou, { dados: FIXTURE_RICA, hojeISO: HOJE, ocultarSaldos: true, onAbrirAba: () => {} }));
    expect(html).not.toMatch(REGEX_REAL_COM_VALOR);
    expect(html).toContain('Ver painel completo');
    expect(html).toContain(resumo.saude.texto);
  });

  it('aparece na InicioTab logo abaixo dos alertas, sem Recharts e sem valores com o olho fechado', () => {
    const dados = normalizarDados(FIXTURE_RICA);
    const html = renderToString(h(ConfirmProvider, null, h(InicioTab, {
      dados, gastoCasaTotal: 0, saldoBancoInter: 0, hojeISO: HOJE, alertasFatura: [], onAbrirPagamento: () => {}, onAbrirAba: () => {}, ocultarSaldos: true,
    })));
    const inicio = html.indexOf('data-resumo-como-estou');
    expect(inicio).toBeGreaterThan(-1);
    expect(inicio).toBeLessThan(html.indexOf('+ Novo Cofrinho'));
    const faixa = html.slice(inicio, html.indexOf('</section>', inicio));
    expect(faixa).not.toMatch(REGEX_REAL_COM_VALOR);
    expect(html).not.toContain('recharts');
    expect(html).not.toContain('data-esqueleto');
  });

  it('com o olho aberto mostra a sobra em reais', () => {
    const html = renderToString(h(ResumoComoEstou, { dados: FIXTURE_RICA, hojeISO: HOJE, ocultarSaldos: false }));
    expect(html).toMatch(REGEX_REAL_COM_VALOR);
    expect(html).not.toContain('Ver painel completo');
  });
});

describe('estados especiais', () => {
  it('menos de 2 meses de histórico: evolução e comparativo mostram o aviso, sem gráfico vazio', () => {
    // Uma compra só, na fatura que vence em 07/12 (mês de referência = dezembro, o mês aberto no painel).
    const umMes = { ...FIXTURE_UMA_COMPRA, comprasCartao: [{ ...FIXTURE_UMA_COMPRA.comprasCartao[0], dataISO: '2026-11-20', competenciaInicial: '2026-11' }] };
    const vm = montarViewModelPainel(umMes, { mes: '2026-12', hojeISO: HOJE });
    expect(vm.evolucao.suficiente).toBe(false);
    expect(vm.categorias.suficiente).toBe(false);
    expect(vm.categorias.itens).toHaveLength(1);
    const html = renderTab(umMes);
    expect(html.split(TEXTO_SEM_HISTORICO).length - 1).toBe(2);
    expect(html).toContain('data-estado-vazio');
    // Evolução não monta gráfico; categorias, pessoal x empresa, limite e parcelas seguem lazy.
    expect(html.match(/data-esqueleto="grafico"/g)).toHaveLength(4);
    expect(html).not.toContain('Mês escolhido');
  });

  it('nenhum cartão ativo: uso de limite e parcelas mostram o atalho "Cadastrar cartão"', () => {
    const semCartao = { ...FIXTURE_RICA, cartoes: FIXTURE_RICA.cartoes.map((c) => ({ ...c, ativo: false })) };
    const vm = montarViewModelPainel(semCartao, { hojeISO: HOJE });
    expect(vm.limites.semCartao).toBe(true);
    expect(vm.parcelas.semCartao).toBe(true);
    const html = renderTab(semCartao);
    expect(html.split('Cadastrar cartão').length - 1).toBe(2);
    expect(html).not.toContain('Ver por cartão');
    expect(html).not.toContain('Atenção (≥ 70%)');
  });

  it('dados vazios não quebram e não mostram gráfico de categorias vazio', () => {
    const html = renderTab(FIXTURE_VAZIA);
    expect(html).toContain('Sem gastos em');
    expect(html).toContain('Cadastrar cartão');
  });
});

describe('desempenho sem mudar o resultado', () => {
  // A ordem final de alertasDeVencimento é por urgência; o painel só conta alertas por cartão.
  const porCartao = (alertas) => [...alertas].sort((a, b) => String(a.cartaoId).localeCompare(String(b.cartaoId)) || a.competencia.localeCompare(b.competencia));

  it('otimizações dão exatamente o mesmo uso de limite e os mesmos alertas das funções originais', () => {
    for (const dados of [FIXTURE_RICA, fixtureCarga('equivalencia')]) {
      const faturas = dados.faturas || {};
      const ativos = dados.cartoes.filter((c) => c.ativo !== false);
      const esperado = ativos.map((c) => usoDeLimiteDoCartao({ cartao: c, compras: dados.comprasCartao, faturas, hojeISO: HOJE }));
      expect(usoDeLimitePorCartao({ dados: { ...dados }, hojeISO: HOJE })).toEqual(esperado);
      const otimizados = ativos.flatMap((c) => alertasDeVencimento({ cartoes: [c], compras: comprasRelevantesDoCartao(dados, c, HOJE), faturas, hojeISO: HOJE }));
      expect(porCartao(otimizados)).toEqual(porCartao(alertasDeVencimento({ cartoes: dados.cartoes, compras: dados.comprasCartao, faturas, hojeISO: HOJE })));
    }
  });
});
