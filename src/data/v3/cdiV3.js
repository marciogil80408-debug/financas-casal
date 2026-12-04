// CDI no v3: idempotente por data. Puro — a transação (firestoreIo.aplicarCDIv3) lê os documentos,
// chama planejarCDIv3 e grava o que ele devolver. Duas travas:
//   1) config/cdi.ultimaDataProcessada >= hoje  -> nada;
//   2) rendimentosCDI/{hoje} já existe            -> nada.
// Dois aparelhos ao mesmo tempo: o Firestore refaz a transação do segundo, que relê as travas e sai.
import { calcularRendimentoCDI } from '../../features/contas/rendimentoCDI';
import { CAMPO_POS, COLECAO_CONFIG, COLECAO_RENDIMENTOS_CDI, ID_CDI, ID_GERAL } from './esquema';

const maisRecente = (a, b) => ([a, b].filter((data) => typeof data === 'string' && data).sort().pop() || '');

/**
 * @param {{
 *   geral: object, contas: Record<string, object>, cofrinhos: object[], comprasCartao: object[],
 *   cdi: object | null, extratoJaTemHoje: boolean, rendimentoDeHojeExiste: boolean,
 *   hoje: string, menorPosExtrato: number | null, email: string, agoraISO: string
 * }} entrada
 * @returns {{ acao: 'nada', motivo: string } | { acao: 'gravar', resultado: object, escritas: object[] }}
 */
export const planejarCDIv3 = ({
  geral, contas, cofrinhos, comprasCartao, cdi, extratoJaTemHoje, rendimentoDeHojeExiste,
  hoje, menorPosExtrato, email, agoraISO,
}) => {
  const ultimaProcessada = maisRecente(cdi?.ultimaDataProcessada, geral?.ultimaAtualizacaoCDI);
  if (cdi?.ultimaDataProcessada && cdi.ultimaDataProcessada >= hoje) return { acao: 'nada', motivo: 'ja_processado_hoje' };
  if (rendimentoDeHojeExiste) return { acao: 'nada', motivo: 'rendimento_de_hoje_existe' };

  const dados = {
    ...geral,
    contas,
    cofrinhosExtras: cofrinhos,
    comprasCartao,
    extratoRendas: extratoJaTemHoje ? [{ id: `cdi-${hoje}` }] : [],
  };
  const resultado = calcularRendimentoCDI({ dados, deISO: ultimaProcessada, ateISO: hoje });
  if (resultado.semMudanca) return { acao: 'nada', motivo: 'sem_dia_util' };

  const escritas = [];
  for (const [id, saldo] of Object.entries(resultado.atualizacoes)) {
    if (contas[id]?.saldo !== saldo) escritas.push({ tipo: 'update', colecao: 'contas', id, campos: [{ caminho: ['saldo'], valor: saldo }] });
  }
  const camposGeral = Object.entries(resultado.camposDerivados)
    .filter(([campo, valor]) => geral?.[campo] !== valor)
    .map(([campo, valor]) => ({ caminho: [campo], valor }));
  if (camposGeral.length) escritas.push({ tipo: 'update', colecao: COLECAO_CONFIG, id: ID_GERAL, campos: camposGeral });
  resultado.efeitosExtras.cofrinhos.forEach(({ id, saldo }, indice) => {
    if (cofrinhos[indice]?.saldo !== saldo) escritas.push({ tipo: 'update', colecao: 'cofrinhos', id: String(id), campos: [{ caminho: ['saldo'], valor: saldo }] });
  });
  const linha = resultado.efeitosExtras.linhaExtrato;
  if (linha) {
    // extratoRendas é mais-novo-primeiro: a linha nova entra antes da primeira (menor _pos - 1).
    escritas.push({ tipo: 'set', colecao: 'extratoRendas', id: linha.id, dados: { ...linha, [CAMPO_POS]: Number.isFinite(menorPosExtrato) ? menorPosExtrato - 1 : 0 } });
  }
  escritas.push({
    tipo: 'set',
    colecao: COLECAO_RENDIMENTOS_CDI,
    id: hoje,
    dados: {
      data: hoje,
      deISO: ultimaProcessada,
      diasUteis: resultado.diasUteis,
      selicUsada: resultado.efeitosExtras.selic,
      percentuais: resultado.efeitosExtras.percentuais,
      ganhosPorConta: resultado.efeitosExtras.ganhos,
      ganhosCofrinhos: resultado.efeitosExtras.ganhosCofrinhos.map(({ id, ganho }) => ({ id: String(id), ganho })),
      linhaExtrato: linha ? linha.id : null,
      por: email,
      criadoEm: agoraISO,
    },
  });
  escritas.push({ tipo: 'set', colecao: COLECAO_CONFIG, id: ID_CDI, dados: { ultimaDataProcessada: hoje } });
  return { acao: 'gravar', resultado, escritas };
};
