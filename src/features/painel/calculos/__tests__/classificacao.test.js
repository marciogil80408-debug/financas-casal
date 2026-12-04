import { describe, expect, it } from 'vitest';
import {
  CATEGORIA_CAIXA_DOCERIA,
  CATEGORIA_SALDO_ANTERIOR,
  FONTES,
  categoriaDe,
  centroDe,
  detectarFonte,
  ehGasto,
  ehTransferencia,
} from '../classificacao';

describe('centroDe (seção 2: Pessoal x Empresa)', () => {
  it.each([
    ['Casa', 'pessoal'],
    ['Márcio', 'pessoal'],
    ['Joélia', 'pessoal'],
    ['JM Docinhos', 'empresa'],
  ])('compra com centro %s -> %s', (centroCusto, esperado) => {
    expect(centroDe({ centroCusto, valorParcela: 10, competenciaInicial: '2026-12' })).toBe(esperado);
  });

  it('movimentosDoceria (entrada e saída) são sempre da empresa', () => {
    expect(centroDe({ tipo: 'saida', valor: 10, dataISO: '2026-12-01' })).toBe('empresa');
    expect(centroDe({ tipo: 'entrada', valor: 10, dataISO: '2026-12-01' })).toBe('empresa');
  });
});

describe('ehTransferencia / ehGasto (seção 2)', () => {
  it('saída da Doceria é gasto; entrada não é gasto nem transferência', () => {
    const saida = { tipo: 'saida', valor: 10, dataISO: '2026-12-01' };
    const entrada = { tipo: 'entrada', valor: 10, dataISO: '2026-12-01' };
    expect([ehGasto(saida), ehTransferencia(saida)]).toEqual([true, false]);
    expect([ehGasto(entrada), ehTransferencia(entrada)]).toEqual([false, false]);
  });

  it('pró-labore (movimentosDoceria tipo retirada) é transferência, não gasto', () => {
    const proLabore = { tipo: 'retirada', desc: 'Retirada / Pró-labore', valor: 1500, dataISO: '2026-12-04' };
    expect(detectarFonte(proLabore)).toBe(FONTES.movimentoDoceria);
    expect([ehTransferencia(proLabore), ehGasto(proLabore)]).toEqual([true, false]);
  });

  it('aporte, retirada de cofrinho e conciliação (extratoRendas) são transferência; rendimento CDI não', () => {
    const aporte = { data: '2026-12-02', tipo: 'aporte', origem: 'FIIs', categoria: 'Investimentos', valor: 700 };
    const retirada = { data: '2026-12-02', tipo: 'retirada', origem: 'Nubank Márcio', categoria: 'Cofrinhos pessoais', valor: 100 };
    const conciliacao = { data: '2026-12-02', tipo: 'rendimento', origem: 'Nubank Joélia', categoria: 'Conciliação', valor: 3 };
    const cdi = { data: '2026-12-02', tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: 3 };
    expect([aporte, retirada, conciliacao].map((item) => ehTransferencia(item))).toEqual([true, true, true]);
    expect([ehTransferencia(cdi), ehGasto(cdi)]).toEqual([false, false]);
  });

  it('pagamento de fatura e Acerto JM são transferência', () => {
    const pagamento = { id: '1_2026-11_1', valorCentavos: 50000, dataISO: '2026-12-05', contaOrigem: 'nubankMarcio' };
    expect(detectarFonte(pagamento)).toBe(FONTES.pagamentoFatura);
    expect(ehTransferencia(pagamento)).toBe(true);
    expect(ehTransferencia({ centavos: 5555 }, FONTES.acertoJM)).toBe(true);
    expect(ehGasto(pagamento)).toBe(false);
  });

  it('categorias próprias: "Saldo anterior (sem detalhe)" e caixa da Doceria (nunca "Outros")', () => {
    expect(categoriaDe({ origem: 'legado', categoria: 'Outros', valorParcela: 1, competenciaInicial: '2026-12' })).toBe(CATEGORIA_SALDO_ANTERIOR);
    expect(categoriaDe({ tipo: 'saida', valor: 1, dataISO: '2026-12-01' })).toBe(CATEGORIA_CAIXA_DOCERIA);
    expect(categoriaDe({ categoria: 'Mercado', valorParcela: 1, competenciaInicial: '2026-12' })).toBe('Mercado');
  });
});
