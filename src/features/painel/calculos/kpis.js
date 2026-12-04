// KPIs do painel "Como estou" e o resumo compacto da Início, já formatados e mascarados.
// Módulo leve (só indicadores): a Início importa daqui sem puxar gráficos, categorias ou projeção.
// Puro: sem React, Firebase ou Recharts.
import { formatarCentavos } from '../../../utils/fatura';
import { hojeISO as hojeLocalISO, mesDe, nomeDoMes } from '../../../utils/datas';
import { indicadoresComoEstou } from './indicadores';

export const MASCARA_VALOR = 'R$ •••••';

// Mesmo texto de formatarPercentualBR (toLocaleString pt-BR + '%'), com Intl.NumberFormat reaproveitado:
// toLocaleString cria um formatador a cada chamada e o painel formata centenas de percentuais (C4).
const formatadoresPercentual = new Map();
const formatarPercentual = (numero, casas) => {
  if (!formatadoresPercentual.has(casas)) {
    formatadoresPercentual.set(casas, new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }));
  }
  return `${formatadoresPercentual.get(casas).format(Number(numero || 0))}%`;
};

export const TEXTO_SAUDE = {
  verde: { texto: 'Tudo em dia', icone: 'ok' },
  amarelo: { texto: 'Atenção', icone: 'atencao' },
  vermelho: { texto: 'Crítico', icone: 'critico' },
};

/** Formatadores do painel; com ocultarSaldos todo valor em reais vira R$ •••••. Percentual fica visível. */
export const criarFormatadores = (ocultarSaldos) => {
  const valor = (centavos) => (ocultarSaldos ? MASCARA_VALOR : formatarCentavos(centavos));
  return {
    valor,
    /** Eixo e tooltip dos gráficos recebem reais (número), não centavos. Eixo compacto: R$ 850 / R$ 1,2 mil. */
    eixo: (reais) => {
      if (ocultarSaldos) return '•••';
      const numero = Number(reais) || 0;
      return Math.abs(numero) < 1000
        ? `R$ ${Math.round(numero)}`
        : `R$ ${(numero / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} mil`;
    },
    tooltip: (reais) => (ocultarSaldos ? MASCARA_VALOR : formatarCentavos(Math.round(Number(reais || 0) * 100))),
    percentual: (numero, casas = 1) => (numero === null || numero === undefined || !Number.isFinite(numero) ? '—' : formatarPercentual(numero, casas)),
  };
};

const plural = (n, palavra) => `${n} ${palavra}${n === 1 ? '' : 's'}`;

