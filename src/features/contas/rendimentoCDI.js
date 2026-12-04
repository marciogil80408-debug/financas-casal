// Rendimento do CDI aplicado uma vez por sessão no caminho v1 (movido de App.jsx sem mudar lógica).
import { arredondarBRL, calcularTaxaDiariaCDI, contarDiasUteisEntre } from '../../utils/simulacao';
import { INITIAL_DATA } from '../../data/normalizarDados';

// Rendimento do CDI acumulado desde a última atualização (dias úteis). Puro: lê tudo de `prev`.
export const aplicarRendimentoCDI = (prev, hoje) => {
  if (!prev.ultimaAtualizacaoCDI) return { ...prev, ultimaAtualizacaoCDI: hoje };
  const diasUteis = contarDiasUteisEntre(prev.ultimaAtualizacaoCDI, hoje);
  if (diasUteis <= 0) return prev;
  const selicAtual = Number(prev.selicAtual) || 0;
  const comprasPicPayMes = (prev.comprasCartao || []).filter((compra) => compra.dataISO?.startsWith(`${hoje.slice(0, 7)}-`) && compra.centroCusto !== 'JM Docinhos').length;
  const taxa = (saldo, percentual) => arredondarBRL((Number(saldo) || 0) * (Math.pow(1 + calcularTaxaDiariaCDI(selicAtual, percentual), diasUteis) - 1));
  const rendimentoFaixa = (saldo, limite, percentualLimite, percentualExcedente) => taxa(Math.min(Number(saldo) || 0, limite), percentualLimite) + taxa(Math.max(0, (Number(saldo) || 0) - limite), percentualExcedente);
  const contas = prev.contas || INITIAL_DATA.contas;
  const percentPicPay = contas.picpayMarcio121?.regra121CumpridaMes ? 121 : 102;
  const percentJM = comprasPicPayMes >= 10 ? 110 : 102;
  const ganhos = {
    picpayMarcio121: taxa(contas.picpayMarcio121?.saldo, percentPicPay),
    picpayJMDocinhos: taxa(contas.picpayJMDocinhos?.saldo, percentJM),
    picpayJoelia110: taxa(contas.picpayJoelia110?.saldo, 110),
    nubankMarcio: taxa(contas.nubankMarcio?.saldo, 100),
    nubankJoelia: taxa(contas.nubankJoelia?.saldo, 100),
    mercadoPago: rendimentoFaixa(contas.mercadoPago?.saldo, 20000, 105, 100),
    picpayDiaADiaDoceria: taxa(prev.picpayDiaADiaDoceria, 100),
    mercadoPagoDoceria: rendimentoFaixa(prev.mercadoPagoDoceria, 20000, 105, 100),
  };
  const extras = Array.isArray(prev.cofrinhosExtras) ? prev.cofrinhosExtras : [];
  const ganhosExtras = Object.fromEntries(extras.map((item) => [item.id, taxa(item.saldo, item.percentualCDI)]));
  const contasAtualizadas = Object.fromEntries(Object.entries(contas).map(([id, conta]) => [
    id,
    conta && typeof conta === 'object' && 'saldo' in conta ? { ...conta, saldo: arredondarBRL((Number(conta.saldo) || 0) + (ganhos[id] || 0)) } : conta,
  ]));
  const ganhoPessoalTotal = arredondarBRL(ganhos.picpayMarcio121 + ganhos.picpayJoelia110 + ganhos.nubankMarcio + ganhos.nubankJoelia + ganhos.mercadoPago + extras.filter((item) => item.categoria === 'pessoal' && item.ativo !== false).reduce((total, item) => total + (ganhosExtras[item.id] || 0), 0));
  const id = `cdi-${hoje}`;
  const jaLancado = (prev.extratoRendas || []).some((item) => item.id === id);
  return {
    ...prev,
    reservaPicPay: contasAtualizadas.picpayMarcio121.saldo,
    doceriaSaldo: contasAtualizadas.picpayJMDocinhos.saldo,
    mercadoPagoSaldo: contasAtualizadas.mercadoPago.saldo,
    nubankSaldo: arredondarBRL(contasAtualizadas.nubankMarcio.saldo + contasAtualizadas.nubankJoelia.saldo),
    picpayDiaADiaDoceria: arredondarBRL((Number(prev.picpayDiaADiaDoceria) || 0) + ganhos.picpayDiaADiaDoceria),
    mercadoPagoDoceria: arredondarBRL((Number(prev.mercadoPagoDoceria) || 0) + ganhos.mercadoPagoDoceria),
    contas: contasAtualizadas,
    cofrinhosExtras: extras.map((item) => ({ ...item, saldo: arredondarBRL((Number(item.saldo) || 0) + (ganhosExtras[item.id] || 0)) })),
    ultimaAtualizacaoCDI: hoje,
    extratoRendas: ganhoPessoalTotal > 0.01 && !jaLancado
      ? [{ id, data: hoje, tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: ganhoPessoalTotal, observacao: `${diasUteis} dia(s) útil(eis) • Selic ${selicAtual}%` }, ...(prev.extratoRendas || [])]
      : prev.extratoRendas || [],
  };
};

