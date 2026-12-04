import { describe, expect, it } from 'vitest';
import { competenciaAbertaDoCartao, datasDaFatura, fromCentavos, itensDaFatura, toCentavos } from '../../../../utils/fatura';
import { mesDe, somarMeses } from '../../../../utils/datas';
import { projecaoFaturasAbertas, projecaoParcelas } from '../parcelas';
import { FIXTURES_GOLDEN, FIXTURE_VAZIA, HOJE, cartao, compra } from './fixtures';

// Referência: lógica ANTIGA copiada de CartoesTab.jsx (projecaoGeral) antes da extração.
const ROTULOS_MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const rotuloMesCurto = (mesISO) => ROTULOS_MES[Number(String(mesISO).slice(5, 7)) - 1] || mesISO;
const mesDoVencimento = (c, competencia) => mesDe(datasDaFatura(c, competencia).vencimentoOriginalISO);
const somarCentavos = (itens) => itens.reduce((total, item) => total + item.valorCentavos, 0);
const referenciaProjecaoGeral = (dados, hojeISO) => {
  const cartoesAtivos = dados.cartoes.filter((c) => c.ativo !== false);
  const compras = dados.comprasCartao;
  const mesCalendario = mesDe(hojeISO);
  const mesesBase = cartoesAtivos.map((c) => mesDoVencimento(c, competenciaAbertaDoCartao(c, hojeISO))).sort();
  const primeiroMesProjecao = mesesBase[0] || mesCalendario;
  return [0, 1, 2].map((offset) => {
    const mesVenc = somarMeses(primeiroMesProjecao, offset);
    const valor = cartoesAtivos.reduce((total, c) => {
      const aberta = competenciaAbertaDoCartao(c, hojeISO);
      return total + [0, 1, 2, 3]
        .map((delta) => somarMeses(aberta, delta))
        .filter((comp) => mesDoVencimento(c, comp) === mesVenc)
        .reduce((soma, comp) => soma + somarCentavos(itensDaFatura(compras, c.id, comp)), 0);
    }, 0);
    return { chave: mesVenc, rotulo: rotuloMesCurto(mesVenc), valor: fromCentavos(valor) };
  });
};

describe('projecaoFaturasAbertas — golden x projecaoGeral antiga da tela Cartões', () => {
  it.each(FIXTURES_GOLDEN)('fixture %s: mesmos meses, rótulos e valores', (_nome, dados) => {
    const ref = referenciaProjecaoGeral(dados, HOJE);
    const novo = projecaoFaturasAbertas({ dados, hojeISO: HOJE, meses: 3, rotuloMes: rotuloMesCurto });
    expect(novo.map(({ chave, rotulo, valor }) => ({ chave, rotulo, valor }))).toEqual(ref);
    novo.forEach((item, indice) => expect(item.centavos).toBe(toCentavos(ref[indice].valor)));
  });
});

describe('projecaoParcelas (seção 2: comprometido = só parcelas já compradas)', () => {
  const dadosCom = (compras, cartoes = [cartao({ id: 1, diaFechamento: 28, diaVencimento: 7 })]) => ({ ...FIXTURE_VAZIA, cartoes, comprasCartao: compras });

  it('6 meses a partir do mês seguinte, atravessando o ano', () => {
    const projecao = projecaoParcelas({ dados: dadosCom([]), hojeISO: HOJE, meses: 6 });
    expect(projecao.map((item) => item.mes)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']);
    expect(projecao.every((item) => item.totalCentavos === 0)).toBe(true);
  });

  it('última parcela some no mês seguinte', () => {
    // Fecha 28, vence 7: competência 2026-12 vence em jan; 3x -> jan, fev, mar.
    const projecao = projecaoParcelas({
      dados: dadosCom([compra({ id: 1, cartaoId: 1, tipo: 'parcelada', valorParcela: 100, totalParcelas: 3, competenciaInicial: '2026-12' })]),
      hojeISO: HOJE,
    });
    expect(projecao.map((item) => item.totalCentavos)).toEqual([10000, 10000, 10000, 0, 0, 0]);
  });

  it('separa pessoal x empresa e soma por cartão', () => {
    const cartoes = [cartao({ id: 1, diaFechamento: 28, diaVencimento: 7 }), cartao({ id: 2, diaFechamento: 5, diaVencimento: 15, titular: 'Joélia' })];
    const projecao = projecaoParcelas({
      dados: dadosCom([
        compra({ id: 1, cartaoId: 1, valorParcela: 10.1, competenciaInicial: '2026-12' }),
        compra({ id: 2, cartaoId: 2, valorParcela: 20.2, centroCusto: 'JM Docinhos', competenciaInicial: '2027-01' }),
      ], cartoes),
      hojeISO: HOJE,
    });
    expect(projecao[0]).toMatchObject({ mes: '2027-01', pessoalCentavos: 1010, empresaCentavos: 2020, totalCentavos: 3030, porCartao: { 1: 1010, 2: 2020 } });
  });

  it('filtro de titular e de centro', () => {
    const cartoes = [cartao({ id: 1, diaFechamento: 28, diaVencimento: 7 }), cartao({ id: 2, diaFechamento: 28, diaVencimento: 7, titular: 'Joélia' })];
    const dados = dadosCom([
      compra({ id: 1, cartaoId: 1, valorParcela: 10, competenciaInicial: '2026-12' }),
      compra({ id: 2, cartaoId: 2, valorParcela: 20, centroCusto: 'JM Docinhos', competenciaInicial: '2026-12' }),
    ], cartoes);
    expect(projecaoParcelas({ dados, hojeISO: HOJE, filtros: { titular: 'Joélia', centro: 'todos' } })[0].totalCentavos).toBe(2000);
    expect(projecaoParcelas({ dados, hojeISO: HOJE, filtros: { titular: 'todos', centro: 'pessoal' } })[0].totalCentavos).toBe(1000);
  });
});
