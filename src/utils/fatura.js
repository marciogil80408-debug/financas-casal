// Ciclo real da fatura de cartão (puro, sem React/Firebase).
//
// Convenção: COMPETÊNCIA = mês (AAAA-MM) em que a fatura FECHA.
// O rótulo exibido ao usuário é o mês do VENCIMENTO (como os bancos chamam).
// Dentro destas funções todo valor monetário é tratado em CENTAVOS inteiros.

import {
  dataNoMes,
  diaClampado,
  diferencaEmDias,
  formatarDiaMes,
  mesDe,
  mesesEntre,
  nomeDoMes,
  proximoDiaUtil,
  somarMeses,
} from './datas';

export const CENTRO_CUSTO_EMPRESA = 'JM Docinhos';

/** Reais (número ou string numérica) -> centavos inteiros, sem erro de ponto flutuante. */
export const toCentavos = (valor) => {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return 0;
  return Math.round(Number((numero * 100).toFixed(6)));
};

/** Centavos inteiros -> reais com 2 casas. */
export const fromCentavos = (centavos) => Math.round(Number(centavos) || 0) / 100;

const formatadorBRL = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatarCentavos = (centavos) => `R$ ${formatadorBRL.format(fromCentavos(centavos))}`;

export const chaveFatura = (cartaoId, competencia) => `${cartaoId}|${competencia}`;

const REGEX_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
export const competenciaValida = (valor) => typeof valor === 'string' && REGEX_MES.test(valor);

/** Compra no dia do fechamento (ou depois) cai na fatura seguinte. */
export const competenciaDaCompra = (dataISO, diaFechamento) => {
  const mes = mesDe(dataISO);
  const dia = Number(String(dataISO).slice(8, 10));
  return dia >= diaClampado(mes, diaFechamento) ? somarMeses(mes, 1) : mes;
};

export const competenciaAbertaDoCartao = (cartao, hojeISO) => competenciaDaCompra(hojeISO, cartao?.diaFechamento);

export const datasDaFatura = (cartao, competencia, faturaDoc) => {
  const diaFechamento = Number(cartao?.diaFechamento) || 1;
  const diaVencimento = Number(cartao?.diaVencimento) || 10;
  const fechamentoISO = faturaDoc?.fechamentoRealISO || dataNoMes(competencia, diaFechamento);
  const mesVencimento = diaVencimento > diaFechamento ? competencia : somarMeses(competencia, 1);
  const vencimentoOriginalISO = dataNoMes(mesVencimento, diaVencimento);
  return {
    fechamentoISO,
    vencimentoOriginalISO,
    vencimentoISO: proximoDiaUtil(vencimentoOriginalISO),
  };
};

/** Rótulo do banco: "Fatura de dezembro" = mês do vencimento original. */
export const rotuloFatura = (datas) => `Fatura de ${nomeDoMes(mesDe(datas.vencimentoOriginalISO))}`;

export const parcelaNaCompetencia = (compra, competencia) => {
  if (!compra || !competenciaValida(compra.competenciaInicial)) return null;
  const total = compra.tipo === 'parcelada' ? Math.max(1, Math.trunc(Number(compra.totalParcelas) || 1)) : 1;
  const numero = mesesEntre(compra.competenciaInicial, competencia) + 1;
  return numero >= 1 && numero <= total ? numero : null;
};

export const itensDaFatura = (compras, cartaoId, competencia) => (Array.isArray(compras) ? compras : [])
  .filter((compra) => compra && String(compra.cartaoId) === String(cartaoId))
  .map((compra) => {
    const parcela = parcelaNaCompetencia(compra, competencia);
    if (parcela === null) return null;
    return {
      compra,
      parcela,
      totalParcelas: compra.tipo === 'parcelada' ? Math.max(1, Math.trunc(Number(compra.totalParcelas) || 1)) : 1,
      valorCentavos: toCentavos(compra.valorParcela),
      centroCusto: compra.centroCusto,
    };
  })
  .filter(Boolean);

export const STATUS_FATURA = {
  aberta: 'Aberta',
  fechada: 'Fechada (aguardando pagamento)',
  vence_hoje: 'Vence hoje',
  paga: 'Paga',
  parcial: 'Parcial',
  atrasada: 'Atrasada',
  anterior: 'Antes do controle',
};

/** Competência anterior ao início do controle v2 do cartão (histórico pré-Fase 1). */
export const ehAnteriorAoControle = (cartao, competencia) => (
  competenciaValida(cartao?.inicioCicloV2) && competencia < cartao.inicioCicloV2
);

