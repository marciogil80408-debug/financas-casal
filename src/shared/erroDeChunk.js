// Proteção contra chunk antigo depois de um deploy na Vercel: o navegador ainda tem o index.js velho,
// que pede arquivos (hash antigo) que não existem mais -> "Failed to fetch dynamically imported module".
// Solução: recarregar a página UMA vez por sessão (sessionStorage evita loop se o problema for outro).

export const CHAVE_RECARGA_CHUNK = 'financas_recarga_chunk';

const MENSAGENS_CHUNK = [
  'Failed to fetch dynamically imported module', // Chrome / Edge
  'Importing a module script failed', // Safari
  'error loading dynamically imported module', // Firefox
  'Unable to preload CSS', // preload de CSS do Vite
];

/** O erro é de carregamento de chunk dinâmico (arquivo do deploy anterior que sumiu)? */
export const ehErroDeChunk = (erro) => {
  const mensagem = String(erro?.message || erro || '');
  return MENSAGENS_CHUNK.some((trecho) => mensagem.includes(trecho));
};

/**
 * Recarrega uma única vez por sessão. Devolve true se mandou recarregar; false se já tinha recarregado
 * nesta sessão (aí o erro segue para a tela de erro, sem loop infinito).
 */
export const recarregarUmaVez = (janela = window) => {
  try {
    if (janela.sessionStorage.getItem(CHAVE_RECARGA_CHUNK)) return false;
    janela.sessionStorage.setItem(CHAVE_RECARGA_CHUNK, String(Date.now()));
  } catch {
    return false; // sem sessionStorage não dá para garantir "uma vez": não recarrega sozinho
  }
  janela.location.reload();
  return true;
};

/** Liga o listener `vite:preloadError` (disparado pelo Vite quando um import dinâmico falha). */
export const instalarRecargaPorChunk = (janela = window) => {
  const aoFalhar = (event) => {
    if (recarregarUmaVez(janela)) event.preventDefault(); // evita o erro: a página já está recarregando
  };
  janela.addEventListener('vite:preloadError', aoFalhar);
  return () => janela.removeEventListener('vite:preloadError', aoFalhar);
};
