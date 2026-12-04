// Cliente da Brapi com orçamento mensal de requisições (plano grátis: 1.000/mês, 1 ativo por chamada).
// Teto do job = limiteBrapiMes - reservaBrapiNavegador (padrão 1000 - 200 = 800), contado em radar/{mes}.brapiUso.
// O token só vai na URL da requisição: nunca é registrado em log nem devolvido.

export const ESPERA_RETRY_MS = 2000;
export const AVISO_ORCAMENTO = 'orçamento mensal do job atingido';

/** Teto mensal de requisições do job a partir do radarConfig. */
export const tetoDoJob = ({ limiteBrapiMes = 1000, reservaBrapiNavegador = 200 } = {}) => (
  Math.max(0, Math.trunc(Number(limiteBrapiMes) || 0) - Math.trunc(Number(reservaBrapiNavegador) || 0))
);

const esperarPadrao = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });
const deveRepetir = (status) => status === 429 || status >= 500;

/**
 * @param {{ token: string, usoInicial?: number, teto?: number, fetchFn?: typeof fetch, esperar?: (ms: number) => Promise<void> }} opcoes
 */
export const criarClienteBrapi = ({ token, usoInicial = 0, teto = 800, fetchFn = fetch, esperar = esperarPadrao }) => {
  let uso = Math.max(0, Math.trunc(Number(usoInicial) || 0));
  let novas = 0;
  const avisos = [];
  const avisar = (texto) => { if (!avisos.includes(texto)) avisos.push(texto); };

  const requisitar = async (ticker) => {
    uso += 1;
    novas += 1;
    try {
      const resposta = await fetchFn(`https://brapi.dev/api/quote/${encodeURIComponent(ticker)}?token=${encodeURIComponent(token)}`);
      if (!resposta.ok) return { status: resposta.status };
      return { status: resposta.status, json: await resposta.json() };
    } catch {
      return { status: 599 };
    }
  };

  /**
   * Cotação de um ticker. Nunca lança.
   * @returns {Promise<{ ok: true, preco: number, variacao: number } | { ok: false, motivo: 'orcamento'|'invalido'|'erro'|'sem_token' }>}
   */
  const cotar = async (ticker) => {
    if (!token) return { ok: false, motivo: 'sem_token' };
    if (uso >= teto) {
      avisar(AVISO_ORCAMENTO);
      return { ok: false, motivo: 'orcamento' };
    }
    let resposta = await requisitar(ticker);
    if (deveRepetir(resposta.status)) {
      if (uso >= teto) {
        avisar(AVISO_ORCAMENTO);
        return { ok: false, motivo: 'orcamento' };
      }
      await esperar(ESPERA_RETRY_MS);
      resposta = await requisitar(ticker);
      if (deveRepetir(resposta.status)) {
        avisar('Brapi indisponível em parte das consultas');
        return { ok: false, motivo: 'erro' };
      }
    }
    const resultado = resposta.json?.results?.[0];
    const preco = Number(resultado?.regularMarketPrice);
    if (!resposta.json || !Number.isFinite(preco) || preco <= 0) return { ok: false, motivo: 'invalido' };
    return { ok: true, preco, variacao: Number(resultado.regularMarketChangePercent) || 0 };
  };

  return {
    cotar,
    /** Total do mês (uso anterior + novas). */
    uso: () => uso,
    /** Requisições feitas nesta execução. */
    novas: () => novas,
    avisos: () => [...avisos],
  };
};
