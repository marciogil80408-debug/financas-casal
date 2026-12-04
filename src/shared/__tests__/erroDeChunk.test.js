// Chunk antigo depois de deploy: recarrega UMA vez por sessão; a moldura de erro recarrega a página.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CHAVE_RECARGA_CHUNK, ehErroDeChunk, instalarRecargaPorChunk, recarregarUmaVez } from '../erroDeChunk';
import TabErrorBoundary from '../components/TabErrorBoundary';

const criarJanela = () => {
  const sessao = new Map();
  const ouvintes = {};
  return {
    sessionStorage: {
      getItem: (chave) => (sessao.has(chave) ? sessao.get(chave) : null),
      setItem: (chave, valor) => sessao.set(chave, String(valor)),
    },
    location: { reload: vi.fn() },
    addEventListener: (nome, fn) => { ouvintes[nome] = fn; },
    removeEventListener: (nome) => { delete ouvintes[nome]; },
    disparar: (nome) => {
      const evento = { preventDefault: vi.fn() };
      ouvintes[nome]?.(evento);
      return evento;
    },
    ouvintes,
    sessao,
  };
};

describe('erro de chunk dinâmico', () => {
  it('reconhece as mensagens do Chrome, Safari e Firefox (e não outras)', () => {
    expect(ehErroDeChunk(new TypeError('Failed to fetch dynamically imported module: https://x/assets/CartoesTab-abc.js'))).toBe(true);
    expect(ehErroDeChunk(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(ehErroDeChunk(new Error('error loading dynamically imported module'))).toBe(true);
    expect(ehErroDeChunk(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(ehErroDeChunk(null)).toBe(false);
  });

  it('vite:preloadError recarrega só uma vez por sessão (sem loop)', () => {
    const janela = criarJanela();
    const desligar = instalarRecargaPorChunk(janela);
    const primeiro = janela.disparar('vite:preloadError');
    expect(janela.location.reload).toHaveBeenCalledTimes(1);
    expect(primeiro.preventDefault).toHaveBeenCalled();
    expect(janela.sessao.has(CHAVE_RECARGA_CHUNK)).toBe(true);

    const segundo = janela.disparar('vite:preloadError');
    expect(janela.location.reload).toHaveBeenCalledTimes(1);
    expect(segundo.preventDefault).not.toHaveBeenCalled(); // segue para a tela de erro
    desligar();
    expect(janela.ouvintes['vite:preloadError']).toBeUndefined();
  });

  it('sem sessionStorage não recarrega sozinho', () => {
    const janela = { ...criarJanela(), sessionStorage: { getItem: () => { throw new Error('bloqueado'); } } };
    expect(recarregarUmaVez(janela)).toBe(false);
    expect(janela.location.reload).not.toHaveBeenCalled();
  });

  it('TabErrorBoundary: com erro de chunk, "Recarregar aba" recarrega a página; com outro erro, só limpa o estado', () => {
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });
    try {
      const comChunk = new TabErrorBoundary({});
      comChunk.state = { error: new TypeError('Failed to fetch dynamically imported module') };
      comChunk.setState = vi.fn();
      comChunk.recarregar();
      expect(reload).toHaveBeenCalledTimes(1);
      expect(comChunk.setState).not.toHaveBeenCalled();

      const outro = new TabErrorBoundary({});
      outro.state = { error: new Error('falha qualquer') };
      outro.setState = vi.fn();
      outro.recarregar();
      expect(reload).toHaveBeenCalledTimes(1);
      expect(outro.setState).toHaveBeenCalledWith({ error: null });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(renderToString(h(TabErrorBoundary, null, h('p', null, 'ok')))).toContain('ok');
  });
});
