// Radar mensal da estratégia (Fase 4): normalização dos campos aditivos `radarMensal` (subcoleção radar/)
// e `radarConfig` (config/geral), e as transições de estado feitas pelo app.
// Puro: sem React nem Firebase. A gravação acontece pelo setDados existente.
//
// Divisão de escrita do doc radar/{AAAA-MM}:
//   app (Márcio/Joélia) -> mes, status, confirmacao  (CAMPOS_RADAR_APP)
//   job (GitHub Actions) -> videos, tickersDetectados, cotacoes, execucoes, ultimaExecucaoEm, detectadoEm, brapiUso, avisos

export const REGEX_MES_RADAR = /^\d{4}-(0[1-9]|1[0-2])$/;
export const REGEX_CANAL_YOUTUBE = /^UC[\w-]{22}$/;
export const STATUS_RADAR = ['aguardando_video', 'pendente_confirmacao', 'confirmado', 'sem_video'];
/** Únicos campos de radar/{mes} que o app grava (calcularOperacoes ignora qualquer outro). */
export const CAMPOS_RADAR_APP = ['mes', 'status', 'confirmacao'];

export const RADAR_CONFIG_PADRAO = Object.freeze({
  ativo: true,
  nomeEstrategia: 'A Cara da Riqueza',
  canalYoutubeId: '',
  usarFeedSemShorts: true,
  diasDeBusca: 7,
  margemAbaixoDoTeto: 0.10,
  limiteBrapiMes: 1000,
  reservaBrapiNavegador: 200,
});

const temChave = (objeto, chave) => Boolean(objeto) && Object.prototype.hasOwnProperty.call(objeto, chave);
const ehObjeto = (valor) => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const numeroEntre = (valor, minimo, maximo) => {
  const numero = Number(valor);
  return valor !== null && valor !== '' && Number.isFinite(numero) && numero >= minimo && numero <= maximo;
};

/**
 * Valida a lista de meses do radar: descarta item sem `mes` AAAA-MM, mantém um item por mês
 * (o último) e ordena por mês. Não destrutiva: campos do job e do app são preservados como vieram.
 * Só deve ser chamada quando a chave existe (ausente continua ausente).
 */
export const normalizarRadarMensal = (lista) => {
  if (!Array.isArray(lista)) return [];
  const porMes = new Map();
  for (const item of lista) {
    if (!ehObjeto(item) || !REGEX_MES_RADAR.test(item.mes)) continue;
    porMes.delete(item.mes);
    porMes.set(item.mes, item);
  }
  return [...porMes.values()].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0));
};

/**
 * Saneia só os campos presentes de radarConfig (não acrescenta padrão: ausente continua ausente,
 * para não gerar escrita extra em config/geral). Campo presente e inválido volta ao padrão.
 */
export const normalizarRadarConfig = (config) => {
  if (!ehObjeto(config)) return {};
  const saida = { ...config };
  if (temChave(config, 'ativo')) saida.ativo = config.ativo === true;
  if (temChave(config, 'usarFeedSemShorts')) saida.usarFeedSemShorts = config.usarFeedSemShorts !== false;
  if (temChave(config, 'nomeEstrategia')) saida.nomeEstrategia = String(config.nomeEstrategia || '').trim() || RADAR_CONFIG_PADRAO.nomeEstrategia;
  if (temChave(config, 'canalYoutubeId')) {
    const canal = String(config.canalYoutubeId || '').trim();
    saida.canalYoutubeId = REGEX_CANAL_YOUTUBE.test(canal) ? canal : '';
  }
  if (temChave(config, 'diasDeBusca')) saida.diasDeBusca = numeroEntre(config.diasDeBusca, 1, 28) ? Math.trunc(Number(config.diasDeBusca)) : RADAR_CONFIG_PADRAO.diasDeBusca;
  if (temChave(config, 'margemAbaixoDoTeto')) saida.margemAbaixoDoTeto = numeroEntre(config.margemAbaixoDoTeto, 0, 0.9) ? Number(config.margemAbaixoDoTeto) : RADAR_CONFIG_PADRAO.margemAbaixoDoTeto;
  if (temChave(config, 'limiteBrapiMes')) saida.limiteBrapiMes = numeroEntre(config.limiteBrapiMes, 1, 1e7) ? Math.trunc(Number(config.limiteBrapiMes)) : RADAR_CONFIG_PADRAO.limiteBrapiMes;
  if (temChave(config, 'reservaBrapiNavegador')) saida.reservaBrapiNavegador = numeroEntre(config.reservaBrapiNavegador, 0, 1e7) ? Math.trunc(Number(config.reservaBrapiNavegador)) : RADAR_CONFIG_PADRAO.reservaBrapiNavegador;
  return saida;
};

