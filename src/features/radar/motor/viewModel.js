// View-model do card "Radar do mês": todas as strings da tela, prontas. Puro (sem React/Firebase/Recharts).
// Olho fechado: só some o que revela patrimônio (posição em reais e total da classe).
// Preço de mercado, teto, margem e percentuais continuam visíveis.
import { formatBRL } from '../../../utils/simulacao';
import { lerRadarConfig, radarDoMes } from '../../../data/radarMensal';
import { ROTULOS, avaliarAtivo } from './avaliacao';
import { alocacaoVsMeta, checklistDaEstrategia, formatarMargem, formatarPP, formatarPercentual, prioridadeDoMes } from './estrategia';
import { formatarDiaMes, formatarDiaMesHora, formatarMesExtenso } from './datas';
import { etiquetaPrecoFechamento } from './precos';

export { formatarDiaMes, formatarDiaMesHora, formatarMesExtenso };
export const RODAPE_RADAR = 'Ferramenta de organização baseada nas suas próprias regras. Não é recomendação de investimento.';
export const OCULTO = 'R$ •••••';

const REGEX_VIDEO_ID = /^[\w-]{6,20}$/;
/** Link externo só para o YouTube (montado a partir do videoId validado; nunca a url crua do documento). */
export const linkSeguroDoVideo = (video) => (
  REGEX_VIDEO_ID.test(String(video?.videoId || '')) ? `https://www.youtube.com/watch?v=${video.videoId}` : ''
);

const textoStatus = (codigo, doc, config) => {
  if (codigo === 'confirmado') {
    const dia = formatarDiaMes(doc?.confirmacao?.confirmadoEm);
    return dia ? `Confirmado em ${dia}` : 'Confirmado';
  }
  if (codigo === 'pendente_confirmacao') return 'Vídeo detectado, confirme os ativos';
  if (codigo === 'sem_video') return `Sem vídeo até o dia ${config.diasDeBusca}`;
  return 'Aguardando vídeo';
};

/**
 * @param {object} dados estado da UI (dados do casal)
 * @param {{ ativos?: object[], classesAlocacao?: object[], mes: string, ocultarSaldos?: boolean, hojeISO?: string, tickers?: string[] }} opcoes
 *   classesAlocacao = rebalanceamento.classes (useCarteira); tickers = seleção atual da tela (padrão: confirmados ou detectados).
 */
