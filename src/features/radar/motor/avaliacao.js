// Motor teto/meta: avalia cada ativo contra o preço-teto que o próprio casal definiu. Puro.
// Rótulos neutros (Resolução CVM 20): descrevem a posição do preço em relação à regra do usuário.

export const ROTULOS = {
  abaixo_do_teto: { texto: 'Abaixo do seu teto', cor: '#34D399', icone: '▼' },
  perto_do_teto: { texto: 'Perto do seu teto', cor: '#FBBF24', icone: '●' },
  acima_do_teto: { texto: 'Acima do seu teto', cor: '#FB7185', icone: '▲' },
  sem_teto: { texto: 'Defina seu preço-teto', cor: '#94A3B8', icone: '○' },
  sem_preco: { texto: 'Sem cotação', cor: '#94A3B8', icone: '○' },
};

const EPSILON = 1e-9;
const momento = (valor) => {
  const ms = Date.parse(String(valor || ''));
  return Number.isFinite(ms) ? ms : null;
};

/**
 * Preço mais recente entre a carteira (ativo.preco + precoAtualizadoEm) e a cotação do radar do mês.
 * Com data nos dois, vence a mais nova; com data em só um, vence o datado; sem data, vale a carteira.
 * @returns {{ preco: number, atualizadoEm: string, origem: 'carteira' | 'radar' } | null}
 */
export const escolherPreco = (ativo, cotacao) => {
  const daCarteira = Number(ativo?.preco) > 0
    ? { preco: Number(ativo.preco), atualizadoEm: String(ativo.precoAtualizadoEm || ''), origem: 'carteira', ms: momento(ativo?.precoAtualizadoEm) }
    : null;
  const doRadar = Number(cotacao?.preco) > 0
    ? { preco: Number(cotacao.preco), atualizadoEm: String(cotacao.atualizadoEm || ''), origem: 'radar', ms: momento(cotacao?.atualizadoEm) }
    : null;
  let escolhido = daCarteira || doRadar;
  if (daCarteira && doRadar) {
    if (daCarteira.ms !== null && doRadar.ms !== null) escolhido = doRadar.ms > daCarteira.ms ? doRadar : daCarteira;
    else if (doRadar.ms !== null) escolhido = doRadar;
    else escolhido = daCarteira;
  }
  if (!escolhido) return null;
  return { preco: escolhido.preco, atualizadoEm: escolhido.atualizadoEm, origem: escolhido.origem };
};

/**
 * @param {{ ativo?: object, cotacao?: object, margemAbaixoDoTeto?: number, ticker?: string }} entrada
 * @returns {{ ticker: string, preco: number|null, teto: number|null, margem: number|null, rotulo: string, origemPreco: string }}
 *   margem = (teto - preço) / teto (fração; 0,124 = 12,4%).
 */
export const avaliarAtivo = ({ ativo, cotacao, margemAbaixoDoTeto = 0.10, ticker } = {}) => {
  const tickerFinal = String(ativo?.ticker || ticker || '').toUpperCase();
  const teto = Number(ativo?.teto) > 0 ? Number(ativo.teto) : null;
  const precoEscolhido = escolherPreco(ativo, cotacao);
  const preco = precoEscolhido ? precoEscolhido.preco : null;
  const base = { ticker: tickerFinal, preco, teto, margem: null, origemPreco: precoEscolhido?.origem || '' };
  if (teto === null) return { ...base, rotulo: 'sem_teto' };
  if (preco === null) return { ...base, rotulo: 'sem_preco' };
  const margem = (teto - preco) / teto;
  const limite = Math.max(0, Number(margemAbaixoDoTeto) || 0);
  let rotulo = 'acima_do_teto';
  if (preco <= teto) rotulo = margem + EPSILON >= limite ? 'abaixo_do_teto' : 'perto_do_teto';
  return { ...base, margem, rotulo };
};
