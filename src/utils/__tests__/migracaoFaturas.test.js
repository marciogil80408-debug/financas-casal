import { describe, expect, it } from 'vitest';
import { migrarDadosV2 } from '../migracaoFaturas';
import { resumoDaFatura } from '../fatura';

const HOJE = '2026-12-03';
const base = () => ({
  cartoes: [
    { id: 1, nome: 'Inter Márcio', funcao: 'Casa & Família', diaFechamento: 28, diaVencimento: 7, gasto: 500, gastoComprasNovasMes: 200, ativo: true },
    { id: 4, nome: 'Cartão 4 • Joélia', funcao: 'Exclusivo JM Docinhos', diaFechamento: 28, diaVencimento: 7, gasto: 150, gastoComprasNovasMes: 0, ativo: true },
    { id: 9, nome: 'Excluído', diaFechamento: 1, diaVencimento: 10, gasto: 80, gastoComprasNovasMes: 0, ativo: false },
  ],
  comprasCartao: [
    { id: 10, cartaoId: 1, tipo: 'parcelada', valorParcela: 100, parcelaAtual: 4, totalParcelas: 10, dataISO: '2026-09-10', centroCusto: 'Casa' },
    { id: 11, cartaoId: 1, tipo: 'avista', valorParcela: 100, parcelaAtual: 1, totalParcelas: 1, dataISO: '2026-12-01', centroCusto: 'Casa' },
  ],
});

describe('migrarDadosV2', () => {
  it('compra parcelada legada 4/10 recebe a competência correta sem perder campos', () => {
    const { dados, mudou } = migrarDadosV2(base(), HOJE);
    expect(mudou).toBe(true);
    const parcelada = dados.comprasCartao.find((c) => c.id === 10);
    expect(parcelada.competenciaInicial).toBe('2026-09');
    expect(parcelada.parcelaAtual).toBe(4);
    expect(parcelada.dataISO).toBe('2026-09-10');
    expect(dados.comprasCartao.find((c) => c.id === 11).competenciaInicial).toBe('2026-12');
  });

  it('define versaoSchema, faturas e rev quando ausentes', () => {
    const { dados } = migrarDadosV2(base(), HOJE);
    expect(dados.versaoSchema).toBe(2);
    expect(dados.faturas).toEqual({});
    expect(dados.rev).toBe(0);
    expect(migrarDadosV2({ ...base(), rev: '7' }, HOJE).dados.rev).toBe(7);
  });

  it('rodar 2x: segunda execução mudou=false e saída idêntica', () => {
    const primeira = migrarDadosV2(base(), HOJE).dados;
    const copia = structuredClone(primeira);
    const segunda = migrarDadosV2(primeira, HOJE);
    expect(segunda.mudou).toBe(false);
    expect(segunda.dados).toBe(primeira);
    expect(segunda.dados).toEqual(copia);
    // Mesmo num dia diferente, nada muda depois de migrado.
    expect(migrarDadosV2(primeira, '2027-03-15').mudou).toBe(false);
  });

  it('saldo legado vira 1 compra e não é contado em dobro', () => {
    const dados = migrarDadosV2(migrarDadosV2(base(), HOJE).dados, HOJE).dados;
    const legados = dados.comprasCartao.filter((c) => c.origem === 'legado');
    expect(legados.map((c) => c.id)).toEqual(['legado-1', 'legado-4']);
    expect(legados[0]).toMatchObject({ valorParcela: 300, tipo: 'avista', competenciaInicial: '2026-12', centroCusto: 'Casa', categoria: 'Outros', dataISO: HOJE, descricao: 'Saldo anterior (antes da Fase 1)' });
    expect(dados.cartoes.find((c) => c.id === 1).legadoMigrado).toBe(true);
    // Competência 2026-12 ("fatura de janeiro") do cartão 1: parcela 4/10 (100) + à vista (100) + legado (300)
    const r = resumoDaFatura({ cartao: dados.cartoes[0], competencia: '2026-12', compras: dados.comprasCartao, faturaDoc: null, hojeISO: HOJE });
    expect(r.totalCentavos).toBe(50000);
  });

  it('saldo legado de cartão JM fica como JM Docinhos; cartão inativo é ignorado', () => {
    const { dados } = migrarDadosV2(base(), HOJE);
    expect(dados.comprasCartao.find((c) => c.id === 'legado-4').centroCusto).toBe('JM Docinhos');
    expect(dados.comprasCartao.some((c) => c.id === 'legado-9')).toBe(false);
    expect(dados.cartoes.find((c) => c.id === 9).legadoMigrado).toBeUndefined();
  });

  it('não altera o objeto de entrada', () => {
    const entrada = base();
    const copia = structuredClone(entrada);
    migrarDadosV2(entrada, HOJE);
    expect(entrada).toEqual(copia);
  });
});

describe('inicioCicloV2', () => {
  it('é gravado uma vez por cartão (inclusive inativo) com a competência aberta', () => {
    const { dados } = migrarDadosV2(base(), HOJE);
    expect(dados.cartoes.map((c) => c.inicioCicloV2)).toEqual(['2026-12', '2026-12', '2027-01']);
    const depois = migrarDadosV2(dados, '2027-05-20');
    expect(depois.mudou).toBe(false);
    expect(depois.dados.cartoes[0].inicioCicloV2).toBe('2026-12');
  });
});
