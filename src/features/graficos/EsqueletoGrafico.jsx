// Esqueleto de gráfico (sem Recharts): ocupa exatamente a área do gráfico enquanto o chunk carrega.
import { ALTURA_GRAFICO } from './cores';

export default function EsqueletoGrafico({ altura = 'padrao' }) {
  return (
    <div
      aria-hidden="true"
      data-esqueleto="grafico"
      className={`${ALTURA_GRAFICO[altura] || ALTURA_GRAFICO.padrao} w-full animate-pulse rounded-xl bg-slate-800/40 motion-reduce:animate-none`}
    />
  );
}