export const resumoDaFatura = ({ cartao, competencia, compras, faturaDoc, hojeISO }) => {
  const itens = itensDaFatura(compras, cartao?.id, competencia);
  const totalCentavos = itens.reduce((soma, item) => soma + item.valorCentavos, 0);
  const parteEmpresaCentavos = itens
    .filter((item) => item.centroCusto === CENTRO_CUSTO_EMPRESA)
    .reduce((soma, item) => soma + item.valorCentavos, 0);
  const pagamentos = Array.isArray(faturaDoc?.pagamentos) ? faturaDoc.pagamentos : [];
  const pagoCentavos = pagamentos.reduce((soma, pagamento) => soma + (Math.round(Number(pagamento?.valorCentavos)) || 0), 0);
  const datas = datasDaFatura(cartao, competencia, faturaDoc);
  const paga = totalCentavos > 0 && pagoCentavos >= totalCentavos - 1;
  // Faturas antes do início do controle (pré-Fase 1) não geram cobrança nem alerta.
  const anterior = !paga && ehAnteriorAoControle(cartao, competencia);
  const restanteCentavos = paga || anterior ? 0 : Math.max(0, totalCentavos - pagoCentavos);

  let status;
  if (paga) status = 'paga';
  else if (anterior) status = 'anterior';
  else if (totalCentavos === 0) status = hojeISO < datas.fechamentoISO ? 'aberta' : 'fechada';
  else if (hojeISO > datas.vencimentoISO) status = 'atrasada';
  else if (hojeISO === datas.vencimentoISO) status = 'vence_hoje';
  else if (pagoCentavos > 0) status = 'parcial';
  else if (hojeISO >= datas.fechamentoISO) status = 'fechada';
  else status = 'aberta';

  return {
    itens,
    totalCentavos,
    pagoCentavos,
    restanteCentavos,
    parteEmpresaCentavos,
    status,
    datas,
    diasParaVencer: diferencaEmDias(hojeISO, datas.vencimentoISO),
  };
};

/** Status em que faz sentido confirmar pagamento. */
export const podeConfirmarPagamento = (resumo) => (
  resumo.restanteCentavos > 0 && ['fechada', 'vence_hoje', 'parcial', 'atrasada'].includes(resumo.status)
);

const PESO_URGENCIA = { atrasada: 0, vence_hoje: 1, d1: 2, d3: 3 };

/** Competências olhadas para alertas/foco: a aberta e as 2 anteriores. */
export const competenciasRelevantes = (cartao, hojeISO) => {
  const aberta = competenciaAbertaDoCartao(cartao, hojeISO);
  return [somarMeses(aberta, -2), somarMeses(aberta, -1), aberta];
};

export const alertasDeVencimento = ({ cartoes, compras, faturas, hojeISO }) => {
  const alertas = [];
  for (const cartao of Array.isArray(cartoes) ? cartoes : []) {
    if (!cartao || cartao.ativo === false) continue;
    for (const competencia of competenciasRelevantes(cartao, hojeISO)) {
      const faturaDoc = faturas?.[chaveFatura(cartao.id, competencia)];
      const resumo = resumoDaFatura({ cartao, competencia, compras, faturaDoc, hojeISO });
      if (resumo.restanteCentavos <= 0) continue;
      const dias = resumo.diasParaVencer;
      const tipo = dias < 0 ? 'atrasada' : dias === 0 ? 'vence_hoje' : dias === 1 ? 'd1' : dias <= 3 ? 'd3' : null;
      if (!tipo) continue;
      const nome = cartao.nome || cartao.apelido || 'cartão';
      const valor = formatarCentavos(resumo.restanteCentavos);
      const mensagem = {
        atrasada: `Fatura do cartão ${nome} atrasada desde ${formatarDiaMes(resumo.datas.vencimentoISO)} — ${valor}`,
        vence_hoje: `HOJE é o dia de pagar o cartão ${nome} — ${valor}`,
        d1: `Amanhã vence o cartão ${nome} — ${valor}`,
        d3: `Vence em ${dias} dias o cartão ${nome} — ${valor}`,
      }[tipo];
      alertas.push({
        cartaoId: cartao.id,
        competencia,
        tipo,
        diasParaVencer: dias,
        restanteCentavos: resumo.restanteCentavos,
        vencimentoISO: resumo.datas.vencimentoISO,
        mensagem,
      });
    }
  }
  return alertas.sort((a, b) => (
    PESO_URGENCIA[a.tipo] - PESO_URGENCIA[b.tipo] ||
    a.vencimentoISO.localeCompare(b.vencimentoISO) ||
    b.restanteCentavos - a.restanteCentavos
  ));
};

/** Fatura em foco: a competência não paga mais urgente (já fechada); senão a aberta. */
export const competenciaEmFoco = ({ cartao, compras, faturas, hojeISO }) => {
  const [anteAnterior, anterior, aberta] = competenciasRelevantes(cartao, hojeISO);
  for (const competencia of [anteAnterior, anterior]) {
    const resumo = resumoDaFatura({ cartao, competencia, compras, faturaDoc: faturas?.[chaveFatura(cartao.id, competencia)], hojeISO });
    if (podeConfirmarPagamento(resumo)) return competencia;
  }
  return aberta;
};

