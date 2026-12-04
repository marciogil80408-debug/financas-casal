// Faixa compacta "Como estou" no topo da Início: taxa de poupança, sobra do mês e semáforo das faturas.
// Sem Recharts e sem gravar nada; usa só o módulo leve de KPIs (mesmos números do painel completo).
// Com o olho fechado nenhum valor em reais aparece (percentual e semáforo continuam visíveis).
import { useMemo } from 'react';
import { Activity, AlertTriangle, CheckCircle2, ChevronRight, CircleSlash, XCircle } from 'lucide-react';
import { montarResumoInicio } from './calculos/kpis';

const SAUDE = {
  ok: { Icone: CheckCircle2, cor: 'text-emerald-400' },
  atencao: { Icone: AlertTriangle, cor: 'text-amber-400' },
  critico: { Icone: XCircle, cor: 'text-rose-400' },
  vazio: { Icone: CircleSlash, cor: 'text-slate-400' },
};

export default function ResumoComoEstou({ dados, hojeISO, ocultarSaldos = true, onAbrirAba }) {
  const resumo = useMemo(() => montarResumoInicio(dados, { hojeISO, ocultarSaldos }), [dados, hojeISO, ocultarSaldos]);
  const saude = SAUDE[resumo.saude.icone] || SAUDE.vazio;
  const IconeSaude = saude.Icone;
  return (
    <section aria-label={resumo.ariaLabel} data-resumo-como-estou="" className="rounded-2xl border border-slate-800 bg-[#111A2E] p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Como estou · <span className="capitalize">{resumo.rotuloMes}</span>
        </p>
        <dl className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-slate-400">Poupança</dt>
            <dd className={`font-bold tabular-nums ${resumo.taxaPoupanca.negativa ? 'text-rose-300' : 'text-white'}`}>
              {resumo.taxaPoupanca.valor}
              {resumo.taxaPoupanca.rendaEstimada && <span className="ml-1 font-normal text-amber-200">(renda estimada)</span>}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-slate-400">Sobra</dt>
            <dd className={`font-bold tabular-nums ${resumo.sobra.negativa ? 'text-rose-300' : 'text-emerald-300'}`}>{resumo.sobra.valor}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="text-slate-400">Faturas</dt>
            <dd className="inline-flex items-center gap-1 font-bold text-white" title={resumo.saude.contagemTexto}>
              <IconeSaude className={`h-4 w-4 ${saude.cor}`} aria-hidden="true" /> {resumo.saude.texto}
            </dd>
          </div>
        </dl>
        {onAbrirAba && (
          <button type="button" onClick={() => onAbrirAba('painel')} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-sky-300 hover:text-sky-200">
            Ver painel completo <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
