// Topo Desktop
import { Download, Eye, EyeOff, LogOut, Plus, Sparkles } from 'lucide-react';

export default function TopoDesktop({
  abaAtual, ultimaSync, ocultarSaldos, setOcultarSaldos, salvandoNuvem, firebaseConectado,
  setModalBackup, setAba, ativosAnalisados, abrirModalAporteGeral, encerrarSessao,
}) {
  return (
    <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-[#0B1221]/70 backdrop-blur border-b border-slate-800/70 sticky top-0 z-20">
      <div>
        <h2 className="text-2xl font-bold text-white">{abaAtual?.titulo}</h2>
        <p className="text-xs text-slate-400">
          {ultimaSync
            ? `Cotações B3 sincronizadas às ${ultimaSync}`
            : 'Camada de dados pronta para Firebase Firestore • Gestão unificada'}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={() => setOcultarSaldos((atual) => !atual)}
          title={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
          aria-label={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
          className="rounded-xl border border-slate-700 p-2 text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
        >
          {ocultarSaldos ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        <span className={`order-3 text-xs px-3 py-2 rounded-xl border font-medium ${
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
          className="order-4 flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
        >
          <Download className="h-4 w-4" /> Backup
        </button>
        <button
          onClick={() => setAba('radar')}
          className="order-1 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
        >
          <Sparkles className="w-4 h-4" /> Destaque pela sua regra: {ativosAnalisados[0]?.ticker}
        </button>
        <button
          onClick={abrirModalAporteGeral}
          className="order-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Atribuir
        </button>
        <button
          onClick={encerrarSessao}
          className="order-5 flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          <LogOut className="h-4 w-4" /> Sair
        </button>
      </div>
    </header>
  );
}
