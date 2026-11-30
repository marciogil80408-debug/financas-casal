export const ESTILOS_BANCO = {};
export const LISTA_BANCOS = [];

export const parseInputBRL = (valor) => {
  const texto = String(valor ?? '').trim();
  if (!texto) return 0;
  const numero = Number(texto.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(numero) ? numero : 0;
};

export const formatarInputBRL = (valor) => new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(typeof valor === 'number' ? valor || 0 : parseInputBRL(valor));

export const mascaraMoedaDigitacao = (valor) => {
  const somenteDigitos = String(valor ?? '').replace(/\D/g, '');
  return somenteDigitos ? formatarInputBRL(Number(somenteDigitos) / 100) : '';
};

export const calcularOrdemEquilibrada = (ativosSelecionados = [], valorDisponivel = 0) => {
  const ativos = (Array.isArray(ativosSelecionados) ? ativosSelecionados : [])
    .map((ativo) => ({
      ...ativo,
      ticker: String(ativo?.ticker || ''),
      nome: String(ativo?.nome || ativo?.ticker || ''),
      precoAtual: Number(ativo?.precoAtual ?? ativo?.preco) || 0,
      saldoProjetado: (Number(ativo?.qtdAtual ?? ativo?.cotas) || 0) * (Number(ativo?.precoAtual ?? ativo?.preco) || 0),
      cotasComprar: 0,
    }))
    .filter((ativo) => ativo.ticker && ativo.precoAtual > 0);
  let saldoRestante = Math.max(0, Number(valorDisponivel) || 0);
  const limite = Math.max(100, Math.ceil(saldoRestante / Math.min(...ativos.map((a) => a.precoAtual), 1)) + ativos.length + 1);
  let iteracoes = 0;
  while (saldoRestante > 0 && iteracoes < limite) {
    const possiveis = ativos.filter((ativo) => ativo.precoAtual <= saldoRestante + 0.000001);
    if (!possiveis.length) break;
    const escolhido = possiveis.sort((a, b) => b.precoAtual - a.precoAtual || a.ticker.localeCompare(b.ticker))
      .reduce((menor, atual) => atual.saldoProjetado < menor.saldoProjetado ? atual : menor);
    escolhido.cotasComprar += 1;
    escolhido.saldoProjetado += escolhido.precoAtual;
    saldoRestante -= escolhido.precoAtual;
    iteracoes += 1;
  }
  const lista = ativos.map((ativo) => ({ ticker: ativo.ticker, nome: ativo.nome, precoAtual: ativo.precoAtual, cotasComprar: ativo.cotasComprar, totalGasto: Number((ativo.cotasComprar * ativo.precoAtual).toFixed(2)), saldoAntes: Number((ativo.saldoProjetado - ativo.cotasComprar * ativo.precoAtual).toFixed(2)), saldoDepois: Number(ativo.saldoProjetado.toFixed(2)) }));
  return { lista, totalInvestido: Number(lista.reduce((total, item) => total + item.totalGasto, 0).toFixed(2)), trocoRestante: Number(Math.max(0, saldoRestante).toFixed(2)) };
};
