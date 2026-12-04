// Gráficos carregados sob demanda: o Recharts só é baixado quando um gráfico aparece na tela.
// Cada esqueleto ocupa exatamente a área do gráfico (sem pulo de layout).
import { lazy, Suspense } from 'react';
import EsqueletoGrafico from './EsqueletoGrafico';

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

// --- Painel "Como estou" (Fase 3): mesma regra — lazy + esqueleto com a altura fixa do gráfico. ---
const EvolucaoMensalLazy = lazy(() => import('./GraficoEvolucaoMensal'));
const CategoriasLazy = lazy(() => import('./GraficoCategorias'));
const PessoalEmpresaLazy = lazy(() => import('./GraficoPessoalEmpresa'));
const UsoLimiteLazy = lazy(() => import('./GraficoUsoLimite'));
const ProjecaoParcelasLazy = lazy(() => import('./GraficoProjecaoParcelas'));

/** Evolução mensal de gastos (100% x 260 px no celular / 320 px no desktop). */
export function GraficoEvolucaoMensal(props) {
  return (
    <Suspense fallback={<EsqueletoGrafico altura="padrao" />}>
      <EvolucaoMensalLazy {...props} />
    </Suspense>
  );
}

/** Gastos por categoria (100% x 260 / 320 px). */
export function GraficoCategorias(props) {
  return (
    <Suspense fallback={<EsqueletoGrafico altura="padrao" />}>
      <CategoriasLazy {...props} />
    </Suspense>
  );
}

/** Pessoal x Empresa, barra 100% (100% x 88 px). */
export function GraficoPessoalEmpresa(props) {
  return (
    <Suspense fallback={<EsqueletoGrafico altura="barra" />}>
      <PessoalEmpresaLazy {...props} />
    </Suspense>
  );
}

/** Uso de limite por cartão (100% x 260 / 320 px). */
export function GraficoUsoLimite(props) {
  return (
    <Suspense fallback={<EsqueletoGrafico altura="padrao" />}>
      <UsoLimiteLazy {...props} />
    </Suspense>
  );
}

/** Parcelas comprometidas nos próximos 6 meses (100% x 260 / 320 px). */
export function GraficoProjecaoParcelas(props) {
  return (
    <Suspense fallback={<EsqueletoGrafico altura="padrao" />}>
      <ProjecaoParcelasLazy {...props} />
    </Suspense>
  );
}
