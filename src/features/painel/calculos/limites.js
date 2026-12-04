// Uso de limite por cartão (puro: sem React, Firebase ou Recharts).
// EXTRAÍDO da tela Cartões (antes dentro de resumoCartao/renderCartao em CartoesTab.jsx) sem mudar a conta.
import { limiteBloqueadoCentavos, toCentavos } from '../../../utils/fatura';

/** Seção 2 — faixas de uso de limite, as mesmas da tela Cartões. */
export const FAIXA_ATENCAO = 70;
export const FAIXA_CRITICO = 90;

export const faixaDeUso = (percentual) => (
  percentual >= FAIXA_CRITICO ? 'critico' : percentual >= FAIXA_ATENCAO ? 'atencao' : 'ok'
);

/** Saldo antigo do cartão ainda não migrado para o ciclo real (centavos). */
export const saldoLegadoNaoMigradoCentavos = (cartao) => (
  cartao?.legadoMigrado ? 0 : toCentavos(Math.max(0, (Number(cartao?.gasto) || 0) - (Number(cartao?.gastoComprasNovasMes) || 0)))
);

/**
 * Uso de limite de UM cartão: bloqueado = saldo legado não migrado + limiteBloqueadoCentavos
 * (faturas não pagas da janela + parcelas futuras). Limite 0 com algo bloqueado = 100%.
 */
export const usoDeLimiteDoCartao = ({ cartao, compras, faturas, hojeISO }) => {
  const legadoCentavos = saldoLegadoNaoMigradoCentavos(cartao);
  const bloqueadoCentavos = legadoCentavos + limiteBloqueadoCentavos({ cartao, compras, faturas, hojeISO });
  const limiteCentavos = toCentavos(Number(cartao?.limiteTotal ?? cartao?.meta) || 0);
  const percentual = limiteCentavos > 0
    ? (bloqueadoCentavos / limiteCentavos) * 100
    : bloqueadoCentavos > 0 ? 100 : 0;
  return {
    cartaoId: cartao?.id,
    nome: cartao?.apelido || cartao?.nome || `${cartao?.modelo || 'Cartão'} • ${cartao?.titular || ''}`,
    banco: cartao?.modelo || 'Outros',
    titular: cartao?.titular || null,
    limiteCentavos,
    legadoCentavos,
    bloqueadoCentavos,
    disponivelCentavos: Math.max(0, limiteCentavos - bloqueadoCentavos),
    percentual,
    faixa: faixaDeUso(percentual),
  };
};

/** Seção 2 — uso de limite de todos os cartões ativos. */
export const usoDeLimitePorCartao = ({ dados, hojeISO }) => {
  const compras = Array.isArray(dados?.comprasCartao) ? dados.comprasCartao : [];
  const faturas = dados?.faturas && typeof dados.faturas === 'object' ? dados.faturas : {};
  return (Array.isArray(dados?.cartoes) ? dados.cartoes : [])
    .filter((cartao) => cartao && cartao.ativo !== false)
    .map((cartao) => usoDeLimiteDoCartao({ cartao, compras, faturas, hojeISO }));
};
