import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import useCarteira from '../../../investir/useCarteira';
import { normalizarAtivos, normalizarDados } from '../../../../data/normalizarDados';
import { alocacaoVsMeta, checklistDaEstrategia, prioridadeDoMes } from '../estrategia';
import { avaliarAtivo } from '../avaliacao';

const classe = (id, percentualAtual, metaPercentual, extra = {}) => ({ id, percentualAtual, metaPercentual, valorAtual: percentualAtual * 100, ativa: true, ...extra });
const ALOCACAO = alocacaoVsMeta({ classes: [classe('tesouro', 40, 35), classe('fiis', 31, 35), classe('acoes', 29, 30)] });
const av = (ticker, rotulo, margem, classeId) => ({ ticker, rotulo, margem, classe: classeId });

describe('checklistDaEstrategia', () => {
  it('separa "já tenho" (cotas > 0) de "falta ter", sinalizando o que está só monitorado', () => {
    const ativos = [{ ticker: 'AAAA11', cotas: 10 }, { ticker: 'BBBB11', cotas: 0 }];
    const r = checklistDaEstrategia({ tickersDoMes: ['AAAA11', 'BBBB11', 'CCCC3'], ativos });
    expect(r.jaTenho.map((i) => i.ticker)).toEqual(['AAAA11']);
    expect(r.faltaTer).toEqual([
      { ticker: 'BBBB11', ativo: ativos[1], naCarteira: true },
      { ticker: 'CCCC3', ativo: null, naCarteira: false },
    ]);
  });

  it('carteira vazia: tudo vai para "falta ter"', () => {
    const r = checklistDaEstrategia({ tickersDoMes: ['AAAA11', 'AAAA11'], ativos: [] });
    expect(r).toEqual({ jaTenho: [], faltaTer: [{ ticker: 'AAAA11', ativo: null, naCarteira: false }] });
  });
});

describe('alocacaoVsMeta', () => {
  it('calcula a diferença em p.p. e marca a classe abaixo da meta', () => {
    expect(ALOCACAO.classes.map((c) => [c.id, c.diferencaPP, c.abaixoDaMeta])).toEqual([
      ['tesouro', 5, false], ['fiis', -4, true], ['acoes', -1, true],
    ]);
  });

  it('próxima classe = a mais abaixo da meta; ignora classes inativas', () => {
    expect(ALOCACAO.proximaClasse.id).toBe('fiis');
    const r = alocacaoVsMeta({ classes: [classe('tesouro', 50, 50), classe('exterior', 0, 25, { ativa: false })] });
    expect(r.classes.map((c) => c.id)).toEqual(['tesouro']);
    expect(r.proximaClasse).toBeNull();
  });

  it('golden: metas e % atuais iguais aos da tela Investir (rebalanceamento de useCarteira)', () => {
    const dados = normalizarDados({ reservaPicPay: 12000, tesouroSaldo: 1500, contas: { picpayMarcio121: { saldo: 12000 } } });
    const ativos = normalizarAtivos([
      { ticker: 'VGIR11', tipo: 'fiis', cotas: 43, pm: 8.7, preco: 7.95, teto: 9.65 },
      { ticker: 'BBSE3', tipo: 'acoes', cotas: 10, pm: 30, preco: 35.2, teto: 40 },
    ]);
    let carteira = null;
    const Sonda = () => {
      carteira = useCarteira({ dados, ativos, aporteDoDia: null, filtroRadar: 'todos', aporteSimulador: 2000, prazoSimulador: 20, tipoMeta: 'rendaVitalicia', valorMeta: 10000 });
      return null;
    };
    renderToStaticMarkup(h(Sonda));
    const r = alocacaoVsMeta({ classes: carteira.rebalanceamento.classes });
    for (const linha of r.classes) {
      expect(linha.meta).toBe(carteira.metasNivel[linha.id]);
      const original = carteira.rebalanceamento.classes.find((c) => c.id === linha.id);
      expect(linha.atual).toBe(original.percentualAtual);
    }
    expect(r.classes.map((c) => c.id)).toEqual(carteira.classesAtivas);
  });
});

describe('prioridadeDoMes', () => {
  it('ordem: abaixo do teto em classe abaixo da meta -> abaixo -> perto -> acima -> sem teto -> sem preço', () => {
    const avaliacoes = [
      av('SEMP11', 'sem_preco', null, 'fiis'),
      av('ACIM3', 'acima_do_teto', -0.05, 'acoes'),
      av('SEMT11', 'sem_teto', null, 'fiis'),
      av('PERT11', 'perto_do_teto', 0.03, 'fiis'),
      av('TESO11', 'abaixo_do_teto', 0.20, 'tesouro'),
      av('FIIA11', 'abaixo_do_teto', 0.12, 'fiis'),
    ];
    expect(prioridadeDoMes({ avaliacoes, alocacao: ALOCACAO }).map((i) => i.ticker))
      .toEqual(['FIIA11', 'TESO11', 'PERT11', 'ACIM3', 'SEMT11', 'SEMP11']);
  });

  it('dentro do mesmo grupo, maior margem primeiro', () => {
    const avaliacoes = [av('A11', 'abaixo_do_teto', 0.11, 'fiis'), av('B11', 'abaixo_do_teto', 0.25, 'fiis')];
    expect(prioridadeDoMes({ avaliacoes, alocacao: ALOCACAO }).map((i) => i.ticker)).toEqual(['B11', 'A11']);
  });

  it('empate é estável (mantém a ordem de entrada)', () => {
    const avaliacoes = [av('C11', 'sem_teto', null, 'fiis'), av('A11', 'sem_teto', null, 'fiis'), av('B11', 'perto_do_teto', 0.02, 'fiis'), av('D11', 'perto_do_teto', 0.02, 'fiis')];
    expect(prioridadeDoMes({ avaliacoes, alocacao: ALOCACAO }).map((i) => i.ticker)).toEqual(['B11', 'D11', 'C11', 'A11']);
  });

  it('motivo em texto neutro com margem e classe abaixo da meta', () => {
    const [item] = prioridadeDoMes({ avaliacoes: [av('FIIA11', 'abaixo_do_teto', 0.124, 'fiis')], alocacao: ALOCACAO });
    expect(item.motivo).toBe('Abaixo do seu teto em 12,4% · classe FIIs 4 p.p. abaixo da sua meta');
    expect(item.posicao).toBe(1);
  });

  it('ticker do mês fora da carteira entra no fim como "sem teto"', () => {
    const avaliacoes = [avaliarAtivo({ ticker: 'NOVO11' }), { ...avaliarAtivo({ ativo: { ticker: 'VGIR11', preco: 8, teto: 10 } }), classe: 'fiis' }];
    const r = prioridadeDoMes({ avaliacoes, alocacao: ALOCACAO });
    expect(r.map((i) => [i.ticker, i.rotulo])).toEqual([['VGIR11', 'abaixo_do_teto'], ['NOVO11', 'sem_teto']]);
    expect(r[1].motivo).toBe('Defina seu preço-teto para avaliar pela sua regra');
  });

  it('lista vazia devolve lista vazia', () => {
    expect(prioridadeDoMes({ avaliacoes: [], alocacao: ALOCACAO })).toEqual([]);
    expect(prioridadeDoMes()).toEqual([]);
  });
});
