import { AlarmClock, AlertTriangle, CheckCircle2, CircleDashed, CircleDot, History, Lock } from 'lucide-react';
import { STATUS_FATURA } from '../../utils/fatura';

// Status nunca só por cor: sempre texto + ícone, com fundo sólido legível sobre qualquer cartão.
const VISUAL = {
  aberta: { Icone: CircleDot, classe: 'bg-slate-100 text-slate-900' },
  fechada: { Icone: Lock, classe: 'bg-sky-200 text-sky-950' },
  vence_hoje: { Icone: AlarmClock, classe: 'bg-amber-300 text-amber-950' },
  paga: { Icone: CheckCircle2, classe: 'bg-emerald-300 text-emerald-950' },
  parcial: { Icone: CircleDashed, classe: 'bg-violet-200 text-violet-950' },
  atrasada: { Icone: AlertTriangle, classe: 'bg-rose-300 text-rose-950' },
  anterior: { Icone: History, classe: 'bg-slate-300 text-slate-900' },
};

export default function StatusFaturaChip({ status, compacto = false }) {
  const { Icone, classe } = VISUAL[status] || VISUAL.aberta;
  const texto = compacto && status === 'fechada' ? 'Fechada' : STATUS_FATURA[status] || status;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${classe}`}>
      <Icone aria-hidden="true" className="h-3 w-3" />
      {texto}
    </span>
  );
}
