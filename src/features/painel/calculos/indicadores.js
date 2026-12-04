// Indicadores do painel "Como estou" (puro: sem React, Firebase ou Recharts).
import { alertasDeVencimento, toCentavos } from '../../../utils/fatura';
import { FONTES, ehTransferencia } from './classificacao';
import { rendaDoMes } from './fluxo';
import { comprasRelevantesDoCartao, usoDeLimitePorCartao } from './limites';
import { progressoReserva } from './reserva';
import { totaisDoMes } from './serieMensal';

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const noMes = (data, mes) => typeof data === 'string' && data.startsWith(`${mes}-`);

/** Seção 2 — taxa de poupança em % ((renda - gastos pessoais) / renda); renda 0 ou ausente -> null ("—"). */
export const taxaDePoupanca = (rendaCentavos, gastosPessoaisCentavos) => (
  rendaCentavos > 0 ? ((rendaCentavos - gastosPessoaisCentavos) / rendaCentavos) * 100 : null
);

/** Seção 2 — ainda cabe aportar = max(0, min(sobra, meta) - já aportado). */
export const aindaCabeAportar = ({ sobraCentavos, metaCentavos, aportadoCentavos }) => (
  Math.max(0, Math.min(sobraCentavos, metaCentavos) - aportadoCentavos)
);

const PESO_NIVEL = { verde: 0, amarelo: 1, vermelho: 2 };

/**
 * Seção 2 — saúde das faturas por cartão.
 * vermelho: fatura atrasada ou uso >= 90%; amarelo: fatura não paga vencendo em <= 3 dias ou uso 70–89%;
 * verde: o resto. Status vêm de resumoDaFatura (via alertasDeVencimento). Geral = pior cartão.
 */
export const saudeDasFaturas = ({ dados, hojeISO }) => {
  const usos = usoDeLimitePorCartao({ dados, hojeISO });
  // Mesmo resultado de alertasDeVencimento com todas as compras: cada cartão recebe só as que ainda
  // podem ter parcela na janela de faturas (ver comprasRelevantesDoCartao). Desempenho, C4.
  const alertas = (Array.isArray(dados?.cartoes) ? dados.cartoes : []).flatMap((cartao) => (cartao ? alertasDeVencimento({
    cartoes: [cartao], compras: comprasRelevantesDoCartao(dados, cartao, hojeISO), faturas: dados?.faturas, hojeISO,
  }) : []));
  const porCartao = usos.map((uso) => {
    const doCartao = alertas.filter((alerta) => String(alerta.cartaoId) === String(uso.cartaoId));
    const atrasadas = doCartao.filter((alerta) => alerta.tipo === 'atrasada').length;
    const vencendo = doCartao.length - atrasadas;
    const motivos = [];
    if (atrasadas) motivos.push(atrasadas > 1 ? `${atrasadas} faturas atrasadas` : 'Fatura atrasada');
    if (vencendo) motivos.push('Fatura vence em até 3 dias');
    if (uso.faixa === 'critico') motivos.push('Uso do limite crítico');
    else if (uso.faixa === 'atencao') motivos.push('Uso do limite em atenção');
    const nivel = atrasadas || uso.faixa === 'critico' ? 'vermelho'
      : vencendo || uso.faixa === 'atencao' ? 'amarelo' : 'verde';
    return { cartaoId: uso.cartaoId, nome: uso.nome, banco: uso.banco, nivel, motivos, percentualUso: uso.percentual };
  });
  const contagem = { verde: 0, amarelo: 0, vermelho: 0 };
  for (const item of porCartao) contagem[item.nivel] += 1;
  const geral = porCartao.reduce((pior, item) => (pior === null || PESO_NIVEL[item.nivel] > PESO_NIVEL[pior] ? item.nivel : pior), null);
  return { geral, contagem, porCartao };
};

/** Seção 2 — números do painel para o mês de referência (centavos; percentuais de 0 a 100). */
export const indicadoresComoEstou = ({ dados, mes, hojeISO }) => {
  const renda = rendaDoMes({ dados, mes });
  const totais = totaisDoMes({ dados, mes });
  const sobraCentavos = renda.centavos - totais.pessoalCentavos;
  const metaAporteCentavos = Math.max(0, toCentavos(Number(dados?.aporteMensalBase) || 0));
  const aportadoCentavos = lista(dados?.extratoRendas)
    .filter((item) => item?.tipo === 'aporte' && noMes(item.data, mes))
    .reduce((soma, item) => soma + toCentavos(item.valor), 0);
  const proLaboreRecebidoCentavos = lista(dados?.movimentosDoceria)
    .filter((movimento) => noMes(movimento?.dataISO, mes) && ehTransferencia(movimento, FONTES.movimentoDoceria))
    .reduce((soma, movimento) => soma + toCentavos(movimento.valor), 0);
  return {
    mes,
    rendaCentavos: renda.centavos,
    rendaEstimada: renda.estimada,
    gastosPessoaisCentavos: totais.pessoalCentavos,
    gastosEmpresaCentavos: totais.empresaCentavos,
    taxaPoupanca: taxaDePoupanca(renda.centavos, totais.pessoalCentavos),
    sobraCentavos,
    metaAporteCentavos,
    aportadoCentavos,
    aindaCabeCentavos: aindaCabeAportar({ sobraCentavos, metaCentavos: metaAporteCentavos, aportadoCentavos }),
    proLaboreRecebidoCentavos,
    reserva: progressoReserva({ dados }),
    saude: saudeDasFaturas({ dados, hojeISO }),
  };
};
