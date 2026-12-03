// Migração de dados para o schema v2 (ciclo real da fatura). Pura e IDEMPOTENTE:
// rodar duas vezes não muda nada na segunda (retorna mudou: false e o mesmo objeto).
// Só ADICIONA campos: nunca apaga nem altera parcelaAtual, dataISO ou outros campos.

import { somarMeses } from './datas';
import { competenciaAbertaDoCartao, competenciaDaCompra, competenciaValida, toCentavos, fromCentavos } from './fatura';

export const VERSAO_SCHEMA_ATUAL = 2;

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const ehCartaoEmpresa = (cartao) => /JM Docinhos|Doceria/i.test(`${cartao?.nome || ''} ${cartao?.funcao || ''} ${cartao?.tag || ''}`);

/** Saldo de fatura antigo sem compras detalhadas (mesma conta que o app fazia). */
export const saldoLegadoDoCartao = (cartao) => Math.max(0, (Number(cartao?.gasto) || 0) - (Number(cartao?.gastoComprasNovasMes) || 0));

/** Competência inicial de uma compra registrada hoje (parcelada: recua parcelaAtual - 1 meses). */
export const competenciaInicialParaCompra = (compra, cartao, hojeISO) => {
  if (compra?.tipo === 'parcelada') {
    const parcelaAtual = Math.max(1, Math.trunc(Number(compra.parcelaAtual) || 1));
    return somarMeses(competenciaAbertaDoCartao(cartao, hojeISO), -(parcelaAtual - 1));
  }
  const data = REGEX_DATA.test(String(compra?.dataISO || '')) ? compra.dataISO : hojeISO;
  return competenciaDaCompra(data, cartao?.diaFechamento);
};

export const migrarDadosV2 = (dados, hojeISO) => {
  if (!dados || typeof dados !== 'object') return { dados, mudou: false };
  let mudou = false;
  const resultado = { ...dados };

  if (resultado.versaoSchema === undefined || resultado.versaoSchema === null) {
    resultado.versaoSchema = VERSAO_SCHEMA_ATUAL;
    mudou = true;
  }

  const cartoes = Array.isArray(dados.cartoes) ? dados.cartoes : [];
  const cartaoPorId = new Map(cartoes.map((cartao) => [String(cartao?.id), cartao]));
  const comprasOriginais = Array.isArray(dados.comprasCartao) ? dados.comprasCartao : [];

  let comprasMudaram = false;
  const compras = comprasOriginais.map((compra) => {
    if (!compra || typeof compra !== 'object' || competenciaValida(compra.competenciaInicial)) return compra;
    comprasMudaram = true;
    const cartao = cartaoPorId.get(String(compra.cartaoId)) || { diaFechamento: 1 };
    return { ...compra, competenciaInicial: competenciaInicialParaCompra(compra, cartao, hojeISO) };
  });

  let cartoesMudaram = false;
  const comprasLegado = [];
  const cartoesMigrados = cartoes.map((cartaoOriginal) => {
    if (!cartaoOriginal || typeof cartaoOriginal !== 'object') return cartaoOriginal;
    let cartao = cartaoOriginal;
    // Marco do início do controle v2: competências anteriores são histórico pré-Fase 1
    // (já pagas no banco) e não devem gerar cobrança nem alerta de atraso.
    if (!competenciaValida(cartao.inicioCicloV2)) {
      cartao = { ...cartao, inicioCicloV2: competenciaAbertaDoCartao(cartao, hojeISO) };
      cartoesMudaram = true;
    }
    if (cartao.ativo === false || cartao.legadoMigrado === true) return cartao;
    const legado = saldoLegadoDoCartao(cartao);
    if (toCentavos(legado) <= 0) return cartao;
    const id = `legado-${cartao.id}`;
    if (!compras.some((compra) => compra?.id === id)) {
      comprasLegado.push({
        id,
        cartaoId: cartao.id,
        origem: 'legado',
        descricao: 'Saldo anterior (antes da Fase 1)',
        tipo: 'avista',
        valorParcela: fromCentavos(toCentavos(legado)),
        parcelaAtual: 1,
        totalParcelas: 1,
        competenciaInicial: competenciaAbertaDoCartao(cartao, hojeISO),
        // Decisão do Márcio: cartões da empresa mantêm o saldo antigo como JM Docinhos,
        // para o total pessoal continuar igual ao de antes.
        centroCusto: ehCartaoEmpresa(cartao) ? 'JM Docinhos' : 'Casa',
        categoria: 'Outros',
        dataISO: hojeISO,
        reembolsadoMes: '',
      });
    }
    cartoesMudaram = true;
    return { ...cartao, legadoMigrado: true };
  });

  if (comprasMudaram || comprasLegado.length) {
    resultado.comprasCartao = [...compras, ...comprasLegado];
    mudou = true;
  }
  if (cartoesMudaram) {
    resultado.cartoes = cartoesMigrados;
    mudou = true;
  }
  if (!resultado.faturas || typeof resultado.faturas !== 'object' || Array.isArray(resultado.faturas)) {
    resultado.faturas = {};
    mudou = true;
  }
  if (!Number.isFinite(resultado.rev)) {
    resultado.rev = Number.isFinite(Number(resultado.rev)) && resultado.rev !== null && resultado.rev !== '' ? Number(resultado.rev) : 0;
    mudou = true;
  }

  return mudou ? { dados: resultado, mudou } : { dados, mudou };
};
