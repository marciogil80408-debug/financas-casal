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
