// Decide o que cada execução faz. Puro (sem rede e sem Firestore).
import { dataSP, partesSP } from './datas.mjs';

export const REGEX_CANAL = /^UC[\w-]{22}$/;
export const TIPOS_B3 = ['fiis', 'acoes', 'exterior'];

/** Data (SP) da cotação mais recente do doc do mês ('' se nenhuma). */
export const ultimaCotacaoSP = (docDoMes) => {
  const datas = Object.values(docDoMes?.cotacoes || {})
    .map((cotacao) => dataSP(cotacao?.atualizadoEm))
    .filter(Boolean)
    .sort();
  return datas.length ? datas[datas.length - 1] : '';
};

/**
 * Tarefa "radar".
 * @param {{ config: object | null, docDoMes: object | null, agora: Date | string, diasDeBusca?: number }} entrada
 * @returns {{ acao: 'pular' | 'nada' | 'cotacoes' | 'sem_video' | 'buscar', motivo: string, mes: string }}
 */
export const planejarExecucaoRadar = ({ config, docDoMes, agora, diasDeBusca }) => {
  const partes = partesSP(agora);
  const mes = partes?.mesISO || '';
  if (!config || config.ativo !== true) return { acao: 'pular', motivo: 'radar_inativo', mes };
  if (!REGEX_CANAL.test(String(config.canalYoutubeId || ''))) return { acao: 'pular', motivo: 'sem_canal', mes };
  if (docDoMes?.status === 'confirmado' || docDoMes?.confirmacao) return { acao: 'nada', motivo: 'confirmado', mes };
  const temVideo = Array.isArray(docDoMes?.videos) && docDoMes.videos.length > 0;
  if (temVideo) {
    return ultimaCotacaoSP(docDoMes) === partes.dataISO
      ? { acao: 'nada', motivo: 'cotacoes_ja_atualizadas_hoje', mes }
      : { acao: 'cotacoes', motivo: 'video_ja_detectado', mes };
  }
  if (docDoMes?.status === 'sem_video') return { acao: 'nada', motivo: 'sem_video_ja_registrado', mes };
  const limite = Math.max(1, Math.trunc(Number(diasDeBusca ?? config.diasDeBusca) || 7));
  if (partes.dia > limite) return { acao: 'sem_video', motivo: 'fim_da_janela', mes };
  return { acao: 'buscar', motivo: 'dentro_da_janela', mes };
};

/**
 * Tarefa "cotacoes": quais tickers da carteira consultar hoje.
 * Só tipos da B3 (os mesmos que a Brapi atende no navegador); pula quem já tem precoAtualizadoEm de hoje (SP).
 * @param {{ ativos: Array<{ id: string, data: object }>, agora: Date | string }} entrada
 */
export const planejarCotacoesCarteira = ({ ativos = [], agora }) => {
  const hoje = dataSP(agora);
  const daB3 = ativos.filter(({ data }) => TIPOS_B3.includes(data?.tipo));
  const atualizadosHoje = daB3.filter(({ data }) => dataSP(data?.precoAtualizadoEm) === hoje);
  const consultar = daB3.filter(({ data }) => dataSP(data?.precoAtualizadoEm) !== hoje).map(({ id }) => id);
  return { consultar, totalB3: daB3.length, jaAtualizadosHoje: atualizadosHoje.length };
};
