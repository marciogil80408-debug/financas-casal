// Renda real informada por mês (Fase 3, Etapa C): campo aditivo `rendasMensais` em config/geral.
// Formato: [{ mes: 'AAAA-MM', valor: number (reais), atualizadoPor: string }], um item por mês, ordenado.
// `rendaMensal` continua sendo o padrão (renda estimada) para os meses sem valor informado.
// Puro: sem React nem Firebase. A gravação acontece pelo setDados existente (diff v3 → 1 update em config/geral).

export const REGEX_MES_RENDA = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Acima desta variação (em relação à renda em vigor no mês) o app pede confirmação. */
export const LIMITE_VARIACAO_RENDA = 0.5;

const arredondarCentavos = (valor) => Math.round(Number(valor) * 100) / 100;
const valorValido = (valor) => valor !== null && valor !== '' && Number.isFinite(Number(valor)) && Number(valor) >= 0;

/**
 * Valida e organiza a lista: descarta item sem mês AAAA-MM ou com valor inválido/negativo,
 * arredonda o valor em centavos, mantém um item por mês (o último informado) e ordena por mês.
 * Idempotente e não destrutiva: campos extras de cada item são preservados.
 * Só deve ser chamada quando a chave existe (ausente continua ausente — sem escrita extra).
 */
export const normalizarRendasMensais = (lista) => {
  if (!Array.isArray(lista)) return [];
  const porMes = new Map();
  for (const item of lista) {
    if (!item || typeof item !== 'object' || !REGEX_MES_RENDA.test(item.mes) || !valorValido(item.valor)) continue;
    const normalizado = { ...item, valor: arredondarCentavos(item.valor) };
    if ('atualizadoPor' in item) normalizado.atualizadoPor = String(item.atualizadoPor ?? '');
    porMes.delete(item.mes);
    porMes.set(item.mes, normalizado);
  }
  return [...porMes.values()].sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0));
};

/** Renda informada para o mês (em reais) ou null. */
export const rendaInformadaDoMes = (dados, mes) => {
  const item = normalizarRendasMensais(dados?.rendasMensais).find((renda) => renda.mes === mes);
  return item ? item.valor : null;
};

/**
 * Transição de estado da ação "Informar renda real": grava/substitui só o mês informado.
 * Entrada inválida devolve o mesmo objeto (nada muda, nada é gravado).
 */
export const registrarRendaMensal = (dados, { mes, valor, atualizadoPor = '' }) => {
  if (!REGEX_MES_RENDA.test(mes) || !valorValido(valor) || Number(valor) <= 0) return dados;
  const atuais = normalizarRendasMensais(dados?.rendasMensais).filter((item) => item.mes !== mes);
  return {
    ...dados,
    rendasMensais: normalizarRendasMensais([...atuais, { mes, valor: arredondarCentavos(valor), atualizadoPor: String(atualizadoPor || '') }]),
  };
};

/** Variação relativa entre a renda em vigor e a nova (null quando não há base para comparar). */
export const variacaoDaRenda = (anterior, novo) => {
  const base = Number(anterior);
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(Number(novo))) return null;
  return (Number(novo) - base) / base;
};

/** true quando a nova renda varia mais de 50% (para cima ou para baixo) em relação à anterior. */
export const variacaoPedeConfirmacao = (anterior, novo) => {
  const variacao = variacaoDaRenda(anterior, novo);
  return variacao !== null && Math.abs(variacao) > LIMITE_VARIACAO_RENDA;
};
