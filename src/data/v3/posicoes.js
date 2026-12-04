// Ordem dos arrays no v3: cada documento guarda _pos (número). A remontagem ordena por _pos.
// Ao mudar a ordem, só os itens fora do lugar ganham _pos novo (os demais ficam como estão).

const PASSO_MINIMO = 1e-6;

/** Índices (em `valores`) de uma maior subsequência estritamente crescente. */
const indicesMaiorCrescente = (valores) => {
  const finais = [];
  const anterior = new Array(valores.length).fill(-1);
  for (let i = 0; i < valores.length; i += 1) {
    let baixo = 0;
    let alto = finais.length;
    while (baixo < alto) {
      const meio = (baixo + alto) >> 1;
      if (valores[finais[meio]] < valores[i]) baixo = meio + 1;
      else alto = meio;
    }
    if (baixo > 0) anterior[i] = finais[baixo - 1];
    finais[baixo] = i;
  }
  const resultado = [];
  for (let i = finais.length ? finais[finais.length - 1] : -1; i >= 0; i = anterior[i]) resultado.push(i);
  return resultado.reverse();
};

/**
 * Posições para a nova ordem.
 * Itens novos: no início = menor - 1, no fim = maior + 1, no meio = média dos vizinhos.
 * Se o espaço entre vizinhos acabar (muitas inserções no mesmo lugar), renumera a lista toda 0..n-1.
 * @param {string[]} ordem ids na ordem nova
 * @param {Record<string, number>} atuais _pos já gravado (ids ausentes = novos)
 * @returns {Record<string, number>} _pos de todos os ids de `ordem`
 */
export const calcularPosicoes = (ordem, atuais = {}) => {
  const conhecidos = ordem
    .map((id, indice) => ({ id, indice, pos: atuais[id] }))
    .filter((item) => Number.isFinite(item.pos));
  const fixos = new Set(indicesMaiorCrescente(conhecidos.map((item) => item.pos)).map((i) => conhecidos[i].indice));
  const resultado = {};
  let renumerar = false;

  let i = 0;
  while (i < ordem.length) {
    if (fixos.has(i)) {
      resultado[ordem[i]] = atuais[ordem[i]];
      i += 1;
      continue;
    }
    let fim = i;
    while (fim < ordem.length && !fixos.has(fim)) fim += 1;
    const quantidade = fim - i;
    const esquerda = i > 0 ? resultado[ordem[i - 1]] : null;
    const direita = fim < ordem.length ? atuais[ordem[fim]] : null;
    for (let k = 0; k < quantidade; k += 1) {
      let pos;
      if (esquerda === null && direita === null) pos = k;
      else if (esquerda === null) pos = direita - (quantidade - k);
      else if (direita === null) pos = esquerda + k + 1;
      else {
        const passo = (direita - esquerda) / (quantidade + 1);
        if (passo < PASSO_MINIMO) renumerar = true;
        pos = esquerda + passo * (k + 1);
      }
      resultado[ordem[i + k]] = pos;
    }
    i = fim;
  }

  if (renumerar) return Object.fromEntries(ordem.map((id, indice) => [id, indice]));
  return resultado;
};

/** Ordena entradas { id, pos } por _pos (empate: id), como a remontagem faz. */
export const ordenarPorPos = (entradas) => [...entradas].sort((a, b) => (
  a.pos === b.pos ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.pos - b.pos
));
