// Paleta dark mode do painel "Como estou" (seção B4 da OS da Fase 3).
// Contraste calculado contra #0B1220 / #111A2E — todos >= 4,5:1, exceto a grade (decorativa).
export const CORES_PAINEL = Object.freeze({
  pessoal: '#60A5FA', // 7,36 / 6,82
  empresa: '#F5B544', // 10,32 / 9,56
  categoria: '#60A5FA', // 7,36 / 6,82 (barra única de categorias)
  mesAnterior: '#CBD5E1', // 12,61 / 11,68 (marcador do mês anterior)
  ok: '#34D399', // 9,74 / 9,02
  atencao: '#FBBF24', // 11,22 / 10,39 (>= 70%)
  critico: '#FB7185', // 6,96 / 6,44 (>= 90%)
  eixo: '#94A3B8', // 7,30 / 6,76 (texto de eixo e rótulo)
  grade: '#1E293B', // decorativa
  superficie: '#111A2E', // fundo dos cartões de gráfico (gap de 2 px entre segmentos)
  texto: '#E2E8F0',
});

export const COR_FAIXA = Object.freeze({ ok: CORES_PAINEL.ok, atencao: CORES_PAINEL.atencao, critico: CORES_PAINEL.critico });

/**
 * Alturas fixas: a mesma classe no esqueleto e no gráfico (sem pulo de layout).
 * Literais aqui para o Tailwind gerar as classes.
 */
export const ALTURA_GRAFICO = Object.freeze({
  padrao: 'h-[260px] lg:h-[320px]',
  barra: 'h-[88px]',
});

/** Animação de entrada só quando o sistema não pede movimento reduzido. */
export const animacaoPermitida = () => (
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
);