export const montarViewModelRadar = (dados, { ativos = [], classesAlocacao = [], mes, ocultarSaldos = true, tickers } = {}) => {
  const config = lerRadarConfig(dados);
  const doc = radarDoMes(dados, mes);
  const confirmados = Array.isArray(doc?.confirmacao?.tickers) ? doc.confirmacao.tickers : [];
  const detectados = Array.isArray(doc?.tickersDetectados) ? doc.tickersDetectados : [];
  const codigoStatus = doc?.confirmacao ? 'confirmado' : (doc?.status || 'aguardando_video');
  const tickersIniciais = confirmados.length ? confirmados : detectados;
  const tickersDoMes = [...new Set(Array.isArray(tickers) ? tickers : tickersIniciais)];
  const mostrarValor = (valor) => (ocultarSaldos ? OCULTO : formatBRL(valor));

  const porTicker = new Map((Array.isArray(ativos) ? ativos : []).map((ativo) => [String(ativo?.ticker || '').toUpperCase(), ativo]));
  const cotacoes = doc?.cotacoes && typeof doc.cotacoes === 'object' ? doc.cotacoes : {};
  const alocacao = alocacaoVsMeta({ classes: classesAlocacao });
  const avaliacoes = tickersDoMes.map((ticker) => {
    const ativo = porTicker.get(ticker) || null;
    return { ...avaliarAtivo({ ativo, cotacao: cotacoes[ticker], margemAbaixoDoTeto: config.margemAbaixoDoTeto, ticker }), classe: ativo?.tipo || '', ativo };
  });
  const prioridade = prioridadeDoMes({ avaliacoes, alocacao });
  const checklist = checklistDaEstrategia({ tickersDoMes, ativos });
  const jaTenhoSet = new Set(checklist.jaTenho.map((item) => item.ticker));

  const linhas = prioridade.map((item) => {
    const cotas = Number(item.ativo?.cotas) || 0;
    const rotulo = ROTULOS[item.rotulo];
    return {
      ticker: item.ticker,
      posicao: item.posicao,
      jaTenho: jaTenhoSet.has(item.ticker),
      jaTenhoTexto: jaTenhoSet.has(item.ticker) ? 'Sim' : 'Não',
      naCarteira: Boolean(item.ativo),
      preco: item.preco === null ? '—' : formatBRL(item.preco),
      teto: item.teto === null ? '—' : formatBRL(item.teto),
      margem: item.margem === null ? '—' : `${item.margem < 0 ? '-' : ''}${formatarMargem(item.margem)}`,
      rotulo: item.rotulo,
      rotuloTexto: rotulo.texto,
      rotuloCor: rotulo.cor,
      rotuloIcone: rotulo.icone,
      motivo: item.motivo,
      etiquetaPreco: item.origemPreco === 'carteira' ? etiquetaPrecoFechamento(item.ativo) : '',
      valorPosicao: cotas > 0 && item.preco !== null ? mostrarValor(cotas * item.preco) : '—',
      podeDefinirTeto: item.rotulo === 'sem_teto',
    };
  });

  const alocacaoLinhas = alocacao.classes.map((classe) => ({
    id: classe.id,
    nome: classe.nome,
    atual: formatarPercentual(classe.atual),
    meta: formatarPercentual(classe.meta),
    diferenca: Math.abs(classe.diferencaPP) < 0.05
      ? 'na meta'
      : `${formatarPP(classe.diferencaPP)} ${classe.diferencaPP < 0 ? 'abaixo' : 'acima'}`,
    abaixoDaMeta: classe.abaixoDaMeta,
    total: mostrarValor(classe.valorAtual),
  }));

  return {
    titulo: `${config.nomeEstrategia} · ${formatarMesExtenso(mes)}`,
    mes,
    config,
    status: { codigo: codigoStatus, texto: textoStatus(codigoStatus, doc, config) },
    ultimaVerificacao: doc?.ultimaExecucaoEm ? `Última verificação automática: ${formatarDiaMesHora(doc.ultimaExecucaoEm)}` : '',
    tickersDetectados: detectados,
    tickersConfirmados: confirmados,
    tickersIniciais,
    avisos: Array.isArray(doc?.avisos) ? doc.avisos.map(String) : [],
    videos: (Array.isArray(doc?.videos) ? doc.videos : []).map((video) => ({
      videoId: String(video?.videoId || ''),
      titulo: String(video?.titulo || 'Vídeo do mês'),
      url: linkSeguroDoVideo(video),
      data: formatarDiaMes(video?.publicadoEm),
      tickers: Array.isArray(video?.tickersDetectados) ? video.tickersDetectados.map(String) : [],
    })),
    linhas,
    resumoChecklist: tickersDoMes.length
      ? `Já tenho ${checklist.jaTenho.length} · falta ter ${checklist.faltaTer.length}`
      : 'Nenhum ativo do mês ainda. Adicione os tickers do vídeo abaixo.',
    alocacao: {
      linhas: alocacaoLinhas,
      frase: alocacao.proximaClasse
        ? `Pela sua regra, o próximo aporte vai para ${alocacao.proximaClasse.nome}`
        : 'Pela sua regra, sua carteira está dentro das metas do seu nível.',
    },
    tickersParaLista: linhas.filter((linha) => linha.rotulo === 'abaixo_do_teto' && linha.naCarteira).map((linha) => linha.ticker),
    rodape: RODAPE_RADAR,
  };
};
