// Gráficos carregados sob demanda: o Recharts só é baixado quando um gráfico aparece na tela.
// Cada esqueleto ocupa exatamente a área do gráfico (sem pulo de layout).
import { lazy, Suspense } from 'react';

const SimulacaoLazy = lazy(() => import('./GraficoSimulacao'));
const AlocacaoLazy = lazy(() => import('./GraficoAlocacao'));
const EvolucaoLazy = lazy(() => import('./GraficoEvolucao'));

function Esqueleto({ largura, altura }) {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse rounded-xl bg-slate-800/40"
      style={{ width: largura, height: altura }}
    />
  );
}

/** Simulador Renda Futura (área 100% x 280 px). */
export function GraficoSimulacao(props) {
  return (
    <Suspense fallback={<Esqueleto largura="100%" altura={280} />}>
      <SimulacaoLazy {...props} />
    </Suspense>
  );
}

/** Pizza da alocação do aporte (144 x 144 px). */
export function GraficoAlocacao(props) {
  return (
    <Suspense fallback={<Esqueleto largura={144} altura={144} />}>
      <AlocacaoLazy {...props} />
    </Suspense>
  );
}

/** Evolução do extrato de rendas (área 100% x 256 px). */
export function GraficoEvolucao(props) {
  return (
    <Suspense fallback={<Esqueleto largura="100%" altura={256} />}>
      <EvolucaoLazy {...props} />
    </Suspense>
  );
}
