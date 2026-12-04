import { describe, expect, it } from 'vitest';
import { APAGAR, ErroDadosV3, calcularOperacoes, dividirEmLotes } from '../calcularOperacoes';
import { calcularPosicoes } from '../posicoes';
import { fonteDosSets, montarCru } from '../montarDados';
import { clonar, criarBancoMemoria, fixtureRica } from './auxiliares';

/** Grava o estado num banco em memória e devolve o cru + posições (como o app teria depois do snapshot). */
const gravado = (estado) => {
  const banco = criarBancoMemoria();
  banco.aplicar(calcularOperacoes(null, estado).ops);
  return { banco, ...montarCru(banco.fonte()) };
};
const ops = (antes, depois) => {
  const base = gravado(antes);
  return calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes).ops;
};
const comExtrato = (lista) => {
  const estado = fixtureRica();
  estado.dados.extratoRendas = lista.map((id) => ({ id, valor: 1 }));
  return estado;
};

describe('calcularOperacoes', () => {
  it('estados iguais geram zero operações', () => {
    expect(ops(fixtureRica(), fixtureRica())).toEqual([]);
  });

  it('item novo no fim da lista: set com _pos = maior + 1', () => {
    const depois = comExtrato(['a', 'b', 'c']);
    const resultado = ops(comExtrato(['a', 'b']), depois);
    expect(resultado).toEqual([{ tipo: 'set', colecao: 'extratoRendas', id: 'c', dados: { id: 'c', valor: 1, _pos: 2 } }]);
  });

  it('item novo no início (extrato é mais-novo-primeiro): _pos = menor - 1', () => {
    const resultado = ops(comExtrato(['a', 'b']), comExtrato(['novo', 'a', 'b']));
    expect(resultado).toEqual([{ tipo: 'set', colecao: 'extratoRendas', id: 'novo', dados: { id: 'novo', valor: 1, _pos: -1 } }]);
  });

  it('item novo no meio: _pos = média dos vizinhos', () => {
    const resultado = ops(comExtrato(['a', 'b']), comExtrato(['a', 'meio', 'b']));
    expect(resultado[0].dados._pos).toBe(0.5);
  });

  it('alterar 1 campo de um item gera update só daquele campo', () => {
    const depois = fixtureRica();
    depois.dados.comprasCartao[1].descricao = 'Insumos de Natal';
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'update', colecao: 'purchases', id: '11', campos: [{ caminho: ['descricao'], valor: 'Insumos de Natal' }] },
    ]);
  });

  it('remover item gera delete do documento', () => {
    const depois = fixtureRica();
    depois.dados.comprasCartao = depois.dados.comprasCartao.filter((compra) => compra.id !== 10);
    expect(ops(fixtureRica(), depois)).toEqual([{ tipo: 'delete', colecao: 'purchases', id: '10' }]);
  });

  it('reordenação muda só o _pos de quem saiu do lugar', () => {
    const resultado = ops(comExtrato(['a', 'b', 'c', 'd']), comExtrato(['d', 'a', 'b', 'c']));
    expect(resultado).toEqual([{ tipo: 'update', colecao: 'extratoRendas', id: 'd', campos: [{ caminho: ['_pos'], valor: -1 }] }]);
  });

  it('mudança aninhada em metasAlocacao vira update do campo metasAlocacao.fiis em config/geral', () => {
    const depois = fixtureRica();
    depois.dados.metasAlocacao = { ...depois.dados.metasAlocacao, fiis: 25, acoes: 25 };
    expect(ops(fixtureRica(), depois)).toEqual([{
      tipo: 'update', colecao: 'config', id: 'geral',
      campos: [{ caminho: ['metasAlocacao', 'acoes'], valor: 25 }, { caminho: ['metasAlocacao', 'fiis'], valor: 25 }],
    }]);
  });

  it('contas.X alterada vira update só no doc contas/X (e no espelho de config/geral)', () => {
    const depois = fixtureRica();
    depois.dados.contas.picpayMarcio121 = { ...depois.dados.contas.picpayMarcio121, saldo: 2100 };
    depois.dados.reservaPicPay = 2100;
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'update', colecao: 'config', id: 'geral', campos: [{ caminho: ['reservaPicPay'], valor: 2100 }] },
      { tipo: 'update', colecao: 'contas', id: 'picpayMarcio121', campos: [{ caminho: ['saldo'], valor: 2100 }] },
    ]);
  });

  it('chave nova desconhecida vai para config/geral', () => {
    const depois = fixtureRica();
    depois.dados.chaveDaFase3 = { ligado: true };
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'update', colecao: 'config', id: 'geral', campos: [{ caminho: ['chaveDaFase3'], valor: { ligado: true } }] },
    ]);
  });

  it('undefined não gera campo (nem no set, nem como update)', () => {
    const depois = fixtureRica();
    depois.dados.comprasCartao[0].observacao = undefined;
    depois.dados.receitasSalvas.push({ id: 'r2', nome: 'Bolo', foto: undefined });
    const resultado = ops(fixtureRica(), depois);
    expect(resultado).toEqual([{ tipo: 'set', colecao: 'receitas', id: 'r2', dados: { id: 'r2', nome: 'Bolo', _pos: 1 } }]);
  });

  it('campo removido vira APAGAR (deleteField na gravação)', () => {
    const depois = fixtureRica();
    delete depois.dados.cartoes[0].legadoMigrado;
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'update', colecao: 'cards', id: '1', campos: [{ caminho: ['legadoMigrado'], valor: APAGAR }] },
    ]);
  });

  it('fatura usa id com "__" e guarda a chave original em _chave', () => {
    const depois = fixtureRica();
    depois.dados.faturas['2|2026-12'] = { pagamentos: [] };
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'set', colecao: 'statements', id: '2__2026-12', dados: { pagamentos: [], _chave: '2|2026-12' } },
    ]);
  });

  it('ativos: alterar cotas atualiza ativos/{ticker}', () => {
    const depois = fixtureRica();
    depois.ativos[0].cotas = 50;
    expect(ops(fixtureRica(), depois)).toEqual([
      { tipo: 'update', colecao: 'ativos', id: 'VGIR11', campos: [{ caminho: ['cotas'], valor: 50 }] },
    ]);
  });

  it('id repetido no estado novo: recusa tudo (não sobrescreve em silêncio)', () => {
    const depois = fixtureRica();
    depois.dados.extratoRendas.push({ ...depois.dados.extratoRendas[0] });
    expect(() => ops(fixtureRica(), depois)).toThrow(ErroDadosV3);
  });

  it('antes = null gera só sets, sempre na mesma ordem', () => {
    const a = calcularOperacoes(null, fixtureRica()).ops;
    const b = calcularOperacoes(null, clonar(fixtureRica())).ops;
    expect(a).toEqual(b);
    expect(a.every((op) => op.tipo === 'set')).toBe(true);
    expect(fonteDosSets(a).geral._presentes).toContain('faturas');
  });

  it('900 operações viram 3 lotes (400 + 400 + 100)', () => {
    const lotes = dividirEmLotes(Array.from({ length: 900 }, (_, i) => ({ tipo: 'delete', colecao: 'x', id: String(i) })));
    expect(lotes.map((lote) => lote.length)).toEqual([400, 400, 100]);
  });

  it('o banco em memória, depois das operações, remonta exatamente o estado novo', () => {
    const base = gravado(fixtureRica());
    const depois = fixtureRica();
    depois.dados.extratoRendas.unshift({ id: 'novo', valor: 9 });
    depois.dados.cartoes.reverse();
    delete depois.dados.campoFuturo;
    depois.ativos.push({ ticker: 'HGLG11', tipo: 'fiis', cotas: 1, pm: 150, preco: 155 });
    base.banco.aplicar(calcularOperacoes({ dados: base.dados, ativos: base.ativos }, depois, base.posicoes).ops);
    const remontado = montarCru(base.banco.fonte());
    expect({ dados: remontado.dados, ativos: remontado.ativos }).toEqual(depois);
  });
});

describe('calcularPosicoes', () => {
  it('muitas inserções no mesmo vão: renumera em vez de perder precisão', () => {
    let atuais = { a: 0, b: 1 };
    let ordem = ['a', 'b'];
    for (let i = 0; i < 60; i += 1) {
      ordem = [ordem[0], `n${i}`, ...ordem.slice(1)];
      atuais = calcularPosicoes(ordem, atuais);
    }
    const valores = ordem.map((id) => atuais[id]);
    expect([...valores].sort((x, y) => x - y)).toEqual(valores);
    expect(new Set(valores).size).toBe(valores.length);
  });
});
