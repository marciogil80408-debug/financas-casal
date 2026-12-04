// rendasMensais (Fase 3, Etapa C): validação, transição da ação "Informar renda real" e o ajuste
// aditivo do normalizarDados (só normaliza quando a chave existe).
import { describe, expect, it } from 'vitest';
import {
  normalizarRendasMensais,
  registrarRendaMensal,
  rendaInformadaDoMes,
  variacaoPedeConfirmacao,
} from '../rendasMensais';
import { normalizarDados } from '../normalizarDados';

describe('normalizarRendasMensais', () => {
  it('descarta inválidos, arredonda em centavos, mantém o último por mês, ordena e preserva campos extras', () => {
    const lista = normalizarRendasMensais([
      { mes: '2026-12', valor: 15000.004, atualizadoPor: 'a@x' },
      { mes: '2026-13', valor: 1 },
      { mes: '2026-11', valor: -5 },
      { mes: '2026-10', valor: 'abc' },
      null,
      { mes: '2026-09', valor: 12000, atualizadoPor: 'b@x', nota: 'bônus' },
      { mes: '2026-12', valor: 15500.5, atualizadoPor: 'c@x' },
    ]);
    expect(lista).toEqual([
      { mes: '2026-09', valor: 12000, atualizadoPor: 'b@x', nota: 'bônus' },
      { mes: '2026-12', valor: 15500.5, atualizadoPor: 'c@x' },
    ]);
    expect(normalizarRendasMensais(lista)).toEqual(lista);
    expect(normalizarRendasMensais('lixo')).toEqual([]);
  });
});

describe('registrarRendaMensal', () => {
  it('grava só o mês informado e substitui o valor anterior desse mês', () => {
    const base = { rendaMensal: 14000, rendasMensais: [{ mes: '2026-11', valor: 13000, atualizadoPor: 'a@x' }] };
    const depois = registrarRendaMensal(base, { mes: '2026-12', valor: 15200, atualizadoPor: 'b@x' });
    const corrigido = registrarRendaMensal(depois, { mes: '2026-12', valor: 15250.75, atualizadoPor: 'b@x' });
    expect(corrigido.rendasMensais).toEqual([
      { mes: '2026-11', valor: 13000, atualizadoPor: 'a@x' },
      { mes: '2026-12', valor: 15250.75, atualizadoPor: 'b@x' },
    ]);
    expect(corrigido.rendaMensal).toBe(14000);
    expect(rendaInformadaDoMes(corrigido, '2026-12')).toBe(15250.75);
    expect(rendaInformadaDoMes(corrigido, '2027-01')).toBeNull();
  });

  it('entrada inválida devolve o mesmo objeto (nada é gravado)', () => {
    const base = { rendaMensal: 14000 };
    expect(registrarRendaMensal(base, { mes: '2026-12', valor: 0 })).toBe(base);
    expect(registrarRendaMensal(base, { mes: '12/2026', valor: 100 })).toBe(base);
    expect(registrarRendaMensal(base, { mes: '2026-12', valor: Number.NaN })).toBe(base);
  });

  it('confirmação só acima de 50% de variação, para cima ou para baixo', () => {
    expect(variacaoPedeConfirmacao(1000000, 1500000)).toBe(false);
    expect(variacaoPedeConfirmacao(1000000, 1500001)).toBe(true);
    expect(variacaoPedeConfirmacao(1000000, 500000)).toBe(false);
    expect(variacaoPedeConfirmacao(1000000, 499999)).toBe(true);
    expect(variacaoPedeConfirmacao(0, 900000)).toBe(false);
  });
});

describe('normalizarDados e rendasMensais', () => {
  it('chave ausente continua ausente (não cria [] nem provoca escrita extra)', () => {
    const dados = normalizarDados({ rendaMensal: 14000 });
    expect(Object.prototype.hasOwnProperty.call(dados, 'rendasMensais')).toBe(false);
    expect(dados.rendaMensal).toBe(14000);
  });

  it('chave presente é validada e preservada; rendaMensal fica intacto', () => {
    const dados = normalizarDados({
      rendaMensal: 14000,
      rendasMensais: [{ mes: '2026-12', valor: 15200, atualizadoPor: 'a@x' }, { mes: 'x', valor: 1 }],
    });
    expect(dados.rendasMensais).toEqual([{ mes: '2026-12', valor: 15200, atualizadoPor: 'a@x' }]);
    expect(dados.rendaMensal).toBe(14000);
    expect(normalizarDados(dados).rendasMensais).toEqual(dados.rendasMensais);
  });
});
