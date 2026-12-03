import { AlarmClock, AlertTriangle, BellRing, CalendarClock } from 'lucide-react';
import { formatarCentavos } from '../../utils/fatura';
import { formatarDiaMes } from '../../utils/datas';

const VISUAL = {
  atrasada: { Icone: AlertTriangle, caixa: 'border-rose-500/50 bg-rose-500/15 text-rose-100', botao: 'bg-rose-500 text-white hover:bg-rose-400' },
  vence_hoje: { Icone: AlarmClock, caixa: 'border-amber-400/60 bg-amber-400/15 text-amber-100', botao: 'bg-amber-400 text-slate-950 hover:bg-amber-300' },
  d1: { Icone: BellRing, caixa: 'border-amber-500/30 bg-amber-500/5 text-amber-100', botao: 'bg-slate-100 text-slate-950 hover:bg-white' },
  d3: { Icone: CalendarClock, caixa: 'border-sky-500/30 bg-sky-500/5 text-sky-100', botao: 'bg-slate-100 text-slate-950 hover:bg-white' },
};

/** Alertas de vencimento de fatura (Início e Cartões). Respeita o olho de privacidade. */
export default function AlertasVencimento({ alertas = [], cartoes = [], ocultarSaldos = false, onConfirmarPagamento }) {
  if (!alertas.length) return null;
  const nomeDo = (cartaoId) => {
    const cartao = cartoes.find((item) => String(item.id) === String(cartaoId));
    return cartao?.apelido || cartao?.nome || 'cartão';
  };

  return (
    <section aria-label="Alertas de vencimento de fatura" className="space-y-2">
      {alertas.map((alerta) => {
        const { Icone, caixa, botao } = VISUAL[alerta.tipo] || VISUAL.d3;
        const valor = ocultarSaldos ? 'R$ •••••' : formatarCentavos(alerta.restanteCentavos);
        const nome = nomeDo(alerta.cartaoId);
        const texto = {
          atrasada: `Atrasada desde ${formatarDiaMes(alerta.vencimentoISO)} — cartão ${nome} — ${valor}`,
          vence_hoje: `HOJE é o dia de pagar o cartão ${nome} — ${valor}`,
          d1: `Amanhã vence o cartão ${nome} — ${valor}`,
          d3: `Vence em ${alerta.diasParaVencer} dias o cartão ${nome} — ${valor}`,
        }[alerta.tipo];
        const urgente = alerta.tipo === 'atrasada' || alerta.tipo === 'vence_hoje';
        return (
          <div
            key={`${alerta.cartaoId}|${alerta.competencia}`}
            role={urgente ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 text-xs sm:text-sm ${caixa}`}
          >
            <p className="flex min-w-0 items-center gap-2 font-semibold">
              <Icone aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{texto}</span>
            </p>
            {onConfirmarPagamento && (
              <button
                type="button"
                onClick={() => onConfirmarPagamento(alerta.cartaoId, alerta.competencia)}
                className={`min-h-11 shrink-0 cursor-pointer rounded-xl px-4 text-xs font-bold transition ${botao}`}
              >
                Confirmar pagamento
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