/**
 * Mesma conta de aplicarRendimentoCDI, separada em entradas e saídas (Fase 2, B6). Pura.
 * Usada pelo caminho v3 (transação por data); o caminho v1 continua usando aplicarRendimentoCDI acima.
 * @param {{ dados: object, deISO?: string, ateISO: string }} entrada deISO padrão = dados.ultimaAtualizacaoCDI
 * @returns {{
 *   diasUteis: number, semMudanca: boolean, apenasMarcarData: boolean,
 *   atualizacoes: Record<string, number>,        // contas.{id}.saldo novo (todas as contas com saldo)
 *   camposDerivados: Record<string, any>,          // espelhos, caixa de giro e ultimaAtualizacaoCDI
 *   efeitosExtras: { cofrinhos: Array<{ id: any, saldo: number }>, linhaExtrato: object | null,
 *                    ganhos: Record<string, number>, ganhosCofrinhos: Array<{ id: any, ganho: number }>,
 *                    percentuais: { picpayMarcio121: number, picpayJMDocinhos: number }, selic: number }
 * }}
 */
export const calcularRendimentoCDI = ({ dados, deISO = dados?.ultimaAtualizacaoCDI, ateISO }) => {
  const vazio = { cofrinhos: [], linhaExtrato: null, ganhos: {}, ganhosCofrinhos: [], percentuais: {}, selic: Number(dados?.selicAtual) || 0 };
  if (!deISO) {
    return { diasUteis: 0, semMudanca: false, apenasMarcarData: true, atualizacoes: {}, camposDerivados: { ultimaAtualizacaoCDI: ateISO }, efeitosExtras: vazio };
  }
  const diasUteis = contarDiasUteisEntre(deISO, ateISO);
  if (diasUteis <= 0) {
    return { diasUteis: 0, semMudanca: true, apenasMarcarData: false, atualizacoes: {}, camposDerivados: {}, efeitosExtras: vazio };
  }
  const selicAtual = Number(dados.selicAtual) || 0;
  const comprasPicPayMes = (dados.comprasCartao || []).filter((compra) => compra.dataISO?.startsWith(`${ateISO.slice(0, 7)}-`) && compra.centroCusto !== 'JM Docinhos').length;
  const taxa = (saldo, percentual) => arredondarBRL((Number(saldo) || 0) * (Math.pow(1 + calcularTaxaDiariaCDI(selicAtual, percentual), diasUteis) - 1));
  const rendimentoFaixa = (saldo, limite, percentualLimite, percentualExcedente) => taxa(Math.min(Number(saldo) || 0, limite), percentualLimite) + taxa(Math.max(0, (Number(saldo) || 0) - limite), percentualExcedente);
  const contas = dados.contas || INITIAL_DATA.contas;
  const percentPicPay = contas.picpayMarcio121?.regra121CumpridaMes ? 121 : 102;
  const percentJM = comprasPicPayMes >= 10 ? 110 : 102;
  const ganhos = {
    picpayMarcio121: taxa(contas.picpayMarcio121?.saldo, percentPicPay),
    picpayJMDocinhos: taxa(contas.picpayJMDocinhos?.saldo, percentJM),
    picpayJoelia110: taxa(contas.picpayJoelia110?.saldo, 110),
    nubankMarcio: taxa(contas.nubankMarcio?.saldo, 100),
    nubankJoelia: taxa(contas.nubankJoelia?.saldo, 100),
    mercadoPago: rendimentoFaixa(contas.mercadoPago?.saldo, 20000, 105, 100),
    picpayDiaADiaDoceria: taxa(dados.picpayDiaADiaDoceria, 100),
    mercadoPagoDoceria: rendimentoFaixa(dados.mercadoPagoDoceria, 20000, 105, 100),
  };
  const extras = Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : [];
  const ganhosExtras = Object.fromEntries(extras.map((item) => [item.id, taxa(item.saldo, item.percentualCDI)]));
  const atualizacoes = Object.fromEntries(Object.entries(contas)
    .filter(([, conta]) => conta && typeof conta === 'object' && 'saldo' in conta)
    .map(([id, conta]) => [id, arredondarBRL((Number(conta.saldo) || 0) + (ganhos[id] || 0))]));
  const ganhoPessoalTotal = arredondarBRL(ganhos.picpayMarcio121 + ganhos.picpayJoelia110 + ganhos.nubankMarcio + ganhos.nubankJoelia + ganhos.mercadoPago + extras.filter((item) => item.categoria === 'pessoal' && item.ativo !== false).reduce((total, item) => total + (ganhosExtras[item.id] || 0), 0));
  const id = `cdi-${ateISO}`;
  const jaLancado = (dados.extratoRendas || []).some((item) => item.id === id);
  return {
    diasUteis,
    semMudanca: false,
    apenasMarcarData: false,
    atualizacoes,
    camposDerivados: {
      reservaPicPay: atualizacoes.picpayMarcio121,
      doceriaSaldo: atualizacoes.picpayJMDocinhos,
      mercadoPagoSaldo: atualizacoes.mercadoPago,
      nubankSaldo: arredondarBRL(atualizacoes.nubankMarcio + atualizacoes.nubankJoelia),
      picpayDiaADiaDoceria: arredondarBRL((Number(dados.picpayDiaADiaDoceria) || 0) + ganhos.picpayDiaADiaDoceria),
      mercadoPagoDoceria: arredondarBRL((Number(dados.mercadoPagoDoceria) || 0) + ganhos.mercadoPagoDoceria),
      ultimaAtualizacaoCDI: ateISO,
    },
    efeitosExtras: {
      cofrinhos: extras.map((item) => ({ id: item.id, saldo: arredondarBRL((Number(item.saldo) || 0) + (ganhosExtras[item.id] || 0)) })),
      ganhosCofrinhos: extras.map((item) => ({ id: item.id, ganho: ganhosExtras[item.id] || 0 })),
      linhaExtrato: ganhoPessoalTotal > 0.01 && !jaLancado
        ? { id, data: ateISO, tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: ganhoPessoalTotal, observacao: `${diasUteis} dia(s) útil(eis) • Selic ${selicAtual}%` }
        : null,
      ganhos,
      percentuais: { picpayMarcio121: percentPicPay, picpayJMDocinhos: percentJM },
      selic: selicAtual,
    },
  };
};

/** Aplica o resultado de calcularRendimentoCDI em `dados` (mesmo resultado de aplicarRendimentoCDI). */
export const aplicarResultadoCDI = (prev, resultado) => {
  if (resultado.semMudanca) return prev;
  if (resultado.apenasMarcarData) return { ...prev, ...resultado.camposDerivados };
  const contas = prev.contas || INITIAL_DATA.contas;
  const extras = Array.isArray(prev.cofrinhosExtras) ? prev.cofrinhosExtras : [];
  const { cofrinhos, linhaExtrato } = resultado.efeitosExtras;
  return {
    ...prev,
    ...resultado.camposDerivados,
    contas: Object.fromEntries(Object.entries(contas).map(([id, conta]) => [
      id,
      id in resultado.atualizacoes ? { ...conta, saldo: resultado.atualizacoes[id] } : conta,
    ])),
    cofrinhosExtras: extras.map((item, indice) => ({ ...item, saldo: cofrinhos[indice].saldo })),
    extratoRendas: linhaExtrato ? [linhaExtrato, ...(prev.extratoRendas || [])] : prev.extratoRendas || [],
  };
};
