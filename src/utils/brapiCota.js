// Guarda de cota da Brapi (plano grátis: 1.000 requisições/mês, 1 ativo por chamada).
// Contador local por mês em localStorage['brapi_uso_AAAA-MM'] — conta as requisições
// feitas por ESTE aparelho (cada celular tem o seu contador).

export const LIMITE_MENSAL_BRAPI = 1000;
export const LIMITE_BUSCA_AUTOMATICA = 900;
export const CHAVE_ULTIMA_BUSCA_AUTO = 'brapi_ultima_busca_auto';

export const chaveUsoBrapi = (mesISO) => `brapi_uso_${mesISO}`;

const armazenamentoPadrao = () => (typeof localStorage === 'undefined' ? null : localStorage);

export const lerUsoBrapi = (mesISO, storage = armazenamentoPadrao()) => {
  try {
    const valor = Math.trunc(Number(storage?.getItem(chaveUsoBrapi(mesISO))));
    return Number.isFinite(valor) && valor > 0 ? valor : 0;
  } catch {
    return 0;
  }
};

/** Soma `quantidade` requisições ao contador do mês e devolve o novo total. */
export const registrarUsoBrapi = (mesISO, quantidade = 1, storage = armazenamentoPadrao()) => {
  const total = lerUsoBrapi(mesISO, storage) + Math.max(0, Math.trunc(Number(quantidade) || 0));
  try {
    storage?.setItem(chaveUsoBrapi(mesISO), String(total));
  } catch {
    // Sem armazenamento: o contador fica só em memória nesta chamada.
  }
  return total;
};

/** Busca automática desligada a partir de 900 requisições no mês (a manual continua). */
export const automaticaBloqueadaPorCota = (uso) => uso >= LIMITE_BUSCA_AUTOMATICA;

/** Uso total do mês: este aparelho (navegador) + job do radar (radar/{mes}.brapiUso.requisicoes). */
export const usoTotalBrapi = (navegador, job = 0) => (
  Math.max(0, Math.trunc(Number(navegador) || 0)) + Math.max(0, Math.trunc(Number(job) || 0))
);

/**
 * Automática: no máximo 1x por dia e só abaixo do limite de 900 no TOTAL do mês
 * (este aparelho + job; `usoJob` vem do radar do mês, 0 quando não existe).
 */
export const podeBuscarAutomaticamente = (hojeISO, storage = armazenamentoPadrao(), usoJob = 0) => {
  if (automaticaBloqueadaPorCota(usoTotalBrapi(lerUsoBrapi(String(hojeISO).slice(0, 7), storage), usoJob))) return false;
  try {
    return storage?.getItem(CHAVE_ULTIMA_BUSCA_AUTO) !== hojeISO;
  } catch {
    return true;
  }
};

export const marcarBuscaAutomatica = (hojeISO, storage = armazenamentoPadrao()) => {
  try {
    storage?.setItem(CHAVE_ULTIMA_BUSCA_AUTO, hojeISO);
  } catch {
    // opcional
  }
};

export const formatarUsoBrapi = (uso) => `${new Intl.NumberFormat('pt-BR').format(uso)} / ${new Intl.NumberFormat('pt-BR').format(LIMITE_MENSAL_BRAPI)}`;

/** 'navegador 12 + job 34 = 46 / 1.000' */
export const formatarUsoBrapiDetalhado = (navegador, job = 0) => {
  const numero = (valor) => new Intl.NumberFormat('pt-BR').format(Math.max(0, Math.trunc(Number(valor) || 0)));
  return `navegador ${numero(navegador)} + job ${numero(job)} = ${formatarUsoBrapi(usoTotalBrapi(navegador, job))}`;
};
