// Hex de fontes de terceiros — validar com conta-gotas no cartão/app oficial.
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

// Tokens oficiais (hex) usados via `style`, porque o Tailwind não gera classes dinâmicas.
const token = (marca, gradDe, gradAte, texto, badgeBg, badgeTexto, borda, acento = null) => ({ marca, gradDe, gradAte, texto, badgeBg, badgeTexto, borda, acento });
export const TOKENS_BANCO = {
  Nubank: token('#820AD1', '#820AD1', '#480673', '#FFFFFF', '#1E113C', '#C68EEA', '#AC5DE1'),
  'Banco Inter': token('#FF5A00', '#CF4900', '#9C3700', '#FFFFFF', '#321E1B', '#FF9257', '#FF5A00'),
  'Banco Inter Black': token('#FF5A00', '#262626', '#000000', '#FFFFFF', '#321E1B', '#FF9257', '#FF5A00'),
  PicPay: token('#34AB4C', '#29873C', '#1F652D', '#FFFFFF', '#122A27', '#71C482', '#34AB4C'),
  'Magazine Luiza / Magalu': token('#0086FF', '#0075DE', '#0058A8', '#FFFFFF', '#092544', '#61B4FF', '#0086FF'),
  InfinitePay: token('#000000', '#000000', '#111827', '#FFFFFF', '#16210A', '#A3E635', '#A3E635', '#A3E635'),
  // Mercado Pago (no lugar do modelo Mercado Livre, a pedido do Márcio): azul -> escuro.
  'Mercado Pago': token('#00B1EA', '#00539F', '#0A1E3C', '#FFFFFF', '#0B2545', '#7DD3FC', '#00B1EA'),
  Outros: token('#475569', '#334155', '#0F172A', '#FFFFFF', '#1E293B', '#CBD5E1', '#475569'),
};

const REGEX_HEX = /^#?([0-9a-f]{6})$/i;
const hexParaRgb = (hex) => {
  const valor = REGEX_HEX.exec(String(hex || '').trim())?.[1];
  if (!valor) return null;
  return [0, 2, 4].map((i) => parseInt(valor.slice(i, i + 2), 16));
};
const rgbParaHex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
/** Mistura `hex` com preto (alvo 0) ou branco (alvo 255) na proporção `fator` (0..1). */
export const misturarCor = (hex, alvo, fator) => {
  const rgb = hexParaRgb(hex);
  return rgb ? rgbParaHex(rgb.map((c) => c + (alvo - c) * fator)) : null;
};
/** Luminância relativa WCAG. */
export const luminancia = (hex) => {
  const rgb = hexParaRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contraste = (hexA, hexB) => {
  const [a, b] = [luminancia(hexA), luminancia(hexB)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

/** Tokens do cartão: cor personalizada (hex) > modelo > Outros. */
export const obterTokens = (cartao) => {
  const personalizada = hexParaRgb(cartao?.corPersonalizada) ? rgbParaHex(hexParaRgb(cartao.corPersonalizada)) : null;
  if (personalizada) {
    const gradAte = misturarCor(personalizada, 0, 0.4);
    const texto = contraste('#FFFFFF', gradAte) >= contraste('#0F172A', personalizada) ? '#FFFFFF' : '#0F172A';
    return token(
      personalizada,
      personalizada,
      gradAte,
      texto,
      misturarCor(personalizada, 0, 0.78),
      misturarCor(personalizada, 255, 0.45),
      misturarCor(personalizada, 255, 0.2),
    );
  }
  return TOKENS_BANCO[cartao?.modelo] || TOKENS_BANCO.Outros;
};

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