/** Parcela "de hoje" (na competência aberta), como o formulário de compra a entende. */
export const parcelaCorrenteDaCompra = (compra, cartao, hojeISO) => {
  if (!competenciaValida(compra?.competenciaInicial)) return Math.max(1, Math.trunc(Number(compra?.parcelaAtual) || 1));
  return Math.max(1, mesesEntre(compra.competenciaInicial, competenciaAbertaDoCartao(cartao, hojeISO)) + 1);
};

/** Soma (centavos) dos itens da competência aberta de cada cartão ativo, opcionalmente filtrando. */
export const totalCompetenciaAberta = ({ cartoes, compras, hojeISO, filtroItem = () => true }) => (
  (Array.isArray(cartoes) ? cartoes : [])
    .filter((cartao) => cartao && cartao.ativo !== false)
    .reduce((total, cartao) => total + itensDaFatura(compras, cartao.id, competenciaAbertaDoCartao(cartao, hojeISO))
      .filter(filtroItem)
      .reduce((soma, item) => soma + item.valorCentavos, 0), 0)
);

/**
 * Limite comprometido (centavos): restante das faturas não pagas da janela
 * (aberta e as 2 anteriores) + todas as parcelas de competências futuras.
 */
export const limiteBloqueadoCentavos = ({ cartao, compras, faturas, hojeISO }) => {
  const janela = competenciasRelevantes(cartao, hojeISO);
  const aberta = janela[2];
  const restanteJanela = janela.reduce((total, competencia) => total + resumoDaFatura({
    cartao, competencia, compras, faturaDoc: faturas?.[chaveFatura(cartao.id, competencia)], hojeISO,
  }).restanteCentavos, 0);
  const futuras = (Array.isArray(compras) ? compras : [])
    .filter((compra) => compra && String(compra.cartaoId) === String(cartao.id) && competenciaValida(compra.competenciaInicial))
    .reduce((total, compra) => {
      const parcelas = compra.tipo === 'parcelada' ? Math.max(1, Math.trunc(Number(compra.totalParcelas) || 1)) : 1;
      const ultima = somarMeses(compra.competenciaInicial, parcelas - 1);
      if (ultima <= aberta) return total;
      const primeiraFutura = compra.competenciaInicial > aberta ? compra.competenciaInicial : somarMeses(aberta, 1);
      return total + (mesesEntre(primeiraFutura, ultima) + 1) * toCentavos(compra.valorParcela);
    }, 0);
  return restanteJanela + futuras;
};

/** Id determinístico do pagamento (dois toques no botão geram o mesmo id). */
export const idPagamento = (cartaoId, competencia, pagamentosExistentes = []) => (
  `${cartaoId}_${competencia}_${(Array.isArray(pagamentosExistentes) ? pagamentosExistentes.length : 0) + 1}`
);

/** Adiciona pagamento em dados.faturas (imutável). Id repetido = nada muda. */
export const adicionarPagamento = (faturas, cartaoId, competencia, pagamento) => {
  const chave = chaveFatura(cartaoId, competencia);
  const atual = faturas?.[chave] || { pagamentos: [], fechamentoRealISO: null, observacao: '' };
  const pagamentos = Array.isArray(atual.pagamentos) ? atual.pagamentos : [];
  if (pagamentos.some((item) => item.id === pagamento.id)) return faturas || {};
  return { ...(faturas || {}), [chave]: { ...atual, pagamentos: [...pagamentos, pagamento] } };
};

/** Remove o último pagamento da fatura. Retorna { faturas, removido }. */
export const removerUltimoPagamento = (faturas, cartaoId, competencia) => {
  const chave = chaveFatura(cartaoId, competencia);
  const atual = faturas?.[chave];
  const pagamentos = Array.isArray(atual?.pagamentos) ? atual.pagamentos : [];
  if (!pagamentos.length) return { faturas: faturas || {}, removido: null };
  return {
    faturas: { ...faturas, [chave]: { ...atual, pagamentos: pagamentos.slice(0, -1) } },
    removido: pagamentos[pagamentos.length - 1],
  };
};

/**
 * Itens da empresa (JM) ainda não acertados numa competência. O acerto marca
 * `reembolsadoMes = competencia` na compra (mesmo campo de antes da Fase 1).
 */
export const itensJMPendentes = (compras, cartaoId, competencia, ehEmpresa = (compra) => compra?.centroCusto === CENTRO_CUSTO_EMPRESA) => (
  itensDaFatura(compras, cartaoId, competencia)
    .filter((item) => ehEmpresa(item.compra) && item.compra.reembolsadoMes !== competencia)
);
