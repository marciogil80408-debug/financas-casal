// Base de lançamentos de gasto e série mensal do painel (puro: sem React, Firebase ou Recharts).
// Dinheiro interno em centavos inteiros (seção 2: toCentavos na entrada, formatação só no view-model).
import { competenciaValida, datasDaFatura, toCentavos } from '../../../utils/fatura';
import { hojeISO as hojeLocalISO, mesDe, somarMeses } from '../../../utils/datas';
import {
  FONTES,
  categoriaDe,
  centroDe,
  ehGasto,
  passaCentro,
  passaTitular,
} from './classificacao';

const REGEX_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
export const mesValido = (mes) => typeof mes === 'string' && REGEX_MES.test(mes);
const dataValida = (data) => typeof data === 'string' && REGEX_DATA.test(data);
const lista = (valor) => (Array.isArray(valor) ? valor : []);

export const FILTROS_PADRAO = Object.freeze({ titular: 'todos', centro: 'todos' });

/**
 * Seção 2 — mês de referência de compra no cartão: mês do VENCIMENTO da fatura em que a parcela cai.
 * Usa o vencimento original (sem empurrar para o próximo dia útil), que é o mesmo mês que a tela
 * Cartões usa no rótulo "Fatura de {mês}" — assim os totais do painel batem com as faturas.
 */
export const mesDeVencimento = (cartao, competencia) => mesDe(datasDaFatura(cartao, competencia).vencimentoOriginalISO);

const cache = new WeakMap();

/**
 * Lista única de lançamentos de GASTO (um por parcela/movimento), já classificados.
 * Memorizada por referência de `dados` (o estado do app é imutável: dado novo = objeto novo).
 * @returns {{ lancamentos: object[], ignorados: { cartaoInexistente: number, duplicadosLegado: number } }}
 */
export const lancamentosDeGasto = (dados) => {
  if (dados && typeof dados === 'object' && cache.has(dados)) return cache.get(dados);
  const cartoes = lista(dados?.cartoes).filter((cartao) => cartao && cartao.ativo !== false);
  const cartaoPorId = new Map(cartoes.map((cartao) => [String(cartao.id), cartao]));
  const compras = lista(dados?.comprasCartao).filter((compra) => compra && typeof compra === 'object');
  const idsCompras = new Set(compras.map((compra) => compra.id));
  // Cache do mês de vencimento por cartão → competência (sem montar chave de texto a cada parcela).
  const mesesVencimento = new Map();
  const vencimentoDe = (cartao, competencia) => {
    let doCartao = mesesVencimento.get(cartao);
    if (!doCartao) { doCartao = new Map(); mesesVencimento.set(cartao, doCartao); }
    let mes = doCartao.get(competencia);
    if (mes === undefined) { mes = mesDeVencimento(cartao, competencia); doCartao.set(competencia, mes); }
    return mes;
  };
  const lancamentos = [];
  const ignorados = { cartaoInexistente: 0, duplicadosLegado: 0 };

  for (const compra of compras) {
    if (!competenciaValida(compra.competenciaInicial)) continue;
    const cartao = cartaoPorId.get(String(compra.cartaoId));
    if (!cartao) { ignorados.cartaoInexistente += 1; continue; }
    if (!ehGasto(compra, FONTES.compra)) continue;
    const total = compra.tipo === 'parcelada' ? Math.max(1, Math.trunc(Number(compra.totalParcelas) || 1)) : 1;
    const centavos = toCentavos(compra.valorParcela);
    const centro = centroDe(compra, FONTES.compra);
    const categoria = categoriaDe(compra, FONTES.compra);
    // competenciaInicial já validada (AAAA-MM): mesma conta de somarMeses, com um único parse por compra.
    const indiceInicial = Number(compra.competenciaInicial.slice(0, 4)) * 12 + Number(compra.competenciaInicial.slice(5, 7)) - 1;
    for (let parcela = 1; parcela <= total; parcela += 1) {
      const indice = indiceInicial + parcela - 1;
      const numeroMes = (indice % 12) + 1;
      const competencia = `${Math.floor(indice / 12)}-${numeroMes < 10 ? '0' : ''}${numeroMes}`;
      lancamentos.push({
        fonte: FONTES.compra,
        mes: vencimentoDe(cartao, competencia),
        competencia,
        centavos,
        centro,
        centroCusto: compra.centroCusto,
        categoria,
        cartaoId: cartao.id,
        titular: cartao.titular || null,
        compraId: compra.id,
        parcela,
        totalParcelas: total,
        saldoAnterior: compra.origem === 'legado',
        legadoSemCompetencia: false,
      });
    }
  }

  // Seção 2 — movimentosCartoes legados, sem competência: mês da própria dataISO.
  // Toda compra nova grava uma cópia aqui com o mesmo id: essas não contam de novo.
  for (const movimento of lista(dados?.movimentosCartoes)) {
    if (!movimento || typeof movimento !== 'object') continue;
    if (idsCompras.has(movimento.id)) { ignorados.duplicadosLegado += 1; continue; }
    const cartao = cartaoPorId.get(String(movimento.cartaoId));
    if (!cartao) { ignorados.cartaoInexistente += 1; continue; }
    if (!dataValida(movimento.dataISO) || !ehGasto(movimento, FONTES.movimentoCartao)) continue;
    lancamentos.push({
      fonte: FONTES.movimentoCartao,
      mes: mesDe(movimento.dataISO),
      competencia: null,
      centavos: toCentavos(movimento.valor),
      centro: centroDe(movimento, FONTES.movimentoCartao),
      centroCusto: movimento.centroCusto,
      categoria: categoriaDe(movimento, FONTES.movimentoCartao),
      cartaoId: cartao.id,
      titular: cartao.titular || null,
      compraId: movimento.id,
      parcela: 1,
      totalParcelas: 1,
      saldoAnterior: false,
      legadoSemCompetencia: true,
    });
  }

  // Seção 2 — Gasto Empresa fora do cartão: movimentosDoceria do tipo saida, no mês da dataISO.
  for (const movimento of lista(dados?.movimentosDoceria)) {
    if (!movimento || !dataValida(movimento.dataISO) || !ehGasto(movimento, FONTES.movimentoDoceria)) continue;
    lancamentos.push({
      fonte: FONTES.movimentoDoceria,
      mes: mesDe(movimento.dataISO),
      competencia: null,
      centavos: toCentavos(movimento.valor),
      centro: 'empresa',
      centroCusto: null,
      categoria: categoriaDe(movimento, FONTES.movimentoDoceria),
      cartaoId: null,
      titular: null,
      compraId: movimento.id,
      parcela: 1,
      totalParcelas: 1,
      saldoAnterior: false,
      legadoSemCompetencia: false,
    });
  }

  const resultado = { lancamentos, ignorados };
  if (dados && typeof dados === 'object') cache.set(dados, resultado);
  return resultado;
};

