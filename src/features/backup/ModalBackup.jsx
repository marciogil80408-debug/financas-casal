import { X } from 'lucide-react';

export default function ModalBackup({ setModalBackup, erroBackup, setErroBackup, exportarBackupJSON, copiarResumoWhatsApp, backupInputRef, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white">Backup das Finanças</h3>
          <button type="button" onClick={() => { setModalBackup(false); setErroBackup(''); }} aria-label="Fechar backup">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        <p className="text-xs text-slate-400">
          O arquivo inclui os dados do casal e as posições do Radar B3.
        </p>
        {erroBackup && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-300">{erroBackup}</p>}
        <button
          type="button"
          onClick={exportarBackupJSON}
          className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          Exportar Backup (.json)
        </button>
        <button type="button" onClick={copiarResumoWhatsApp} className="w-full rounded-xl border border-emerald-500/40 px-4 py-3 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/10">Copiar Resumo do Mês (WhatsApp)</button>
        <button
          type="button"
          onClick={() => backupInputRef.current?.click()}
          className="w-full rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-emerald-500/50"
        >
          Restaurar Backup (.json)
        </button>
        {children}
      </div>
    </div>
  );
}
