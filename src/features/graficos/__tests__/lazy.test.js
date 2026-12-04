// Gráficos sob demanda: cada wrapper de graficos/index.jsx só referencia o arquivo Recharts via
// lazy(() => import(...)) e, no primeiro render, mostra o esqueleto com a mesma altura do gráfico.
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, describe, expect, it } from 'vitest';
import * as graficos from '../index';
import { ALTURA_GRAFICO } from '../cores';

const FONTE_INDEX = readFileSync(new URL('../index.jsx', import.meta.url), 'utf8');

// Renderizar um wrapper dispara o import() real do gráfico (Recharts). Espera esses imports
// terminarem antes de encerrar o arquivo, para o worker não ser derrubado com import pendente.
afterAll(async () => {
  await Promise.all([
    import('../GraficoEvolucaoMensal'), import('../GraficoCategorias'), import('../GraficoPessoalEmpresa'),
    import('../GraficoUsoLimite'), import('../GraficoProjecaoParcelas'),
  ]);
}, 60000);

const NOVOS = {
  GraficoEvolucaoMensal: 'padrao',
  GraficoCategorias: 'padrao',
  GraficoPessoalEmpresa: 'barra',
  GraficoUsoLimite: 'padrao',
  GraficoProjecaoParcelas: 'padrao',
};

describe('graficos/index.jsx', () => {
  it('mantém os 3 gráficos do Investir exportados', () => {
    for (const nome of ['GraficoSimulacao', 'GraficoAlocacao', 'GraficoEvolucao']) {
      expect(typeof graficos[nome], nome).toBe('function');
    }
  });

  it('exporta os 5 gráficos do painel', () => {
    for (const nome of Object.keys(NOVOS)) expect(typeof graficos[nome], nome).toBe('function');
  });

  it('nenhum arquivo de gráfico é importado estaticamente (só via lazy)', () => {
    expect(FONTE_INDEX).not.toMatch(/import\s+\w+\s+from\s+['"]\.\/Grafico/);
    expect(FONTE_INDEX).not.toMatch(/from\s+['"]recharts['"]/);
    for (const nome of [...Object.keys(NOVOS), 'GraficoSimulacao', 'GraficoAlocacao', 'GraficoEvolucao']) {
      expect(FONTE_INDEX, nome).toContain(`lazy(() => import('./${nome}'))`);
    }
  });

  it.each(Object.entries(NOVOS))('%s renderiza primeiro o esqueleto com a altura fixa do gráfico', (nome, altura) => {
    const html = renderToString(h(graficos[nome], {}));
    expect(html).toContain('data-esqueleto="grafico"');
    expect(html).toContain(ALTURA_GRAFICO[altura].split(' ')[0]);
  });
});
