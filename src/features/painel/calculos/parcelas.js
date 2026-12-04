// Projeção de parcelas comprometidas (puro: sem React, Firebase ou Recharts).
import { competenciaAbertaDoCartao, fromCentavos, itensDaFatura } from '../../../utils/fatura';
import { mesDe, somarMeses } from '../../../utils/datas';
import { FONTES } from './classificacao';
import { FILTROS_PADRAO, lancamentosDeGasto, mesDeVencimento, passaFiltros } from './serieMensal';

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const somarCentavos = (itens) => itens.reduce((total, item) => total + item.valorCentavos, 0);

/**
 * EXTRAÍDO da tela Cartões (antes `projecaoGeral` em CartoesTab.jsx) sem mudar o resultado:
 * soma, por mês de vencimento, das próximas faturas de cada cartão ativo (a partir da fatura aberta),
 * começando no 1º mês de vencimento aberto entre os cartões. `valor` em reais, como a tela exibia.
 */
export const projecaoFaturasAbertas = ({ dados, hojeISO, meses = 3, rotuloMes = (mes) => mes }) => {
  const cartoesAtivos = lista(dados?.cartoes).filter((cartao) => cartao.ativo !== false);
  const compras = lista(dados?.comprasCartao);
  const mesesBase = cartoesAtivos.map((cartao) => mesDeVencimento(cartao, competenciaAbertaDoCartao(cartao, hojeISO))).sort();
  const primeiroMes = mesesBase[0] || mesDe(hojeISO);
  // Competências olhadas a partir da aberta: uma a mais que os meses mostrados (vencimento pode cair no mês seguinte).
  const deltas = Array.from({ length: meses + 1 }, (_, indice) => indice);
  return Array.from({ length: meses }, (_, offset) => {
    const mesVenc = somarMeses(primeiroMes, offset);
    const centavos = cartoesAtivos.reduce((total, cartao) => {
      const aberta = competenciaAbertaDoCartao(cartao, hojeISO);
      return total + deltas
        .map((delta) => somarMeses(aberta, delta))
        .filter((comp) => mesDeVencimento(cartao, comp) === mesVenc)
        .reduce((soma, comp) => soma + somarCentavos(itensDaFatura(compras, cartao.id, comp)), 0);
    }, 0);
    return { chave: mesVenc, rotulo: rotuloMes(mesVenc), centavos, valor: fromCentavos(centavos) };
  });
};

/**
 * Seção 2 — meses futuros = só parcelas já compradas ("comprometido"), nunca estimativa.
 * Começa no mês seguinte ao atual e soma todas as parcelas de cartão cujo mês de vencimento cai em
 * cada mês (inclusive de faturas já fechadas que vencem no mês seguinte).
 */
export const projecaoParcelas = ({ dados, hojeISO, meses = 6, filtros = FILTROS_PADRAO }) => {
  const inicio = somarMeses(mesDe(hojeISO), 1);
  const saida = Array.from({ length: meses }, (_, indice) => ({
    mes: somarMeses(inicio, indice),
    pessoalCentavos: 0,
    empresaCentavos: 0,
    totalCentavos: 0,
    porCartao: {},
  }));
  const porMes = new Map(saida.map((item) => [item.mes, item]));
  for (const item of lancamentosDeGasto(dados).lancamentos) {
    if (item.fonte !== FONTES.compra) continue;
    const alvo = porMes.get(item.mes);
    if (!alvo || !passaFiltros(item, filtros)) continue;
    alvo[`${item.centro}Centavos`] += item.centavos;
    alvo.totalCentavos += item.centavos;
    alvo.porCartao[item.cartaoId] = (alvo.porCartao[item.cartaoId] || 0) + item.centavos;
  }
  return saida;
};
