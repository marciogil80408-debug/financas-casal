// Fumaça da aba "Como estou" (sem jsdom): renderiza no servidor e confere que o olho de
// privacidade esconde todo valor em reais e que as seções e esqueletos aparecem.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ComoEstouTab from '../ComoEstouTab';
import { FIXTURE_RICA, FIXTURE_VAZIA, HOJE } from '../calculos/__tests__/fixtures';

const render = (dados, ocultarSaldos) => renderToString(h(ComoEstouTab, { dados, hojeISO: HOJE, ocultarSaldos }));

describe('ComoEstouTab', () => {
  it('com o olho fechado não mostra nenhum valor em R$', () => {
    const html = render(FIXTURE_RICA, true);
    expect(html).not.toMatch(/R\$(\s|&nbsp;| )?\d/);
    expect(html).toContain('R$ •••••');
  });

  it('com o olho aberto mostra valores e as seções do painel', () => {
    const html = render(FIXTURE_RICA, false);
    expect(html).toMatch(/R\$(\s| )?\d/);
    for (const trecho of ['Taxa de poupança', 'Sobra para investir', 'Reserva pessoal', 'Saúde das faturas',
      'Evolução mensal de gastos', 'Gastos por categoria', 'Pessoal x Empresa', 'Uso de limite por cartão',
      'Parcelas comprometidas', 'Qualidade dos dados', 'Ver em tabela', 'não contam como gasto']) {
      expect(html, trecho).toContain(trecho);
    }
    expect(html.match(/data-esqueleto="grafico"/g)).toHaveLength(5);
  });

  it('renderiza sem dados nenhum', () => {
    expect(() => render(FIXTURE_VAZIA, false)).not.toThrow();
  });
});