/** Aplica filtros { titular, centro } a um lançamento. */
export const passaFiltros = (lancamento, filtros = FILTROS_PADRAO) => (
  passaCentro(lancamento.centro, filtros?.centro) && passaTitular(lancamento.titular, filtros?.titular)
);

/** Meses (AAAA-MM) em que existe algum lançamento de gasto, sem filtro. */
export const mesesComRegistro = (dados) => [...new Set(lancamentosDeGasto(dados).lancamentos.map((item) => item.mes))].sort();

export const intervaloDeMeses = (inicio, fim) => {
  const saida = [];
  for (let mes = inicio; mes <= fim; mes = somarMeses(mes, 1)) saida.push(mes);
  return saida;
};

/**
 * Gastos por mês (seção 2): Pessoal + Empresa por mês de referência.
 * Mês sem nenhum registro: temRegistro false (o gráfico mostra "sem registro", não um zero).
 * Meses anteriores ao primeiro registro não entram.
 */
export const gastosPorMes = ({ dados, mesInicial, mesFinal, filtros = FILTROS_PADRAO, hojeISO = hojeLocalISO() }) => {
  const { lancamentos } = lancamentosDeGasto(dados);
  const comRegistro = new Set(lancamentos.map((item) => item.mes));
  if (!comRegistro.size) return [];
  const mesAtual = mesDe(hojeISO);
  const primeiro = [...comRegistro].sort()[0];
  const inicio = mesValido(mesInicial) && mesInicial > primeiro ? mesInicial : primeiro;
  const fim = mesValido(mesFinal) ? mesFinal : mesAtual;
  if (fim < inicio) return [];
  const porMes = new Map(intervaloDeMeses(inicio, fim).map((mes) => [mes, { pessoal: 0, empresa: 0 }]));
  for (const item of lancamentos) {
    const soma = porMes.get(item.mes);
    if (!soma || !passaFiltros(item, filtros)) continue;
    soma[item.centro] += item.centavos;
  }
  return [...porMes.entries()].map(([mes, soma]) => ({
    mes,
    pessoalCentavos: soma.pessoal,
    empresaCentavos: soma.empresa,
    totalCentavos: soma.pessoal + soma.empresa,
    emAndamento: mes === mesAtual,
    futuro: mes > mesAtual,
    temRegistro: comRegistro.has(mes),
  }));
};

/** Totais de um único mês (centavos), com filtros. */
export const totaisDoMes = ({ dados, mes, filtros = FILTROS_PADRAO }) => {
  const soma = { pessoal: 0, empresa: 0 };
  for (const item of lancamentosDeGasto(dados).lancamentos) {
    if (item.mes === mes && passaFiltros(item, filtros)) soma[item.centro] += item.centavos;
  }
  return { pessoalCentavos: soma.pessoal, empresaCentavos: soma.empresa, totalCentavos: soma.pessoal + soma.empresa };
};
