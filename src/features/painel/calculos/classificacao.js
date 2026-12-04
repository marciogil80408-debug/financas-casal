// Classificação de registros do painel "Como estou" (puro: sem React, Firebase ou Recharts).
// Fonte da verdade: docs/PAINEL-GLOSSARIO.md (seção 2 da OS da Fase 3) e docs/PAINEL-FONTES-DE-DADOS.md.
import { CENTRO_CUSTO_EMPRESA } from '../../../utils/fatura';

export const CENTROS_PESSOAIS = ['Casa', 'Márcio', 'Joélia'];
export const CATEGORIA_SALDO_ANTERIOR = 'Saldo anterior (sem detalhe)';
/** movimentosDoceria não têm categoria: as saídas ficam numa categoria própria (não em "Outros"). */
export const CATEGORIA_CAIXA_DOCERIA = 'Despesas da Doceria (caixa)';

/** Fontes de registro reconhecidas pelo painel. */
export const FONTES = Object.freeze({
  compra: 'comprasCartao',
  movimentoCartao: 'movimentosCartoes',
  movimentoDoceria: 'movimentosDoceria',
  extrato: 'extratoRendas',
  pagamentoFatura: 'pagamentosFatura',
  acertoJM: 'acertosJM',
});

/** Adivinha a fonte de um registro cru quando ela não é informada. */
export const detectarFonte = (registro) => {
  if (!registro || typeof registro !== 'object') return null;
  if (registro.fonte && Object.values(FONTES).includes(registro.fonte)) return registro.fonte;
  if (Number.isFinite(Number(registro.valorCentavos)) && 'contaOrigem' in registro) return FONTES.pagamentoFatura;
  if ('competenciaInicial' in registro || 'valorParcela' in registro) return FONTES.compra;
  if (['aporte', 'rendimento', 'dividendo'].includes(registro.tipo) || ('data' in registro && registro.tipo === 'retirada')) return FONTES.extrato;
  if (['entrada', 'saida', 'retirada'].includes(registro.tipo)) return FONTES.movimentoDoceria;
  if ('cartaoId' in registro && 'valor' in registro) return FONTES.movimentoCartao;
  return null;
};

/**
 * Seção 2 — Gasto Pessoal x Gasto Empresa.
 * Compra/movimento de cartão: centro JM Docinhos = empresa; Casa, Márcio, Joélia = pessoal
 * (mesma regra de resumoDaFatura.parteEmpresaCentavos). movimentosDoceria são sempre da empresa.
 */
export const centroDe = (registro, fonte = detectarFonte(registro)) => {
  if (fonte === FONTES.movimentoDoceria) return 'empresa';
  return registro?.centroCusto === CENTRO_CUSTO_EMPRESA ? 'empresa' : 'pessoal';
};

/**
 * Seção 2 — Transferência (nunca é gasto): Acerto JM, retirada de pró-labore, aporte/retirada
 * de investimento ou cofrinho, conciliação de saldo e pagamento de fatura.
 */
export const ehTransferencia = (registro, fonte = detectarFonte(registro)) => {
  if (!registro) return false;
  switch (fonte) {
    case FONTES.acertoJM:
    case FONTES.pagamentoFatura:
      return true;
    case FONTES.movimentoDoceria:
      return registro.tipo === 'retirada';
    case FONTES.extrato:
      return registro.tipo === 'aporte' || registro.tipo === 'retirada' || registro.categoria === 'Conciliação';
    default:
      return false;
  }
};

/** Seção 2 — registro que conta como gasto (pessoal ou empresa). */
export const ehGasto = (registro, fonte = detectarFonte(registro)) => {
  if (!registro || ehTransferencia(registro, fonte)) return false;
  if (fonte === FONTES.movimentoDoceria) return registro.tipo === 'saida';
  return fonte === FONTES.compra || fonte === FONTES.movimentoCartao;
};

/** Categoria exibida no painel. */
export const categoriaDe = (registro, fonte = detectarFonte(registro)) => {
  if (fonte === FONTES.movimentoDoceria) return CATEGORIA_CAIXA_DOCERIA;
  if (registro?.origem === 'legado') return CATEGORIA_SALDO_ANTERIOR;
  return registro?.categoria || 'Outros';
};

/** Filtro de centro do painel ('todos' | 'pessoal' | 'empresa'). */
export const passaCentro = (centro, filtro = 'todos') => filtro === 'todos' || !filtro || centro === filtro;

/**
 * Filtro de titular ('todos' | 'Márcio' | 'Joélia'): titular do CARTÃO, como na tela Cartões.
 * Registros sem cartão (movimentosDoceria) só entram com 'todos'.
 */
export const passaTitular = (titular, filtro = 'todos') => filtro === 'todos' || !filtro || titular === filtro;
