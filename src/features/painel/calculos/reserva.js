// Reserva pessoal do casal (puro: sem React, Firebase ou Recharts).
// EXTRAÍDO da tela Início (antes em InicioTab.jsx) sem mudar a conta.
import { fromCentavos, toCentavos } from '../../../utils/fatura';

export const META_RESERVA_PESSOAL = 20000;
export const META_NUBANK = 5000;

/**
 * Seção 2 — reserva pessoal: PicPay Márcio 121% + Nubank Márcio + Nubank Joélia contra a meta de
 * R$ 20.000 (percentual limitado a 100%), e quanto falta em cada Nubank para a meta de R$ 5.000.
 * Valores em centavos; `percentual` de 0 a 100.
 */
export const progressoReserva = ({ dados }) => {
  const contas = dados?.contas || {};
  const saldoCentavos = (id) => toCentavos(Number(contas[id]?.saldo) || 0);
  const picpayMarcio121Centavos = saldoCentavos('picpayMarcio121');
  const nubankMarcioCentavos = saldoCentavos('nubankMarcio');
  const nubankJoeliaCentavos = saldoCentavos('nubankJoelia');
  const metaCentavos = toCentavos(META_RESERVA_PESSOAL);
  const metaNubankCentavos = toCentavos(META_NUBANK);
  const totalCentavos = picpayMarcio121Centavos + nubankMarcioCentavos + nubankJoeliaCentavos;
  return {
    metaCentavos,
    totalCentavos,
    percentual: Math.min(100, fromCentavos(totalCentavos) / META_RESERVA_PESSOAL * 100),
    faltamCentavos: Math.max(0, metaCentavos - totalCentavos),
    metaNubankCentavos,
    nubankMarcio: { saldoCentavos: nubankMarcioCentavos, faltamCentavos: Math.max(0, metaNubankCentavos - nubankMarcioCentavos) },
    nubankJoelia: { saldoCentavos: nubankJoeliaCentavos, faltamCentavos: Math.max(0, metaNubankCentavos - nubankJoeliaCentavos) },
  };
};
