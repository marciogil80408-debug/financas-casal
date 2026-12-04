// Gastos por categoria (puro: sem React, Firebase ou Recharts).
import {
  competenciaAbertaDoCartao,
  fromCentavos,
  itensDaFatura,
  toCentavos,
} from '../../../utils/fatura';
import { mesDe, somarMeses } from '../../../utils/datas';
import { FILTROS_PADRAO, lancamentosDeGasto, passaFiltros } from './serieMensal';

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const somarCentavos = (itens) => itens.reduce((total, item) => total + item.valorCentavos, 0);

/**
 * EXTRAÍDO da tela Cartões (antes em CartoesTab.jsx, "Gastos por categoria") sem mudar o resultado:
 * itens da fatura ABERTA de cada cartão ativo + lançamentos antigos (movimentosCartoes) do mês civil
 * que não têm par em comprasCartao. `total` em reais, como a tela exibia.
 */
export const gastosPorCategoriaFaturaAberta = ({ dados, categorias, hojeISO }) => {
  const cartoesAtivos = lista(dados?.cartoes).filter((cartao) => cartao.ativo !== false);
  const compras = lista(dados?.comprasCartao);
  const movimentosLegados = lista(dados?.movimentosCartoes);
  const mesCalendario = mesDe(hojeISO);
  const itensAbertos = cartoesAtivos.flatMap((cartao) => itensDaFatura(compras, cartao.id, competenciaAbertaDoCartao(cartao, hojeISO)));
  const idsNovos = new Set(compras.map((compra) => compra.id));
  return lista(categorias).map((categoria) => {
    const comprasCentavos = somarCentavos(itensAbertos.filter((item) => item.compra.categoria === categoria));
    const movimentosCentavos = movimentosLegados
      .filter((movimento) => (
        movimento.categoria === categoria &&
        movimento.dataISO?.startsWith(`${mesCalendario}-`) &&
        !idsNovos.has(movimento.id)
      ))
      .reduce((total, movimento) => total + toCentavos(Number(movimento.valor) || 0), 0);
    const totalCentavos = comprasCentavos + movimentosCentavos;
    return { categoria, totalCentavos, total: fromCentavos(totalCentavos) };
  });
};

/** Variação percentual; base 0 -> null ("novo"), nunca Infinity. */
export const variacaoPercentual = (atual, anterior) => (anterior > 0 ? ((atual - anterior) / anterior) * 100 : null);

/**
 * Seção 2 — gastos por categoria no mês de referência, com comparativo.
 * mesAnteriorCentavos: mesmo filtro no mês anterior.
 * mediaTresMesesCentavos: média dos até 3 meses anteriores que têm registro (2 meses de histórico = média de 2);
 * sem nenhum mês anterior com registro -> null.
 * Ordenado do maior para o menor; inclui categorias que só existiram no mês anterior (valor atual 0).
 */
export const gastosPorCategoria = ({ dados, mes, filtros = FILTROS_PADRAO }) => {
  const { lancamentos } = lancamentosDeGasto(dados);
  const anterior = somarMeses(mes, -1);
  const tresAnteriores = [somarMeses(mes, -1), somarMeses(mes, -2), somarMeses(mes, -3)];
  const mesesComRegistro = new Set(lancamentos.map((item) => item.mes));
  const mesesMedia = tresAnteriores.filter((m) => mesesComRegistro.has(m));
  const porCategoria = new Map();
  const entrada = (categoria) => {
    if (!porCategoria.has(categoria)) porCategoria.set(categoria, { atual: 0, anterior: 0, media: 0 });
    return porCategoria.get(categoria);
  };
  for (const item of lancamentos) {
    if (!passaFiltros(item, filtros)) continue;
    if (item.mes === mes) entrada(item.categoria).atual += item.centavos;
    if (item.mes === anterior) entrada(item.categoria).anterior += item.centavos;
    if (mesesMedia.includes(item.mes)) entrada(item.categoria).media += item.centavos;
  }
  const totalAtual = [...porCategoria.values()].reduce((soma, item) => soma + item.atual, 0);
  return [...porCategoria.entries()]
    .filter(([, valores]) => valores.atual > 0 || valores.anterior > 0)
    .map(([categoria, valores]) => ({
      categoria,
      centavos: valores.atual,
      percentual: totalAtual > 0 ? (valores.atual / totalAtual) * 100 : 0,
      mesAnteriorCentavos: valores.anterior,
      mediaTresMesesCentavos: mesesMedia.length ? Math.round(valores.media / mesesMedia.length) : null,
      variacaoPercentual: variacaoPercentual(valores.atual, valores.anterior),
    }))
    .sort((a, b) => b.centavos - a.centavos || b.mesAnteriorCentavos - a.mesAnteriorCentavos || a.categoria.localeCompare(b.categoria, 'pt-BR'));
};
