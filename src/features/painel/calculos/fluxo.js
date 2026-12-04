// Fluxo do mês: Casa x Doceria JM, com transferências à parte (puro: sem React, Firebase ou Recharts).
import { CENTRO_CUSTO_EMPRESA, competenciaValida, parcelaNaCompetencia, toCentavos } from '../../../utils/fatura';
import { FONTES, ehTransferencia } from './classificacao';
import { mesDeVencimento, mesValido, totaisDoMes } from './serieMensal';

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const noMes = (data, mes) => typeof data === 'string' && data.startsWith(`${mes}-`);

/**
 * Seção 2 — renda do mês: valor informado em rendasMensais para o mês; sem valor informado,
 * usa rendaMensal de config/geral e marca como estimada. Pró-labore NÃO é somado.
 */
export const rendaDoMes = ({ dados, mes }) => {
  const informada = lista(dados?.rendasMensais)
    .filter((item) => item && item.mes === mes && Number.isFinite(Number(item.valor)) && Number(item.valor) >= 0)
    .at(-1);
  if (informada) return { centavos: toCentavos(informada.valor), estimada: false };
  return { centavos: Math.max(0, toCentavos(Number(dados?.rendaMensal) || 0)), estimada: true };
};

/** Seção 2 — transferências do mês (nunca entram em entradas ou saídas). */
export const transferenciasDoMes = ({ dados, mes }) => {
  const saida = [];
  const cartoes = lista(dados?.cartoes).filter((cartao) => cartao && cartao.ativo !== false);
  const cartaoPorId = new Map(cartoes.map((cartao) => [String(cartao.id), cartao]));
  const nomeCartao = (cartao) => cartao?.apelido || cartao?.nome || 'cartão';

  // Acerto JM: não gera registro; vem das compras JM marcadas com reembolsadoMes = competência acertada.
  const acertos = new Map();
  for (const compra of lista(dados?.comprasCartao)) {
    if (!compra || compra.centroCusto !== CENTRO_CUSTO_EMPRESA || !competenciaValida(compra.reembolsadoMes)) continue;
    const cartao = cartaoPorId.get(String(compra.cartaoId));
    if (!cartao || parcelaNaCompetencia(compra, compra.reembolsadoMes) === null) continue;
    if (mesDeVencimento(cartao, compra.reembolsadoMes) !== mes) continue;
    const chave = `${cartao.id}|${compra.reembolsadoMes}`;
    const atual = acertos.get(chave) || { tipo: 'acertoJM', de: 'Doceria JM', para: 'Casa', descricao: `Acerto JM · ${nomeCartao(cartao)}`, centavos: 0 };
    atual.centavos += toCentavos(compra.valorParcela);
    acertos.set(chave, atual);
  }
  saida.push(...acertos.values());

  for (const movimento of lista(dados?.movimentosDoceria)) {
    if (!noMes(movimento?.dataISO, mes) || !ehTransferencia(movimento, FONTES.movimentoDoceria)) continue;
    saida.push({ tipo: 'proLabore', de: 'Doceria JM', para: 'Casa', descricao: 'Retirada / Pró-labore', centavos: toCentavos(movimento.valor) });
  }

  for (const [chave, fatura] of Object.entries(dados?.faturas && typeof dados.faturas === 'object' ? dados.faturas : {})) {
    const cartao = cartaoPorId.get(String(chave).split('|')[0]);
    for (const pagamento of lista(fatura?.pagamentos)) {
      if (!noMes(pagamento?.dataISO, mes)) continue;
      saida.push({ tipo: 'pagamentoFatura', de: 'Casa', para: `Cartão ${nomeCartao(cartao)}`, descricao: 'Pagamento de fatura', centavos: Math.round(Number(pagamento.valorCentavos)) || 0 });
    }
  }

  for (const item of lista(dados?.extratoRendas)) {
    if (!noMes(item?.data, mes) || !ehTransferencia(item, FONTES.extrato)) continue;
    const centavos = toCentavos(item.valor);
    if (item.categoria === 'Conciliação') saida.push({ tipo: 'conciliacao', de: 'Ajuste de saldo', para: item.origem, descricao: 'Conciliação de saldo', centavos });
    else if (item.tipo === 'aporte') saida.push({ tipo: 'aporte', de: 'Casa', para: item.origem, descricao: 'Aporte', centavos });
    else saida.push({ tipo: 'retirada', de: item.origem, para: 'Casa', descricao: 'Retirada', centavos });
  }
  return saida;
};

/**
 * Seção 2 — fluxo do mês.
 * Casa: entradas = renda do mês; saídas = gastos pessoais. Doceria: entradas = movimentosDoceria entrada;
 * saídas = movimentosDoceria saida + parcelas JM do cartão. Transferências listadas à parte.
 */
export const fluxoDoMes = ({ dados, mes }) => {
  if (!mesValido(mes)) throw new Error(`Mês inválido: ${mes}`);
  const renda = rendaDoMes({ dados, mes });
  const totais = totaisDoMes({ dados, mes });
  const entradasDoceria = lista(dados?.movimentosDoceria)
    .filter((movimento) => movimento?.tipo === 'entrada' && noMes(movimento.dataISO, mes))
    .reduce((soma, movimento) => soma + toCentavos(movimento.valor), 0);
  return {
    mes,
    rendaEstimada: renda.estimada,
    casa: { entradas: renda.centavos, saidas: totais.pessoalCentavos, saldo: renda.centavos - totais.pessoalCentavos },
    doceria: { entradas: entradasDoceria, saidas: totais.empresaCentavos, saldo: entradasDoceria - totais.empresaCentavos },
    transferencias: transferenciasDoMes({ dados, mes }),
  };
};
