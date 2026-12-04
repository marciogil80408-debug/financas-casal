// Qualidade dos dados do painel (puro: sem React, Firebase ou Recharts).
import { FONTES } from './classificacao';
import { lancamentosDeGasto } from './serieMensal';

const lista = (valor) => (Array.isArray(valor) ? valor : []);
const REGEX_DATA = /^\d{4}-\d{2}-\d{2}/;
const mesMaisAntigo = (datas) => {
  const meses = datas.filter((data) => typeof data === 'string' && REGEX_DATA.test(data)).map((data) => data.slice(0, 7)).sort();
  return meses[0] || null;
};
const plural = (n, singular, pluralTexto) => `${n} ${n === 1 ? singular : pluralTexto}`;

/**
 * Histórico disponível e avisos.
 * historicoDesde: mês mais antigo com gasto (AAAA-MM) ou null.
 * porOrigem: mês mais antigo de cada origem (inclui as que não são gasto).
 * comprasSemCategoria: lançamentos de gasto em "Outros" (a normalização joga categoria ausente/inválida lá).
 * legadosSemDetalhe: "Saldo anterior" + movimentosCartoes antigos sem competência.
 */
export const qualidadeDosDados = ({ dados }) => {
  const { lancamentos, ignorados } = lancamentosDeGasto(dados);
  const meses = [...new Set(lancamentos.map((item) => item.mes))].sort();
  const compras = lista(dados?.comprasCartao);
  const lancamentosUnicos = lancamentos.filter((item) => item.parcela === 1);
  const comprasSemCategoria = lancamentosUnicos.filter((item) => item.fonte !== FONTES.movimentoDoceria && item.categoria === 'Outros').length;
  const saldosAnteriores = compras.filter((compra) => compra?.origem === 'legado').length;
  const movimentosAntigos = lancamentosUnicos.filter((item) => item.legadoSemCompetencia).length;
  const antigosSemCategoria = lancamentosUnicos.filter((item) => item.legadoSemCompetencia && item.categoria === 'Outros').length;
  const cartoesComSaldoAnterior = new Set(compras.filter((compra) => compra?.origem === 'legado').map((compra) => String(compra.cartaoId)));
  const sobreposicao = lancamentosUnicos.some((item) => item.legadoSemCompetencia && cartoesComSaldoAnterior.has(String(item.cartaoId)));
  const pagamentos = Object.values(dados?.faturas && typeof dados.faturas === 'object' ? dados.faturas : {})
    .flatMap((fatura) => lista(fatura?.pagamentos).map((pagamento) => pagamento?.dataISO));

  const avisos = [];
  if (antigosSemCategoria) avisos.push(`${plural(antigosSemCategoria, 'lançamento antigo sem categoria', 'lançamentos antigos sem categoria')} (contados em "Outros")`);
  if (movimentosAntigos) avisos.push(`${plural(movimentosAntigos, 'lançamento antigo', 'lançamentos antigos')} sem fatura: contados no mês da compra`);
  if (saldosAnteriores) avisos.push(`${plural(saldosAnteriores, 'cartão com', 'cartões com')} "Saldo anterior (sem detalhe)" da Fase 1`);
  if (sobreposicao) avisos.push('Há lançamentos antigos e "Saldo anterior" no mesmo cartão: podem se sobrepor');
  if (ignorados.cartaoInexistente) avisos.push(`${plural(ignorados.cartaoInexistente, 'lançamento ignorado', 'lançamentos ignorados')} (cartão removido ou desativado)`);

  return {
    historicoDesde: meses[0] || null,
    mesesComRegistro: meses.length,
    comprasSemCategoria,
    legadosSemDetalhe: saldosAnteriores + movimentosAntigos,
    porOrigem: {
      comprasCartao: lista(dados?.comprasCartao).reduce((menor, compra) => {
        const mes = typeof compra?.competenciaInicial === 'string' ? compra.competenciaInicial : null;
        return mes && (!menor || mes < menor) ? mes : menor;
      }, null),
      movimentosCartoes: mesMaisAntigo(lista(dados?.movimentosCartoes).map((item) => item?.dataISO)),
      movimentosDoceria: mesMaisAntigo(lista(dados?.movimentosDoceria).map((item) => item?.dataISO)),
      extratoRendas: mesMaisAntigo(lista(dados?.extratoRendas).map((item) => item?.data)),
      pagamentosFatura: mesMaisAntigo(pagamentos),
    },
    avisos,
  };
};
