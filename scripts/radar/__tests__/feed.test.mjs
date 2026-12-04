import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { baixarFeed, decodificarEntidades, lerFeedAtom, urlsDoFeed, videosDoMes } from '../lib/feed.mjs';

const XML = readFileSync(new URL('./fixtures/feed-anonimizado.xml', import.meta.url), 'utf8');
const CANAL = 'UCabcdefghijklmnopqrstuv';
const resposta = (status, corpo = '') => ({ ok: status >= 200 && status < 300, status, text: async () => corpo });

describe('feed do YouTube (Atom, sem biblioteca XML)', () => {
  it('lê as 3 entradas com videoId, título, data, descrição e url', () => {
    const entradas = lerFeedAtom(XML);
    expect(entradas.map((e) => e.videoId)).toEqual(['vid000003', 'vid000002', 'vid000001']);
    expect(entradas[0]).toMatchObject({
      titulo: 'Carteira de dezembro: AAAA11 & BBBB3 (atualização)',
      publicadoEm: '2026-12-02T15:00:00+00:00',
      url: 'https://www.youtube.com/watch?v=vid000003',
    });
  });

  it('decodifica entidades XML (&amp; &#39; &quot; &lt;) e CDATA', () => {
    const [primeira] = lerFeedAtom(XML);
    expect(primeira.descricao).toContain("o 'queridinho' BBBB3");
    expect(primeira.descricao).toContain('"sem recomendação"');
    expect(decodificarEntidades('A &amp;lt; B &lt;b&gt; &#x27;x&#x27; <![CDATA[C & D]]>')).toBe("A &lt; B <b> 'x' C & D");
  });

  it('entrada sem descrição vira descrição vazia', () => {
    expect(lerFeedAtom(XML)[2].descricao).toBe('');
  });

  it('filtra o mês em São Paulo: 23h30 do dia 30/11 em SP (já 01/12 em UTC) é de novembro', () => {
    const entradas = lerFeedAtom(XML);
    expect(videosDoMes(entradas, '2026-12').map((e) => e.videoId)).toEqual(['vid000003']);
    expect(videosDoMes(entradas, '2026-11').map((e) => e.videoId)).toEqual(['vid000001', 'vid000002']);
  });

  it('feed vazio ou inválido não lança e devolve lista vazia', () => {
    expect(lerFeedAtom('<feed></feed>')).toEqual([]);
    expect(lerFeedAtom('')).toEqual([]);
    expect(lerFeedAtom(null)).toEqual([]);
  });

  it('URLs: playlist UULF (sem Shorts) primeiro e channel_id como fallback; canal inválido = nenhuma', () => {
    expect(urlsDoFeed(CANAL)).toEqual([
      'https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabcdefghijklmnopqrstuv',
      `https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL}`,
    ]);
    expect(urlsDoFeed(CANAL, false)).toEqual([`https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL}`]);
    expect(urlsDoFeed('UC123')).toEqual([]);
  });

  it('fallback UULF -> channel_id quando a playlist responde erro', async () => {
    const pedidas = [];
    const fetchFn = async (url) => {
      pedidas.push(url);
      return url.includes('playlist_id=') ? resposta(404) : resposta(200, XML);
    };
    const r = await baixarFeed({ canal: CANAL, fetchFn });
    expect(r).toMatchObject({ ok: true, fonte: 'canal_fallback', tentativas: 2 });
    expect(r.entradas).toHaveLength(3);
    expect(pedidas).toHaveLength(2);
  });

  it('rede caída nas duas URLs devolve ok: false sem lançar', async () => {
    const r = await baixarFeed({ canal: CANAL, fetchFn: async () => { throw new Error('offline'); } });
    expect(r).toEqual({ ok: false, entradas: [], fonte: '', tentativas: 2 });
  });
});
