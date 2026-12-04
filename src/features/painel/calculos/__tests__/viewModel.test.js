import { describe, expect, it } from 'vitest';
import { MASCARA_VALOR, montarViewModelPainel } from '../viewModel';
import { FIXTURE_RICA, FIXTURE_VAZIA, HOJE } from './fixtures';

const REGEX_VALOR = /R\$\s?\d/;

/** Todas as strings de um objeto (KPIs, eixos, tooltips, aria-label, tabelas…), mais a saída dos formatadores. */
const todasAsStrings = (vm) => {
  const saida = [];
  const visitar = (valor) => {
    if (typeof valor === 'string') saida.push(valor);
    else if (Array.isArray(valor)) valor.forEach(visitar);
    else if (valor && typeof valor === 'object') Object.values(valor).forEach(visitar);
  };
  visitar(vm);
  for (const numero of [0, 0.5, 12.34, 1234.56, 98765.4]) {
    saida.push(vm.formatar.eixo(numero), vm.formatar.tooltip(numero));
  }
  return saida;
};

const opcoesBase = { mes: '2026-12', hojeISO: HOJE, periodo: 12 };
const dadosCompletos = { ...FIXTURE_RICA, rendasMensais: [{ mes: '2026-11', valor: 500 }] };

describe('montarViewModelPainel — privacidade e formatação', () => {
  it('olho fechado: nenhuma string (KPIs, eixos, tooltips, aria-label, tabelas) mostra valor em reais', () => {
    for (const mes of ['2026-11', '2026-12']) {
      const vm = montarViewModelPainel(dadosCompletos, { ...opcoesBase, mes, ocultarSaldos: true });
      const vazamentos = todasAsStrings(vm).filter((texto) => REGEX_VALOR.test(texto));
      expect(vazamentos).toEqual([]);
      expect(vm.kpis.sobra.aindaCabeTexto).toContain(MASCARA_VALOR);
      expect(vm.limites.tabela.linhas.flat()).toContain(MASCARA_VALOR);
    }
  });

  it('olho aberto: valores formatados em pt-BR', () => {
    const vm = montarViewModelPainel(dadosCompletos, { ...opcoesBase, ocultarSaldos: false });
    expect(vm.kpis.sobra.valor).toBe('R$ 13.071,20');
    expect(vm.kpis.taxaPoupanca.rendaTexto).toBe('Renda deste mês: R$ 14.000,00 (estimada)');
    expect(vm.pessoalEmpresa.fluxo.doceria.saldo).toBe('R$ 1.536,27');
    expect(vm.formatar.eixo(1234.56)).toBe('R$ 1,2 mil');
    expect(vm.formatar.eixo(850)).toBe('R$ 850');
    expect(vm.formatar.tooltip(1234.56)).toBe('R$ 1.234,56');
    expect(todasAsStrings(vm).some((texto) => REGEX_VALOR.test(texto))).toBe(true);
  });

  it('percentuais continuam visíveis nos dois modos', () => {
    const aberto = montarViewModelPainel(dadosCompletos, { ...opcoesBase, ocultarSaldos: false });
    const fechado = montarViewModelPainel(dadosCompletos, { ...opcoesBase, ocultarSaldos: true });
    expect(fechado.kpis.taxaPoupanca.valor).toBe(aberto.kpis.taxaPoupanca.valor);
    expect(fechado.kpis.taxaPoupanca.valor).toMatch(/^\d+,\d%$/);
    expect(fechado.categorias.itens.map((item) => item.percentualTexto)).toEqual(aberto.categorias.itens.map((item) => item.percentualTexto));
    expect(fechado.limites.itens.map((item) => item.percentualTexto)).toEqual(aberto.limites.itens.map((item) => item.percentualTexto));
    expect(fechado.kpis.reserva.percentualTexto).toBe(aberto.kpis.reserva.percentualTexto);
  });

  it('sobra negativa vira "Faltaram R$ X"; renda 0 mostra "—"; mês em andamento marcado', () => {
    const negativo = montarViewModelPainel(dadosCompletos, { ...opcoesBase, mes: '2026-11', ocultarSaldos: false });
    expect(negativo.kpis.sobra).toMatchObject({ negativa: true });
    expect(negativo.kpis.sobra.valor).toMatch(/^Faltaram R\$ \d/);
    const vazio = montarViewModelPainel(FIXTURE_VAZIA, { ...opcoesBase, ocultarSaldos: false });
    expect(vazio.kpis.taxaPoupanca.valor).toBe('—');
    expect(vazio.kpis.saude.texto).toBe('Nenhum cartão ativo');
    expect(vazio.qualidade.historicoTexto).toBe('Ainda não há gastos registrados');
    const atual = montarViewModelPainel(dadosCompletos, opcoesBase);
    expect(atual.emAndamentoTexto).toBe('mês em andamento');
    expect(atual.evolucao.pontos.find((ponto) => ponto.mes === '2026-12').tooltip).toContain('(em andamento)');
    expect(atual.evolucao.pontos.filter((ponto) => ponto.futuro).map((ponto) => ponto.mes)).toEqual(['2027-01', '2027-02']);
  });

  it('qualidade dos dados: histórico desde o 1º mês e avisos de legado', () => {
    const vm = montarViewModelPainel(dadosCompletos, opcoesBase);
    expect(vm.qualidade.historicoTexto).toBe('Histórico desde julho de 2026');
    expect(vm.qualidade.avisos).toEqual(expect.arrayContaining([
      '1 lançamento antigo sem categoria (contados em "Outros")',
      '1 cartão com "Saldo anterior (sem detalhe)" da Fase 1',
    ]));
  });
});