/** Configuração efetiva (padrão + o que estiver gravado). Para leitura; não grava nada. */
export const lerRadarConfig = (dados) => ({ ...RADAR_CONFIG_PADRAO, ...normalizarRadarConfig(dados?.radarConfig) });

/** Doc do mês (ou null). */
export const radarDoMes = (dados, mes) => (
  Array.isArray(dados?.radarMensal) ? dados.radarMensal.find((item) => item?.mes === mes) || null : null
);

/** Requisições à Brapi feitas pelo job no mês (radar/{mes}.brapiUso.requisicoes; 0 se não houver). */
export const usoJobBrapiDoMes = (dados, mes) => {
  const valor = Math.trunc(Number(radarDoMes(dados, mes)?.brapiUso?.requisicoes));
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
};

/** Ticker no padrão da B3 aceito pelo radar (ação 3/4/5/6, FII/unit 11). */
export const REGEX_TICKER = /\b[A-Z]{4}(?:3|4|5|6|11)\b/g;
export const tickerValido = (ticker) => /^[A-Z]{4}(?:3|4|5|6|11)$/.test(String(ticker || ''));

/**
 * Transição "Confirmar ativos do mês": grava confirmacao + status no item do mês, preservando
 * todos os campos que o job já gravou. Entrada inválida devolve o mesmo objeto (nada é gravado).
 */
export const confirmarRadarDoMes = (dados, { mes, tickers, confirmadoPor = '', confirmadoEm, observacao = '' }) => {
  if (!REGEX_MES_RADAR.test(mes) || !Array.isArray(tickers)) return dados;
  const lista = [...new Set(tickers.map((ticker) => String(ticker || '').trim().toUpperCase()))].filter(tickerValido);
  if (!lista.length) return dados;
  const atual = radarDoMes(dados, mes) || { mes };
  const item = {
    ...atual,
    mes,
    status: 'confirmado',
    confirmacao: {
      tickers: lista,
      confirmadoPor: String(confirmadoPor || ''),
      confirmadoEm: String(confirmadoEm || new Date().toISOString()),
      observacao: String(observacao || ''),
    },
  };
  const outros = (Array.isArray(dados?.radarMensal) ? dados.radarMensal : []).filter((doc) => doc?.mes !== mes);
  return { ...dados, radarMensal: normalizarRadarMensal([...outros, item]) };
};

/**
 * Transição "Ajustes do Radar": valida e grava radarConfig completo.
 * Devolve { dados, erro }: com erro, `dados` é o mesmo objeto (nada é gravado).
 */
export const salvarRadarConfig = (dados, parcial) => {
  const canal = String(parcial?.canalYoutubeId ?? lerRadarConfig(dados).canalYoutubeId ?? '').trim();
  if (canal && !REGEX_CANAL_YOUTUBE.test(canal)) {
    return { dados, erro: 'Canal inválido: use o id do canal que começa com UC (24 caracteres).' };
  }
  if (temChave(parcial, 'margemAbaixoDoTeto') && !numeroEntre(parcial.margemAbaixoDoTeto, 0, 0.9)) {
    return { dados, erro: 'Margem inválida: informe um percentual entre 0 e 90.' };
  }
  const radarConfig = normalizarRadarConfig({ ...lerRadarConfig(dados), ...parcial, canalYoutubeId: canal });
  return { dados: { ...dados, radarConfig }, erro: '' };
};
