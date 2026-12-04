// Uso de limite por cartão (puro: sem React, Firebase ou Recharts).
// EXTRAÍDO da tela Cartões (antes dentro de resumoCartao/renderCartao em CartoesTab.jsx) sem mudar a conta.
import { competenciaValida, competenciasRelevantes, limiteBloqueadoCentavos, toCentavos } from '../../../utils/fatura';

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

/**
 * Compras agrupadas por cartão (String(id)), memorizadas pela referência de `dados`.
 * As funções de fatura já filtram por cartaoId; entregar só as do cartão dá o mesmo resultado
 * sem varrer todas as compras para cada cartão/competência (desempenho, C4).
 */
const cacheComprasPorCartao = new WeakMap();
export const comprasPorCartao = (dados) => {
  if (dados && typeof dados === 'object' && cacheComprasPorCartao.has(dados)) return cacheComprasPorCartao.get(dados);
  const mapa = new Map();
  for (const compra of Array.isArray(dados?.comprasCartao) ? dados.comprasCartao : []) {
    if (!compra) continue;
    const chave = String(compra.cartaoId);
    if (!mapa.has(chave)) mapa.set(chave, []);
    mapa.get(chave).push(compra);
  }
  if (dados && typeof dados === 'object') cacheComprasPorCartao.set(dados, mapa);
  return mapa;
};

/**
 * Compras do cartão que ainda têm parcela na janela de faturas (2 anteriores + aberta) ou depois dela.
 * Uma compra cuja última parcela é anterior à janela não entra em nenhum resumoDaFatura da janela
 * (parcelaNaCompetencia = null) nem nas parcelas futuras (última <= aberta) — e compra com competência
 * inválida também não. Por isso limiteBloqueadoCentavos e alertasDeVencimento dão exatamente o mesmo
 * resultado com esta lista, varrendo bem menos itens (desempenho, C4). Memorizado por dados + cartão + hoje.
 */
const cacheRelevantes = new WeakMap();
/** 'AAAA-MM' válido → índice inteiro de mês (ordem igual à comparação de texto; mesma conta de somarMeses). */
const indiceDoMes = (mes) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1;
export const comprasRelevantesDoCartao = (dados, cartao, hojeISO) => {
  const podeGuardar = dados && typeof dados === 'object';
  const chave = `${String(cartao?.id)}|${hojeISO}`;
  const porChave = podeGuardar ? (cacheRelevantes.get(dados) || new Map()) : null;
  if (porChave?.has(chave)) return porChave.get(chave);
  const inicioJanela = indiceDoMes(competenciasRelevantes(cartao, hojeISO)[0]);
  const relevantes = (comprasPorCartao(dados).get(String(cartao?.id)) || []).filter((compra) => {
    if (!competenciaValida(compra.competenciaInicial)) return false;
    const parcelas = compra.tipo === 'parcelada' ? Math.max(1, Math.trunc(Number(compra.totalParcelas) || 1)) : 1;
    return indiceDoMes(compra.competenciaInicial) + parcelas - 1 >= inicioJanela;
  });
  if (podeGuardar) {
    porChave.set(chave, relevantes);
    cacheRelevantes.set(dados, porChave);
  }
  return relevantes;
};

const cacheUsos = new WeakMap();
/** Seção 2 — uso de limite de todos os cartões ativos (memorizado por dados + hojeISO). */
export const usoDeLimitePorCartao = ({ dados, hojeISO }) => {
  const podeGuardar = dados && typeof dados === 'object';
  const porHoje = podeGuardar ? (cacheUsos.get(dados) || new Map()) : null;
  if (porHoje?.has(hojeISO)) return porHoje.get(hojeISO);
  const faturas = dados?.faturas && typeof dados.faturas === 'object' ? dados.faturas : {};
  const usos = (Array.isArray(dados?.cartoes) ? dados.cartoes : [])
    .filter((cartao) => cartao && cartao.ativo !== false)
    .map((cartao) => usoDeLimiteDoCartao({ cartao, compras: comprasRelevantesDoCartao(dados, cartao, hojeISO), faturas, hojeISO }));
  if (podeGuardar) {
    porHoje.set(hojeISO, usos);
    cacheUsos.set(dados, porHoje);
  }
  return usos;
};
