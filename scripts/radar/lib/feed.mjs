// Feed Atom do YouTube, lido sem biblioteca XML (fetch nativo do Node 20+).
// Sem Shorts: playlist UULF{id do canal sem o prefixo UC}; se falhar, cai para ?channel_id={canal}.
import { mesSP } from './datas.mjs';

const BASE = 'https://www.youtube.com/feeds/videos.xml';
export const REGEX_CANAL = /^UC[\w-]{22}$/;

/** URLs do feed, na ordem de tentativa. */
export const urlsDoFeed = (canal, usarFeedSemShorts = true) => {
  if (!REGEX_CANAL.test(String(canal || ''))) return [];
  const porCanal = `${BASE}?channel_id=${canal}`;
  return usarFeedSemShorts ? [`${BASE}?playlist_id=UULF${canal.slice(2)}`, porCanal] : [porCanal];
};

/** Decodifica as entidades XML/HTML usadas pelo YouTube (&amp; &lt; &gt; &quot; &apos; &#39; &#x27;). */
export const decodificarEntidades = (texto) => String(texto ?? '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&');

const escaparRegex = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const conteudoDaTag = (bloco, tag) => {
  const m = bloco.match(new RegExp(`<${escaparRegex(tag)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaparRegex(tag)}>`));
  return m ? decodificarEntidades(m[1]).trim() : '';
};

/**
 * Entradas do feed Atom.
 * @returns {Array<{ videoId: string, titulo: string, publicadoEm: string, descricao: string, url: string }>}
 */
export const lerFeedAtom = (xml) => {
  const entradas = String(xml ?? '').match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/g) || [];
  return entradas.map((bloco) => {
    const videoId = conteudoDaTag(bloco, 'yt:videoId');
    return {
      videoId,
      titulo: conteudoDaTag(bloco, 'title'),
      publicadoEm: conteudoDaTag(bloco, 'published'),
      descricao: conteudoDaTag(bloco, 'media:description'),
      url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : '',
    };
  }).filter((entrada) => entrada.videoId);
};

/** Só os vídeos publicados no mês `mesISO` no fuso de São Paulo, do mais antigo para o mais novo. */
export const videosDoMes = (entradas, mesISO) => entradas
  .filter((entrada) => mesSP(entrada.publicadoEm) === mesISO)
  .sort((a, b) => Date.parse(a.publicadoEm) - Date.parse(b.publicadoEm));

/**
 * Baixa o feed com fallback. Nunca lança: devolve { ok, entradas, fonte, tentativas }.
 * @param {{ canal: string, usarFeedSemShorts?: boolean, fetchFn?: typeof fetch }} opcoes
 */
export const baixarFeed = async ({ canal, usarFeedSemShorts = true, fetchFn = fetch }) => {
  const urls = urlsDoFeed(canal, usarFeedSemShorts);
  let tentativas = 0;
  for (const [indice, url] of urls.entries()) {
    tentativas += 1;
    try {
      const resposta = await fetchFn(url);
      if (!resposta.ok) continue;
      const xml = await resposta.text();
      return { ok: true, entradas: lerFeedAtom(xml), fonte: url.includes('playlist_id=') ? 'sem_shorts' : (indice === 0 ? 'canal' : 'canal_fallback'), tentativas };
    } catch {
      // Rede falhou: tenta a próxima URL.
    }
  }
  return { ok: false, entradas: [], fonte: '', tentativas };
};