/** Os quatro KPIs do mês (taxa de poupança, sobra, reserva, saúde) a partir dos indicadores. */
export const montarKpis = ({ ind, fmt, nomeMes }) => {
  const sobraNegativa = ind.sobraCentavos < 0;
  const saudeGeral = ind.saude.geral ? TEXTO_SAUDE[ind.saude.geral] : null;
  const { contagem } = ind.saude;
  const contagemTexto = `${contagem.verde} em dia · ${contagem.amarelo} em atenção · ${contagem.vermelho} crítico${contagem.vermelho === 1 ? '' : 's'}`;
  return {
    taxaPoupanca: {
      titulo: 'Taxa de poupança',
      valor: fmt.percentual(ind.taxaPoupanca),
      negativa: ind.taxaPoupanca !== null && ind.taxaPoupanca < 0,
      rendaEstimada: ind.rendaEstimada,
      rendaTexto: `Renda deste mês: ${fmt.valor(ind.rendaCentavos)}${ind.rendaEstimada ? ' (estimada)' : ' (informada)'}`,
      acaoRendaTexto: ind.rendaEstimada ? 'Informar renda real' : 'Corrigir renda real',
      gastosTexto: `Gastos pessoais: ${fmt.valor(ind.gastosPessoaisCentavos)}`,
      proLaboreTexto: ind.proLaboreRecebidoCentavos > 0 ? `Pró-labore recebido (não somado à renda): ${fmt.valor(ind.proLaboreRecebidoCentavos)}` : '',
      ariaLabel: `Taxa de poupança de ${nomeMes}: ${fmt.percentual(ind.taxaPoupanca)}${ind.rendaEstimada ? ', com renda estimada' : ', com renda informada'}`,
    },
    sobra: {
      titulo: 'Sobra para investir',
      valor: sobraNegativa ? `Faltaram ${fmt.valor(-ind.sobraCentavos)}` : fmt.valor(ind.sobraCentavos),
      negativa: sobraNegativa,
      metaTexto: `Meta de aporte: ${fmt.valor(ind.metaAporteCentavos)}`,
      aportadoTexto: `Já aportado: ${fmt.valor(ind.aportadoCentavos)}`,
      aindaCabeTexto: `Ainda cabe aportar: ${fmt.valor(ind.aindaCabeCentavos)}`,
      ariaLabel: `Sobra para investir em ${nomeMes}: ${sobraNegativa ? `faltaram ${fmt.valor(-ind.sobraCentavos)}` : fmt.valor(ind.sobraCentavos)}`,
    },
    reserva: {
      titulo: 'Reserva pessoal',
      percentual: ind.reserva.percentual,
      percentualTexto: fmt.percentual(ind.reserva.percentual),
      saldoTexto: `Saldo considerado: ${fmt.valor(ind.reserva.totalCentavos)}`,
      faltamTexto: `Faltam ${fmt.valor(ind.reserva.faltamCentavos)}`,
      metaTexto: `Meta de ${fmt.valor(ind.reserva.metaCentavos)}`,
      ariaLabel: `Reserva pessoal: ${fmt.percentual(ind.reserva.percentual)} da meta`,
    },
    saude: {
      titulo: 'Saúde das faturas',
      nivel: ind.saude.geral,
      texto: saudeGeral ? saudeGeral.texto : 'Nenhum cartão ativo',
      icone: saudeGeral ? saudeGeral.icone : 'vazio',
      contagemTexto,
      porCartao: ind.saude.porCartao.map((item) => ({
        cartaoId: item.cartaoId,
        nome: item.nome,
        banco: item.banco,
        nivel: item.nivel,
        texto: TEXTO_SAUDE[item.nivel].texto,
        icone: TEXTO_SAUDE[item.nivel].icone,
        motivos: item.motivos.join(' · ') || 'Sem pendências',
      })),
      ariaLabel: saudeGeral
        ? `Saúde das faturas: ${saudeGeral.texto}. ${contagem.verde} em dia, ${contagem.amarelo} em atenção, ${plural(contagem.vermelho, 'crítico')}`
        : 'Saúde das faturas: nenhum cartão ativo',
    },
  };
};

/**
 * Resumo compacto da Início (mês atual, sem filtros): taxa de poupança, sobra do mês e semáforo
 * de saúde das faturas. Mesmos números do painel; valores mascarados quando o olho está fechado.
 */
export const montarResumoInicio = (dados, { hojeISO, ocultarSaldos } = {}) => {
  const hoje = hojeISO || hojeLocalISO();
  const mes = mesDe(hoje);
  const nomeMes = nomeDoMes(mes, true);
  const fmt = criarFormatadores(ocultarSaldos === true);
  const ind = indicadoresComoEstou({ dados, mes, hojeISO: hoje });
  const kpis = montarKpis({ ind, fmt, nomeMes });
  return {
    mes,
    rotuloMes: nomeMes,
    taxaPoupanca: {
      valor: kpis.taxaPoupanca.valor,
      negativa: kpis.taxaPoupanca.negativa,
      rendaEstimada: kpis.taxaPoupanca.rendaEstimada,
    },
    sobra: { valor: kpis.sobra.valor, negativa: kpis.sobra.negativa },
    saude: { texto: kpis.saude.texto, icone: kpis.saude.icone, contagemTexto: kpis.saude.contagemTexto },
    ariaLabel: `Resumo de ${nomeMes}: taxa de poupança ${kpis.taxaPoupanca.valor}${kpis.taxaPoupanca.rendaEstimada ? ' (renda estimada)' : ''}; sobra ${kpis.sobra.valor}; faturas: ${kpis.saude.texto}`,
  };
};
