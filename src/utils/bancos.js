const estilo = (gradiente, borda, destaque, badge, chip, texto, banco) => ({ gradiente, borda, destaque, badge, chip, texto, banco });

export const ESTILOS_BANCO = {
  PicPay: estilo('from-black via-slate-950 to-emerald-950', 'border-emerald-500/30', 'text-emerald-300', 'bg-emerald-500/15 text-emerald-200', 'bg-emerald-300', 'text-white', 'PICPAY'),
  Nubank: estilo('from-violet-700 via-purple-800 to-indigo-950', 'border-violet-400/30', 'text-violet-200', 'bg-violet-500/20 text-violet-200', 'bg-amber-200', 'text-white', 'nu'),
  'Banco Inter': estilo('from-orange-400 via-orange-600 to-red-700', 'border-orange-400/40', 'text-orange-200', 'bg-orange-500/20 text-orange-100', 'bg-amber-200', 'text-white', 'inter'),
  'Banco Inter Black': estilo('from-black via-slate-900 to-orange-950', 'border-orange-500/30', 'text-orange-200', 'bg-orange-500/20 text-orange-100', 'bg-orange-300', 'text-orange-100', 'inter black'),
  'Mercado Pago': estilo('from-slate-950 via-blue-950 to-slate-900', 'border-sky-500/30', 'text-sky-200', 'bg-sky-500/15 text-sky-200', 'bg-sky-200', 'text-sky-100', 'mercado pago'),
  InfinitePay: estilo('from-black via-slate-950 to-lime-950', 'border-lime-500/30', 'text-lime-200', 'bg-lime-500/15 text-lime-200', 'bg-lime-300', 'text-lime-100', 'INFINITEPAY'),
  'Magazine Luiza / Magalu': estilo('from-sky-200 via-slate-100 to-sky-400', 'border-sky-300/40', 'text-slate-950', 'bg-sky-500/20 text-slate-950', 'bg-amber-300', 'text-slate-950', 'MAGALU'),
  Outros: estilo('from-slate-700 via-slate-800 to-slate-950', 'border-slate-600', 'text-slate-200', 'bg-slate-500/20 text-slate-200', 'bg-slate-300', 'text-white', 'OUTROS'),
};
export const LISTA_BANCOS = Object.keys(ESTILOS_BANCO);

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
