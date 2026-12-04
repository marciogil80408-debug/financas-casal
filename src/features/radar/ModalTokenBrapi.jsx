// MODAL: TOKEN BRAPI.DEV
import { X } from 'lucide-react';
import { automaticaBloqueadaPorCota, formatarUsoBrapiDetalhado, lerUsoBrapi, usoTotalBrapi } from '../../utils/brapiCota';

export default function ModalTokenBrapi({ salvarTokenBrapi, setModalToken, hoje, tokenInput, setTokenInput, usoJob = 0 }) {
  const usoNavegador = lerUsoBrapi(hoje.slice(0, 7));
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <form onSubmit={salvarTokenBrapi} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-white">Conectar Cotações Ao Vivo da B3</h3>
          <button type="button" onClick={() => setModalToken(false)}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside">
          <li>Acesse <a href="https://brapi.dev/dashboard" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline font-semibold">brapi.dev/dashboard</a> e crie sua conta gratuita.</li>
          <li>Copie o seu <strong>Token da API</strong>.</li>
          <li>Cole aqui — o app busca o preço real do dia uma vez por dia ao abrir (e quando você tocar em atualizar).</li>
        </ol>
        <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
          <p>Uso este mês: <strong className="text-white">{formatarUsoBrapiDetalhado(usoNavegador, usoJob)}</strong></p>
          <p className="mt-1 text-[11px] text-slate-500">Plano grátis: 1.000 requisições/mês, 1 ativo por requisição. Navegador = este aparelho; job = cotações automáticas do Radar.</p>
          {automaticaBloqueadaPorCota(usoTotalBrapi(usoNavegador, usoJob)) && (
            <p role="alert" className="mt-2 text-amber-300">Passou de 900 neste mês: a busca automática está desligada. A atualização manual continua funcionando.</p>
          )}
        </div>
        <input
          type="text" placeholder="Cole seu token da Brapi aqui..."
          value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-emerald-500"
        />
        <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
          Salvar e Sincronizar B3 Agora
        </button>
      </form>
    </div>
  );
}
