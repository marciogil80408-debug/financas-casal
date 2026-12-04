// Teste de carga do painel (C4): ~2.000 compras abaixo de 50 ms, medido com performance.now().
// Roda sozinho, depois do resto da suíte (projeto "carga", groupOrder 1 no vite.config.js), para a
// medida não sofrer com os outros arquivos rodando em paralelo.
import { describe, expect, it } from 'vitest';
import { montarViewModelPainel } from '../calculos/viewModel';
import { HOJE, fixtureCarga } from '../calculos/__tests__/fixtures';

describe('desempenho do painel', () => {
  it('montarViewModelPainel com ~2.000 compras roda abaixo de 50 ms (melhor de 5, dados novos a cada vez)', () => {
    montarViewModelPainel(fixtureCarga('aquecimento'), { hojeISO: HOJE, periodo: 12 });
    // Cada medida usa um objeto novo: o cache por referência de `dados` não ajuda (pior caso real,
    // como logo depois de uma gravação). O melhor de 5 filtra pausas do agendador do sistema.
    const conjuntos = [1, 2, 3, 4, 5].map((n) => fixtureCarga(`medida-${n}`));
    expect(conjuntos[0].comprasCartao).toHaveLength(2000);
    const duracoes = conjuntos.map((dados) => {
      const inicio = performance.now();
      const vm = montarViewModelPainel(dados, { hojeISO: HOJE, periodo: 12 });
      const duracao = performance.now() - inicio;
      expect(vm.evolucao.pontos.length).toBeGreaterThan(0);
      return duracao;
    });
    console.info(`[carga] montarViewModelPainel, 2.000 compras: ${duracoes.map((d) => `${d.toFixed(1)} ms`).join(' · ')}`);
    expect(Math.min(...duracoes)).toBeLessThan(50);
  });
});
