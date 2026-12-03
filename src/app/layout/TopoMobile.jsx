// Topo Mobile
import { Download, Eye, EyeOff, LogOut } from 'lucide-react';

export default function TopoMobile({ abaAtual, ocultarSaldos, setOcultarSaldos, salvandoNuvem, firebaseConectado, setModalBackup, encerrarSessao }) {
  return (
    <header className="lg:hidden px-5 pt-5 pb-4 bg-[#0B1221] flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-800/70 sticky top-0 z-20">
      <div className="flex min-w-0 items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-sm">
          MJ
        </div>
        <div>
          <h1 className="truncate text-sm font-semibold text-white sm:text-base">Márcio & Joélia</h1>
          <p className="truncate text-xs text-slate-400">{abaAtual?.titulo}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => setOcultarSaldos((atual) => !atual)}
          title={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
          aria-label={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          {ocultarSaldos ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <span className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${
          salvandoNuvem
            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
            : firebaseConectado
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              : 'bg-slate-800 text-slate-400 border-slate-700'
        }`}>
          {salvandoNuvem ? 'Salvando...' : firebaseConectado ? 'Nuvem OK' : 'Offline'}
        </span>
        <button
          onClick={() => setModalBackup(true)}
          title="Backup JSON"
          aria-label="Abrir Backup JSON"
          className="flex items-center gap-1 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <Download className="h-4 w-4" />
          <span className="text-[10px]">Backup</span>
        </button>
        <button
          onClick={encerrarSessao}
          aria-label="Sair da conta"
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
